import { useState } from 'preact/hooks';
import { useLocation } from '../lib/router';
import { iosBrowser, platform, useInstallPrompt } from '../lib/pwa';
import { IconAddBox, IconCheck, IconMore, IconQr, IconShare } from './icons';
import { Button } from './ui';

/**
 * Auf dem Handy läuft Blitzblank nur als Web-App vom Home-Bildschirm.
 * Im normalen Browser steht statt der Seite diese Anleitung.
 */
export function InstallGate() {
  const { path, query } = useLocation();
  const { canPrompt, installed, prompt } = useInstallPrompt();
  const [accepted, setAccepted] = useState(false);
  const os = platform();
  const fromQr = path.startsWith('/t/') && query.has('k');

  return (
    <section class="install" aria-labelledby="install-title">
      <img class="install__icon" src="/icon-192.png" alt="" width={72} height={72} />
      <h1 id="install-title">Leg Blitzblank auf deinen Home-Bildschirm</h1>
      <p class="install__lead">
        Auf dem Handy funktioniert Blitzblank nur als App vom Home-Bildschirm. Das dauert zehn Sekunden, kostet nichts und braucht keinen App Store.
      </p>

      {fromQr ? (
        <div class="install__qr">
          <IconQr size={22} />
          <p>
            Du hast einen QR-Code mit der Kamera gescannt. Öffne danach Blitzblank vom Home-Bildschirm und scanne den Code dort noch einmal mit{' '}
            <strong>„Scannen“</strong> unten in der Leiste.
          </p>
        </div>
      ) : null}

      {accepted || installed ? (
        <div class="install__done">
          <IconCheck size={22} />
          <p>
            Fertig! Öffne Blitzblank jetzt über das neue Symbol auf deinem Home-Bildschirm.
          </p>
        </div>
      ) : os === 'android' && canPrompt ? (
        <Button onClick={() => void prompt().then(setAccepted)}>Blitzblank installieren</Button>
      ) : os === 'android' ? (
        <ol class="install__steps">
          <li>
            <span class="install__step-icon">
              <IconMore size={20} />
            </span>
            <span>
              Tippe oben rechts in Chrome auf das <strong>Menü ⋮</strong>.
            </span>
          </li>
          <li>
            <span class="install__step-icon">
              <IconAddBox size={20} />
            </span>
            <span>
              Wähle <strong>„App installieren“</strong> oder <strong>„Zum Startbildschirm hinzufügen“</strong>.
            </span>
          </li>
          <li>
            <span class="install__step-icon">
              <img src="/icon-192.png" alt="" width={20} height={20} />
            </span>
            <span>Öffne Blitzblank über das neue Symbol.</span>
          </li>
        </ol>
      ) : (
        <ol class="install__steps">
          <li>
            <span class="install__step-icon">
              <IconShare size={20} />
            </span>
            <span>
              {iosBrowser() === 'safari' ? (
                <>
                  Tippe unten in Safari auf <strong>Teilen</strong>.
                </>
              ) : (
                <>
                  Tippe auf <strong>Teilen</strong> (oben rechts neben der Adresszeile oder im Menü).
                </>
              )}
            </span>
          </li>
          <li>
            <span class="install__step-icon">
              <IconAddBox size={20} />
            </span>
            <span>
              Scrolle etwas nach unten und wähle <strong>„Zum Home-Bildschirm“</strong>, dann <strong>„Hinzufügen“</strong>.
            </span>
          </li>
          <li>
            <span class="install__step-icon">
              <img src="/icon-192.png" alt="" width={20} height={20} />
            </span>
            <span>Öffne Blitzblank über das neue Symbol. Dort meldest du dich einmal an.</span>
          </li>
        </ol>
      )}

      {os === 'android' && !accepted && !installed ? (
        <p class="install__note">
          Schon installiert? Dann öffne Blitzblank über das Symbol. Kein Menü zu sehen? Öffne diese Seite in Chrome, nicht in WhatsApp oder Instagram.
        </p>
      ) : null}

      <details class="install__why">
        <summary>Warum nur als App?</summary>
        <p>
          Nur so bleibst du dauerhaft angemeldet und kannst die QR-Codes in den Toiletten direkt in Blitzblank scannen. Im Browser müsstest du dich auf dem
          iPhone nach jedem Scan neu anmelden, weil Safari und Apps vom Home-Bildschirm getrennt gespeichert werden.
        </p>
      </details>
    </section>
  );
}
