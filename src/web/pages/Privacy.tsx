import { PageTitle } from '../components/ui';
import { OPERATOR, SCHOOL_DISCLAIMER } from '../content';
import { useSession } from '../lib/session';

export function PrivacyPage() {
  const { config } = useSession();
  return (
    <article class="prose">
      <PageTitle sub="Blitzblank speichert so wenig wie möglich. Hier steht, was genau und warum.">Datenschutz</PageTitle>

      <h2>Verantwortlich</h2>
      <p>
        {OPERATOR.name}
        <br />
        {OPERATOR.street}, {OPERATOR.city}, {OPERATOR.country}
        <br />
        E-Mail: {OPERATOR.email}
      </p>
      <p>{SCHOOL_DISCLAIMER} Die Schule verarbeitet keine Daten aus Blitzblank und ist nicht Ansprechpartner dafür.</p>

      <h2>Was gespeichert wird</h2>
      <ul>
        <li>
          <strong>Schul-Account:</strong> Bei der Registrierung bestätigst du über die Schul-Nextcloud ({config?.nextcloudHost ?? 'Schul-Nextcloud'}), dass du an der
          Schule bist. Gespeichert wird nur ein nicht umkehrbarer Code (HMAC-SHA256) deiner Benutzer-ID, nicht die ID selbst, nicht dein Name, nicht dein Passwort.
        </li>
        <li>
          <strong>Handynummer:</strong> Wenn du den Code per WhatsApp schickst, speichern wir ebenfalls nur einen nicht umkehrbaren Code deiner Nummer, damit jede
          Person nur ein Konto hat und du dich später nur per WhatsApp anmelden kannst.
        </li>
        <li>
          <strong>Spitzname:</strong> nur wenn du einen festlegst. Er erscheint nur in der Rangliste, wenn du das einschaltest.
        </li>
        <li>
          <strong>Aktivität:</strong> Meldungen, Bestätigungen, Reinigungen, Besuche und Punkte, jeweils mit Zeitpunkt.
        </li>
        <li>
          <strong>Fotos:</strong> werden auf deinem Gerät verkleinert, dabei werden Ortsdaten und Geräteinformationen entfernt. Sie sind nur für angemeldete Nutzer
          sichtbar und werden nach 30 Tagen automatisch gelöscht. Fotos, auf denen Personen erkennbar sind, werden sofort gelöscht.
        </li>
        <li>
          <strong>Technisches:</strong> ein Sitzungs-Cookie (nur zum Angemeldet-Bleiben, kein Tracking) und kurzfristig ein Code deiner IP-Adresse als Schutz vor
          Missbrauch bei der Anmeldung.
        </li>
      </ul>

      <h2>Die Nextcloud-Anmeldung im Detail</h2>
      <p>
        Nextcloud kennt nur eine Art, fremden Apps Zugriff zu geben: ein App-Passwort mit vollem Zugriff. Blitzblank nutzt es genau einmal, um deine Benutzer-ID
        abzufragen, und löscht es unmittelbar danach wieder. Es wird weder gespeichert noch protokolliert. Der Quellcode ist dafür nachprüfbar. In der Nextcloud
        unter Einstellungen → Sicherheit → Geräte & Sitzungen kannst du selbst sehen, dass kein Zugriff übrig bleibt.
      </p>

      <h2>Dienstleister</h2>
      <ul>
        <li>
          <strong>Cloudflare</strong> betreibt Server, Datenbank (Region Westeuropa) und Fotospeicher.
        </li>
        <li>
          <strong>WhatsApp (Meta)</strong> stellt die Nachricht mit deinem Code zu. Dafür gelten die Bedingungen von WhatsApp.
        </li>
        {config?.aiEnabled ? (
          <li>
            <strong>Anthropic (Claude)</strong> prüft Fotos automatisch. Übermittelt werden nur das Foto und die Art der Meldung, keine Angaben zu deiner Person.
            Die Verarbeitung kann in den USA stattfinden.
          </li>
        ) : null}
      </ul>

      <h2>Deine Rechte</h2>
      <p>
        Du kannst dein Konto jederzeit im Profil selbst löschen. Dabei werden dein Konto, deine Punkte und deine Fotos entfernt; deine Meldungen bleiben ohne Bezug
        zu dir erhalten. Für Auskunft, Berichtigung oder Fragen wende dich an den oben genannten Kontakt.
      </p>
    </article>
  );
}
