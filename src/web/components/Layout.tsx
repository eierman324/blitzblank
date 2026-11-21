import type { ComponentChildren } from 'preact';
import { useAdminMode } from '../lib/adminMode';
import { needsHomeScreen } from '../lib/pwa';
import { Link, useLocation } from '../lib/router';
import { useSession } from '../lib/session';
import { IconBroom, IconFlag, IconHome, IconQr, IconTrophy, IconUser } from './icons';
import { InstallGate } from './InstallGate';

const NAV = [
  { href: '/', label: 'Übersicht', icon: IconHome, match: (p: string) => p === '/' || p.startsWith('/t/') },
  { href: '/scannen', label: 'Scannen', icon: IconQr, match: (p: string) => p.startsWith('/scannen') },
  { href: '/melden', label: 'Melden', icon: IconFlag, match: (p: string) => p.startsWith('/melden') },
  { href: '/putzen', label: 'Putzen', icon: IconBroom, match: (p: string) => p.startsWith('/putzen'), cleaning: true },
  { href: '/rangliste', label: 'Rangliste', icon: IconTrophy, match: (p: string) => p.startsWith('/rangliste') },
  { href: '/profil', label: 'Profil', icon: IconUser, match: (p: string) => p.startsWith('/profil') || p.startsWith('/anmelden') || p.startsWith('/admin') },
];

/** Diese Seiten sind auch im Handy-Browser lesbar (Rechtliches und Infos). */
const OPEN_IN_BROWSER = ['/datenschutz', '/impressum', '/transparenz', '/fragen', '/so-gehts'];

export function Layout({ children }: { children: ComponentChildren }) {
  const { path } = useLocation();
  const { me, config } = useSession();
  // Auf dem Handy nur als Web-App vom Home-Bildschirm
  const browserOnPhone = needsHomeScreen();
  const adminMode = useAdminMode();
  const gate = browserOnPhone && !OPEN_IN_BROWSER.includes(path);
  // Putzen erst zeigen, wenn die Einstellungen geladen sind und es eingeschaltet ist
  const nav = NAV.filter((n) => !n.cleaning || config?.cleaningEnabled === true);

  return (
    <div class="shell">
      <a class="skip" href="#inhalt">
        Zum Inhalt springen
      </a>
      <header class="topbar">
        <Link href="/" class="wordmark" aria-label="Blitzblank – zur Übersicht">
          <span class="wordmark__plate">Blitzblank</span>
        </Link>
        {adminMode ? (
          <Link href="/admin" class="admin-badge" title="Admin-Modus ist an – im Admin-Bereich ausschalten">
            Admin-Modus
          </Link>
        ) : null}
        {browserOnPhone ? null : me ? (
          <Link href="/profil" class="points-pill" aria-label={`${me.points.total} ${me.points.total === 1 ? 'Punkt' : 'Punkte'}, zum Profil`}>
            <strong>{me.points.total}</strong> {me.points.total === 1 ? 'Punkt' : 'Punkte'}
          </Link>
        ) : me === null ? (
          <Link href="/anmelden" class="btn btn--secondary btn--small">
            Anmelden
          </Link>
        ) : null}
      </header>

      <main id="inhalt" class="content" tabIndex={-1}>
        {gate ? <InstallGate /> : children}
      </main>

      <footer class="footer">
        <nav class="footer__links" aria-label="Infos und Rechtliches">
          <Link href="/so-gehts">So funktioniert's</Link>
          <Link href="/fragen">Fragen & Antworten</Link>
          <Link href="/transparenz">Transparenz</Link>
          <Link href="/datenschutz">Datenschutz</Link>
          <Link href="/impressum">Impressum</Link>
          {me?.role === 'admin' ? <Link href="/admin">Admin</Link> : null}
        </nav>
        <p class="footer__note">
          Privates Projekt, kein offizielles Angebot der Schule. made by{' '}
          <a href="https://eierman.cc" target="_blank" rel="noopener">
            eierman
          </a>
        </p>
      </footer>

      <nav class="tabbar" aria-label="Hauptnavigation" hidden={browserOnPhone}>
        {nav.map(({ href, label, icon: Icon, match }) => (
          <Link key={href} href={href} class="tabbar__item" aria-current={match(path) ? 'page' : undefined}>
            <Icon size={24} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Hinweis, wenn eine Seite eine Anmeldung braucht. */
export function LoginRequired({ what }: { what: string }) {
  const { path, query } = useLocation();
  const next = encodeURIComponent(path + (query.toString() ? `?${query}` : ''));
  return (
    <section class="gate">
      <h1>Erst anmelden</h1>
      <p>Um {what}, brauchst du ein Konto. Die Anmeldung dauert eine Minute und läuft über WhatsApp und deinen Schul-Account.</p>
      <Link href={`/anmelden?weiter=${next}`} class="btn btn--primary">
        Anmelden
      </Link>
    </section>
  );
}
