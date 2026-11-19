/**
 * Anmeldung: WhatsApp-Code (Handynummer) und – nur beim ersten Mal – die Schul-Nextcloud.
 * Bekannte Nummer = sofort angemeldet.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AuthStart, AuthStep } from '../../shared/api';
import { IconShield, IconWhatsapp } from '../components/icons';
import { Button, Loading, Notice, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { ApiFailure, errorText } from '../lib/errors';
import { navigate, useLocation } from '../lib/router';
import { useSession } from '../lib/session';

const POLL_MS = 2500;

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

export function LoginPage() {
  const { me, config, refresh } = useSession();
  const { query } = useLocation();
  const next = safeNext(query.get('weiter'));
  const [flow, setFlow] = useState<AuthStart | null>(null);
  const [step, setStep] = useState<AuthStep | 'start'>('start');
  const [ncWaiting, setNcWaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const stopPolling = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stopPolling, []);

  useEffect(() => {
    if (me) navigate(next, { replace: true });
  }, [me]);

  async function done() {
    stopPolling();
    setStep('done');
    await refresh();
  }

  function fail(e: unknown) {
    stopPolling();
    setNcWaiting(false);
    setError(errorText(e));
    if (e instanceof ApiFailure && e.code === 'no_flow') {
      setFlow(null);
      setStep('start');
    }
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const f = await api.authStart();
      setFlow(f);
      setStep(f.step);
      if (f.step === 'whatsapp') pollWhatsapp();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  function pollWhatsapp() {
    stopPolling();
    timer.current = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const s = await api.authStatus();
        if (s.step === 'done') await done();
        else if (s.step === 'nextcloud') {
          stopPolling();
          setStep('nextcloud');
        }
      } catch (e) {
        fail(e);
      }
    }, POLL_MS);
  }

  async function startNextcloud() {
    setError(null);
    // Fenster direkt im Klick öffnen, sonst blockiert der Browser das Popup
    const win = window.open('about:blank', '_blank');
    setBusy(true);
    try {
      const { loginUrl } = await api.nextcloudStart();
      if (win) win.location.href = loginUrl;
      else window.location.href = loginUrl;
      setNcWaiting(true);
      stopPolling();
      timer.current = window.setInterval(async () => {
        try {
          const r = await api.nextcloudPoll();
          if (r.step === 'done') await done();
        } catch (e) {
          fail(e);
        }
      }, POLL_MS);
    } catch (e) {
      win?.close();
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  if (me === undefined) return <Loading />;

  return (
    <>
      <PageTitle sub="Damit nur Schülerinnen und Schüler mitmachen und jede Person nur ein Konto hat.">Anmelden</PageTitle>

      {step === 'start' ? (
        <section class="panel">
          <ol class="steps steps--compact">
            {config?.whatsappEnabled ? (
              <li class="step">
                <h2 class="step__title">Code per WhatsApp schicken</h2>
                <p class="step__text">Bestätigt deine Handynummer. Beim nächsten Mal reicht das schon zum Anmelden.</p>
              </li>
            ) : null}
            <li class="step">
              <h2 class="step__title">Mit dem Schul-Account bestätigen</h2>
              <p class="step__text">Nur beim ersten Mal. Wir prüfen damit, dass du an der Schule bist.</p>
            </li>
          </ol>
          <Button busy={busy} onClick={() => void start()}>
            Anmeldung starten
          </Button>
        </section>
      ) : null}

      {step === 'whatsapp' && flow ? (
        <section class="panel" aria-live="polite">
          <h2>Schick diesen Code per WhatsApp</h2>
          <p class="code" aria-label={`Code: ${flow.code.split('').join(' ')}`}>
            {flow.code}
          </p>
          {flow.whatsappUrl ? (
            <a class="btn btn--whatsapp" href={flow.whatsappUrl} target="_blank" rel="noopener">
              <IconWhatsapp size={22} /> WhatsApp öffnen
            </a>
          ) : null}
          <p class="muted">
            Die Nachricht ist schon vorbereitet, du musst nur auf Senden tippen. Danach hierher zurückkommen, es geht automatisch weiter.
          </p>
          <p class="waiting">
            <span class="spinner" aria-hidden="true" /> Warte auf deine Nachricht …
          </p>
          {!config?.requireWhatsapp ? (
            <Button
              variant="quiet"
              onClick={() => {
                stopPolling();
                setStep('nextcloud');
              }}
            >
              Ohne WhatsApp weiter
            </Button>
          ) : null}
        </section>
      ) : null}

      {step === 'nextcloud' ? (
        <section class="panel" aria-live="polite">
          <h2>Mit dem Schul-Account bestätigen</h2>
          <p>
            Du meldest dich auf der Schul-Nextcloud ({config?.nextcloudHost ?? 'Schul-Nextcloud'}) an und tippst dort auf <strong>„Zugriff gewähren“</strong>.
          </p>
          <aside class="transparency">
            <IconShield size={24} />
            <div>
              <h3>Was dabei technisch passiert</h3>
              <p>
                Nextcloud gibt Blitzblank dafür kurz vollen Zugriff auf dein Konto. Blitzblank fragt damit nur deine Benutzer-ID ab und gibt den Zugriff sofort
                wieder zurück. Gespeichert wird keine ID, kein Name und kein Passwort, nur ein nicht umkehrbarer Code daraus.
              </p>
              <p>Nachprüfen: In der Nextcloud unter Einstellungen → Sicherheit → Geräte & Sitzungen bleibt kein Eintrag „Blitzblank“ übrig.</p>
            </div>
          </aside>
          {ncWaiting ? (
            <p class="waiting">
              <span class="spinner" aria-hidden="true" /> Warte auf „Zugriff gewähren“ in der Nextcloud …
            </p>
          ) : null}
          <Button busy={busy} onClick={() => void startNextcloud()}>
            {ncWaiting ? 'Nextcloud erneut öffnen' : 'Mit Schul-Nextcloud bestätigen'}
          </Button>
        </section>
      ) : null}

      {step === 'done' ? <Loading label="Angemeldet, einen Moment …" /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </>
  );
}
