import { useEffect, useRef, useState } from 'preact/hooks';
import { IconQr } from '../components/icons';
import { Button, PageTitle } from '../components/ui';
import { toiletPathFromQr } from '../lib/qr';
import { navigate } from '../lib/router';

/**
 * QR-Scanner in der App. Auf dem iPhone öffnet die Kamera-App QR-Links immer in Safari,
 * nie in der Web-App vom Home-Bildschirm. Deshalb wird direkt hier gescannt.
 * Nutzt BarcodeDetector, wo es ihn gibt (Android), sonst jsQR (iPhone), das erst bei Bedarf geladen wird.
 */

type Decoder = (source: HTMLVideoElement, canvas: HTMLCanvasElement) => Promise<string | null>;

interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

async function makeDecoder(): Promise<Decoder> {
  const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor & { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (BD) {
    try {
      const formats = (await BD.getSupportedFormats?.()) ?? ['qr_code'];
      if (formats.includes('qr_code')) {
        const detector = new BD({ formats: ['qr_code'] });
        return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
      }
    } catch {
      /* weiter mit jsQR */
    }
  }
  const { default: jsQR } = await import('jsqr');
  return async (video, canvas) => {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return null;
    // Verkleinert reicht für einen QR-Code und schont den Akku
    const scale = Math.min(1, 640 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
}

type State = 'starting' | 'scanning' | 'denied' | 'unavailable' | 'foreign';

export function ScanPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<State>('starting');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    async function start() {
      setState('starting');
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unavailable');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      } catch (e) {
        setState(e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'unavailable');
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => {});
      const decode = await makeDecoder();
      setState('scanning');

      const tick = async () => {
        if (stopped) return;
        try {
          const raw = await decode(video, canvasRef.current!);
          if (raw) {
            const target = toiletPathFromQr(raw, location.origin);
            if (target) {
              stopped = true;
              stream?.getTracks().forEach((t) => t.stop());
              if (navigator.vibrate) navigator.vibrate(60);
              navigate(target);
              return;
            }
            setState('foreign');
          }
        } catch {
          /* einzelnes Bild nicht lesbar: weiter */
        }
        timer = window.setTimeout(() => void tick(), 180);
      };
      void tick();
    }

    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [attempt]);

  return (
    <>
      <PageTitle sub="Halte die Kamera auf den QR-Code innen an der Toilettentür.">QR-Code scannen</PageTitle>

      <div class={`scanner scanner--${state}`}>
        <video ref={videoRef} class="scanner__video" playsInline muted autoPlay />
        <span class="scanner__frame" aria-hidden="true" />
        {state === 'starting' ? <p class="scanner__overlay">Kamera wird gestartet …</p> : null}
        {state === 'denied' || state === 'unavailable' ? (
          <div class="scanner__overlay">
            <IconQr size={40} />
            <p>
              {state === 'denied'
                ? 'Blitzblank darf die Kamera nicht benutzen. Erlaube den Zugriff in den Einstellungen deines Handys bzw. Browsers und versuch es noch einmal.'
                : 'Die Kamera lässt sich gerade nicht starten.'}
            </p>
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              Nochmal versuchen
            </Button>
          </div>
        ) : null}
        <canvas ref={canvasRef} hidden />
      </div>

      <p class="scanner__status" aria-live="polite">
        {state === 'foreign' ? 'Das ist kein Blitzblank-Code. Such den Code innen an der Toilettentür.' : state === 'scanning' ? 'Suche nach dem Code …' : ''}
      </p>
    </>
  );
}
