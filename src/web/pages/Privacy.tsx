import { PageTitle } from '../components/ui';
import { OPERATOR, SCHOOL_DISCLAIMER } from '../content';
import { useSession } from '../lib/session';

export function PrivacyPage() {
  const { config } = useSession();
  const nc = config?.nextcloudHost ?? 'Schul-Nextcloud';
  return (
    <article class="prose">
      <PageTitle sub="Blitzblank speichert so wenig wie möglich. Hier steht, was genau, warum und auf welcher Grundlage.">Datenschutz</PageTitle>

      <h2>Verantwortlich</h2>
      <p>
        {OPERATOR.name}
        <br />
        {OPERATOR.street}, {OPERATOR.city}, {OPERATOR.country}
        <br />
        E-Mail: {OPERATOR.email}
      </p>
      <p>{SCHOOL_DISCLAIMER} Die Schule verarbeitet keine Daten aus Blitzblank und ist nicht Ansprechpartner dafür.</p>

      <h2>Kurz gesagt</h2>
      <p>
        Blitzblank richtet sich an Schülerinnen und Schüler, auch unter 16. Deshalb beruht alles, was für die App nötig ist, nicht auf einer Einwilligung, sondern
        auf einem <strong>berechtigten Interesse</strong> (Art. 6 Abs. 1 lit. f DSGVO): saubere und funktionierende Schultoiletten, fair verteilte Punkte und
        Schutz vor Missbrauch. Dabei wird besonders berücksichtigt, dass Kinder und Jugendliche die App nutzen: Es gibt keine Klarnamen, keine Werbung, kein
        Tracking, keine Weitergabe zum Verkauf, und Personen dürfen auf Fotos nie zu sehen sein. Freiwillig und nur mit Einwilligung ist allein die Rangliste.
      </p>

      <h2>Was gespeichert wird und warum</h2>
      <ul>
        <li>
          <strong>Schul-Account:</strong> Bei der Registrierung bestätigst du über die Schul-Nextcloud ({nc}), dass du an der Schule bist. Gespeichert wird nur ein
          nicht umkehrbarer Code (HMAC-SHA256) deiner Benutzer-ID, nicht die ID selbst, nicht dein Name, nicht dein Passwort.
          <br />
          <em>Zweck:</em> nur Leute von der Schule, ein Konto pro Person. <em>Grundlage:</em> Art. 6 Abs. 1 lit. f DSGVO. <em>Dauer:</em> bis du dein Konto löschst.
        </li>
        <li>
          <strong>Handynummer:</strong> Wenn du den Code per WhatsApp schickst, speichern wir ebenfalls nur einen nicht umkehrbaren Code deiner Nummer.
          <br />
          <em>Zweck:</em> ein Konto pro Person und einfache Anmeldung per WhatsApp. <em>Grundlage:</em> Art. 6 Abs. 1 lit. f DSGVO. <em>Dauer:</em> bis du dein
          Konto löschst.
        </li>
        <li>
          <strong>Meldungen, Bestätigungen, Besuche und Punkte</strong>, jeweils mit Zeitpunkt.
          <br />
          <em>Zweck:</em> anzeigen, welche Toiletten offen und sauber sind, und Punkte fair vergeben. <em>Grundlage:</em> Art. 6 Abs. 1 lit. f DSGVO.{' '}
          <em>Dauer:</em> bis du dein Konto löschst; Meldungen bleiben danach ohne Bezug zu dir erhalten.
        </li>
        <li>
          <strong>Fotos:</strong> werden auf deinem Gerät verkleinert, dabei werden Ortsdaten und Geräteinformationen entfernt. Andere angemeldete Nutzer
          sehen sie erst, nachdem sie geprüft und freigegeben wurden; vorher nur du und die Admins.
          <br />
          <em>Zweck:</em> Meldungen nachvollziehbar machen. <em>Grundlage:</em> Art. 6 Abs. 1 lit. f DSGVO. <em>Dauer:</em> automatisch gelöscht nach 30 Tagen
          (bei noch ungeprüften Meldungen, sobald entschieden ist); Fotos mit erkennbaren Personen sofort.
        </li>
        <li>
          <strong>Spitzname und Rangliste:</strong> Ein Spitzname ist freiwillig. In der Rangliste erscheinst du nur, wenn du das im Profil einschaltest.
          <br />
          <em>Grundlage:</em> deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). <strong>Unter 16</strong> brauchst du dafür das Einverständnis deiner Eltern
          (Art. 8 DSGVO). Du kannst die Einwilligung jederzeit im Profil widerrufen, indem du die Rangliste ausschaltest.
        </li>
        <li>
          <strong>Technisches:</strong> ein Sitzungs-Cookie (nur zum Angemeldet-Bleiben, kein Tracking) und während der Anmeldung ein Code deiner IP-Adresse gegen
          Missbrauch.
          <br />
          <em>Grundlage:</em> Art. 6 Abs. 1 lit. f DSGVO; das Cookie ist technisch unbedingt erforderlich (§ 25 Abs. 2 TDDDG). <em>Dauer:</em> Sitzung höchstens
          60 Tage oder bis zum Abmelden, IP-Code höchstens einen Tag.
        </li>
      </ul>

      <h2>Die Nextcloud-Anmeldung im Detail</h2>
      <p>
        Nextcloud kennt nur eine Art, fremden Apps Zugriff zu geben: ein App-Passwort mit vollem Zugriff. Blitzblank nutzt es genau einmal, um deine Benutzer-ID
        abzufragen, und löscht es unmittelbar danach wieder. Es wird weder gespeichert noch protokolliert. In der Nextcloud
        unter Einstellungen → Sicherheit → Geräte & Sitzungen kannst du selbst sehen, dass kein Zugriff übrig bleibt.
      </p>

      <h2>Dienstleister (Auftragsverarbeiter)</h2>
      <p>Diese Firmen verarbeiten Daten nur im Auftrag von Blitzblank. Mit allen besteht ein Auftragsverarbeitungsvertrag (Art. 28 DSGVO).</p>
      <ul>
        <li>
          <strong>Cloudflare, Inc.</strong> (USA) betreibt Server, Datenbank und Fotospeicher. Datenbank und Fotos liegen in der Region Westeuropa; Anfragen können
          aber über Server weltweit laufen.
        </li>
        <li>
          <strong>Meta</strong> (WhatsApp) stellt die Nachricht mit deinem Code zu. Blitzblank schreibt dir nicht zurück. Für deine
          WhatsApp-Nutzung selbst gelten zusätzlich die Bedingungen von WhatsApp.
        </li>
        {config?.aiEnabled ? (
          <li>
            <strong>Anthropic, PBC</strong> (USA) prüft Fotos automatisch (Claude). Übermittelt werden nur das Foto und die Art der Meldung, keine Angaben zu
            deiner Person. Anthropic nutzt die Daten nicht zum Training.
          </li>
        ) : null}
      </ul>

      <h2>Übermittlung in die USA</h2>
      <p>
        Bei {config?.aiEnabled ? 'Cloudflare, Meta und Anthropic' : 'Cloudflare und Meta'} können Daten in die USA gelangen. Grundlage ist der
        Angemessenheitsbeschluss der EU-Kommission zum EU-US Data Privacy Framework (Art. 45 DSGVO), soweit das Unternehmen danach zertifiziert ist, und
        ergänzend die EU-Standardvertragsklauseln (Art. 46 Abs. 2 lit. c DSGVO) aus den Auftragsverarbeitungsverträgen.
      </p>

      <h2>Deine Rechte</h2>
      <p>
        Du kannst dein Konto jederzeit im Profil selbst löschen. Dabei werden dein Konto, deine Punkte und deine Fotos entfernt; deine Meldungen bleiben ohne Bezug
        zu dir erhalten.
      </p>
      <p>
        Außerdem hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit (Art. 15 bis 20 DSGVO). Gegen
        Verarbeitungen auf Grundlage des berechtigten Interesses kannst du jederzeit <strong>widersprechen</strong> (Art. 21 DSGVO). Eine Einwilligung kannst du
        jederzeit widerrufen. Melde dich dafür beim oben genannten Kontakt.
      </p>
      <p>
        Du kannst dich auch bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Landesbeauftragten für den Datenschutz und die
        Informationsfreiheit Baden-Württemberg.
      </p>
    </article>
  );
}
