/**
 * Anmeldung mit Auswahl:
 *   WhatsApp (empfohlen) – Code schicken; beim allerersten Mal einmal Schul-Nextcloud zur Registrierung.
 *   Schul-Nextcloud      – jedes Mal mit dem Schul-Account bestätigen.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AuthDone, AuthMethod, AuthStart } from '../../shared/api';
import { IconShield, IconUser, IconWhatsapp } from '../components/icons';
import { Button, Loading, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { ApiFailure } from '../lib/errors';
import { navigate, useLocation } from '../lib/router';
import { useSession } from '../lib/session';

const POLL_MS = 2500;

type Step = 'choose' | 'whatsapp' | 'nextcloud' | 'done';

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

export function LoginPage() {
  const { me, config, refresh } = useSession();
  const dialog = useDialog();
  const { query } = useLocation();
  const next = safeNext(query.get('weiter'));
  const [step, setStep] = useState<Step>('choose');
  const [method, setMethod] = useState<AuthMethod>('whatsapp');
  const [flow, setFlow] = useState<AuthStart | null>(null);
  /** true, wenn Nextcloud nur zur einmaligen Registrierung nach WhatsApp kommt */
  const [registering, setRegistering] = useState(false);
  const [ncWaiting, setNcWaiting] = useState(false);
  const [busy, setBusy] = useState<AuthMethod | 'nc' | null>(null);
  const timer = useRef<number | null>(null);

  const stopPolling = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stopPolling, []);

  useEffect(() => {
    if (me && step !== 'done') navigate(next, { replace: true });
  }, [me]);

  function reset() {
    stopPolling();
    setFlow(null);
    setNcWaiting(false);
    setRegistering(false);
    setStep('choose');
  }

  async function fail(e: unknown) {
    stopPolling();
    setNcWaiting(false);
    const code = e instanceof ApiFailure ? e.code : null;
    if (code === 'no_flow' || code === 'whatsapp_required' || code === 'banned') reset();
    await dialog.error(e, code === 'no_flow' ? 'Anmeldung abgelaufen' : 'Anmeldung hat nicht geklappt');
  }

  async function done(result: AuthDone) {
    stopPolling();
    setStep('done');
    await refresh();
    navigate(next, { replace: true });
    if (result.outcome === 'registriert') {
      await dialog.show({
        tone: 'ok',
        title: 'Willkommen bei Blitzblank!',
        body:
          method === 'whatsapp'
            ? 'Dein Konto ist angelegt. Ab jetzt reicht zum Anmelden ein Code per WhatsApp, die Schul-Nextcloud brauchst du nicht mehr.'
            : 'Dein Konto ist angelegt. Tipp: Mit WhatsApp geht die Anmeldung beim nächsten Mal schneller und ohne Zugriff auf deinen Schul-Account.',
        actions: [
          { id: 'los', label: "Los geht's", variant: 'primary' },
          { id: 'profil', label: 'Spitznamen festlegen', variant: 'secondary', href: '/profil' },
        ],
      });
    } else if (result.outcome === 'nummer_verknuepft') {
      await dialog.alert('WhatsApp verknüpft', 'Deine Nummer gehört jetzt zu deinem Konto. Ab jetzt reicht zum Anmelden ein Code per WhatsApp.', 'ok');
    } else {
      dialog.toast('Angemeldet');
    }
  }

  async function choose(m: AuthMethod) {
    setBusy(m);
    setMethod(m);
    try {
      const f = await api.authStart(m);
      setFlow(f);
      setStep(f.step === 'whatsapp' ? 'whatsapp' : 'nextcloud');
      if (f.step === 'whatsapp') pollWhatsapp();
    } catch (e) {
      await fail(e);
    } finally {
      setBusy(null);
    }
  }

  function pollWhatsapp() {
    stopPolling();
    timer.current = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const s = await api.authStatus();
        if (s.step === 'done') return void (await done(s));
        if (s.step === 'nextcloud') {
          // Nummer ist neu: einmalig mit dem Schul-Account registrieren
          stopPolling();
          setRegistering(true);
          setStep('nextcloud');
          const r = await dialog.show({
            tone: 'info',
            title: 'Code angekommen',
            body: (
              <>
                <p>Deine Nummer kennen wir noch nicht. Bestätige deshalb ein einziges Mal mit deinem Schul-Account, dass du an der Schule bist.</p>
                <p>Benutzername und Passwort sind dieselben wie an den Schullaptops.</p>
              </>
            ),
            actions: [
              { id: 'weiter', label: 'Mit Schul-Nextcloud bestätigen', variant: 'primary' },
              { id: 'spaeter', label: 'Später', variant: 'quiet' },
            ],
          });
          if (r.action === 'weiter') void startNextcloud();
        }
      } catch (e) {
        await fail(e);
      }
    }, POLL_MS);
  }

  async function startNextcloud() {
    // Fenster direkt nach dem Klick öffnen, sonst blockiert der Browser das Popup
    const win = window.open('about:blank', '_blank');
    setBusy('nc');
    try {
      const { loginUrl } = await api.nextcloudStart();
      if (win) win.location.href = loginUrl;
      else window.location.href = loginUrl;
      setNcWaiting(true);
      stopPolling();
      timer.current = window.setInterval(async () => {
        try {
          const r = await api.nextcloudPoll();
          if (r.step === 'done') await done(r);
        } catch (e) {
          await fail(e);
        }
      }, POLL_MS);
    } catch (e) {
      win?.close();
      await fail(e);
    } finally {
      setBusy(null);
    }
  }

  if (me === undefined) return <Loading />;

  const waAvailable = Boolean(config?.whatsappEnabled);

  return (
    <>
      <PageTitle sub="Nur Schülerinnen und Schüler können mitmachen, und jede Person hat nur ein Konto.">Anmelden</PageTitle>

      {step === 'choose' ? (
        <div class="choices">
          <button type="button" class="choice choice--recommended" disabled={!waAvailable || busy !== null} onClick={() => void choose('whatsapp')}>
            <span class="choice__icon">{busy === 'whatsapp' ? <span class="spinner" /> : <IconWhatsapp size={28} />}</span>
            <span class="choice__title">
              Mit WhatsApp anmelden {waAvailable ? <span class="tag tag--frei">Empfohlen</span> : <span class="tag tag--hinweis">gerade nicht verfügbar</span>}
            </span>
            <span class="choice__text">Du schickst einen Code per WhatsApp, fertig.</span>
            <span class="choice__points">
              <span class="choice__point">Einfacher: kein Passwort eintippen</span>
              <span class="choice__point">Privater: Nur beim allerersten Mal bestätigst du einmal mit deinem Schul-Account, danach nie wieder.</span>
            </span>
          </button>

          <button type="button" class="choice" disabled={busy !== null} onClick={() => void choose('nextcloud')}>
            <span class="choice__icon">{busy === 'nextcloud' ? <span class="spinner" /> : <IconUser size={28} />}</span>
            <span class="choice__title">Mit Schul-Nextcloud anmelden</span>
            <span class="choice__text">Ohne WhatsApp, jedes Mal mit deinem Schul-Account.</span>
            <span class="choice__points">
              <span class="choice__point">Benutzername und Passwort wie an den Schullaptops</span>
              <span class="choice__point">Blitzblank bekommt dabei jedes Mal kurz Zugriff auf deinen Account und gibt ihn sofort zurück.</span>
              {config?.requireWhatsapp ? <span class="choice__point">Nur für bestehende Konten. Neue Konten entstehen über WhatsApp.</span> : null}
            </span>
          </button>
        </div>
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
          <p>Die Nachricht ist schon vorbereitet, du musst nur auf Senden tippen. Danach hierher zurückkommen, es geht von selbst weiter. Eine Antwort per WhatsApp bekommst du nicht.</p>
          <p class="waiting">
            <span class="spinner" aria-hidden="true" /> Warte auf deine Nachricht …
          </p>
          <Button variant="quiet" onClick={reset}>
            Andere Anmeldung wählen
          </Button>
        </section>
      ) : null}

      {step === 'nextcloud' ? (
        <section class="panel" aria-live="polite">
          <h2>{registering ? 'Einmalig mit dem Schul-Account bestätigen' : 'Mit dem Schul-Account bestätigen'}</h2>
          <p>
            Du meldest dich auf der Schul-Nextcloud ({config?.nextcloudHost ?? 'Schul-Nextcloud'}) an und tippst dort auf <strong>„Zugriff gewähren“</strong>.
          </p>
          <div class="hint-box">
            <IconUser size={22} />
            <p>
              <strong>Benutzername und Passwort sind dieselben wie an den Schullaptops.</strong>
            </p>
          </div>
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
          <div class="row">
            <Button busy={busy === 'nc'} onClick={() => void startNextcloud()}>
              {ncWaiting ? 'Nextcloud erneut öffnen' : 'Mit Schul-Nextcloud bestätigen'}
            </Button>
            <Button variant="quiet" onClick={reset}>
              Abbrechen
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'done' ? <Loading label="Angemeldet, einen Moment …" /> : null}
    </>
  );
}
