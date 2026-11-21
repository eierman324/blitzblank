import { PageTitle } from '../components/ui';
import { OPERATOR } from '../content';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';

export function TransparencyPage() {
  const { config } = useSession();
  return (
    <article class="prose">
      <PageTitle sub="Wer Blitzblank gemacht hat, wie die App entstanden ist und was das für dich bedeutet.">Transparenz</PageTitle>

      <h2>Wer dahintersteckt</h2>
      <p>
        Blitzblank ist ein privates Projekt von {OPERATOR.name} (eierman), Schüler an der Schule. Es ist kein offizielles Angebot der Schule und nicht mit ihr
        verbunden oder von ihr beauftragt. Es gibt keine Firma, keinen Auftraggeber und kein Geschäftsmodell.
      </p>

      <h2>Wie die App entstanden ist</h2>
      <p>
        Den Programmcode hat eine KI geschrieben: <strong>Claude</strong> von Anthropic, im Werkzeug Claude Code. Ich habe keine Zeile selbst programmiert. Man
        nennt das oft „Vibecoding“.
      </p>
      <p>
        Auf Blitzblank trifft das aber nur halb zu. Code geschrieben habe ich nicht, aber ich habe vieles entschieden. Das ist nicht „nach Gefühl“ passiert,
        sondern war Konzeptarbeit:
      </p>
      <ul>
        <li>
          <strong>Was die App kann:</strong> zeigen, welche Toiletten offen sind, Probleme per QR-Code direkt in der Toilette melden, geschlossene Toiletten von
          außen melden, Besuche eintragen, Punkte und eine freiwillige Rangliste.
        </li>
        <li>
          <strong>Wie mit Daten umgegangen wird:</strong> Von Schul-Account und Handynummer wird nur ein nicht umkehrbarer Code (HMAC) gespeichert, nie die echten
          Daten. Fotos werden nach 30 Tagen automatisch gelöscht. Das Nextcloud-App-Passwort wird nach einer einzigen Abfrage sofort widerrufen.
        </li>
        <li>
          <strong>Wie Punkte vergeben werden:</strong> wofür es wie viele gibt, die Tageslimits, dass Meldungen erst nach Bestätigung zählen und dass man mit
          Hin- und Herschalten keine Punkte sammeln kann. Alles steht unter <Link href="/so-gehts">So funktioniert's</Link>.
        </li>
        <li>
          <strong>Dass WhatsApp nie zurückschreibt:</strong> Blitzblank empfängt deinen Code nur. Antworten kosten Geld und würden mehr Daten erzeugen als nötig.
        </li>
        <li>
          <strong>Wer was melden kann:</strong> Probleme nur, wer per QR-Code wirklich in der Toilette ist; „geschlossen“ nur von außen, weil der Code innen an
          der Tür hängt.
        </li>
      </ul>

      <h2>Wer was gemacht hat</h2>
      <div class="split">
        <section>
          <h3>Ich</h3>
          <ul>
            <li>Idee, Name und Funktionsumfang</li>
            <li>Regeln für Punkte, Limits und Melden</li>
            <li>Entscheidungen zu Datenschutz und Datensparsamkeit</li>
            <li>Gestaltung: was wo stehen soll, was weg muss</li>
            <li>Ausprobieren, Fehler finden, Freigeben jeder Änderung</li>
            <li>Betrieb: Domain, Cloudflare, WhatsApp-Nummer</li>
          </ul>
        </section>
        <section>
          <h3>Die KI</h3>
          <ul>
            <li>Den gesamten Programmcode (Server und Oberfläche)</li>
            <li>Die automatischen Tests</li>
            <li>Vorschläge für Umsetzung und Texte</li>
            <li>Entwürfe für Datenschutz- und Rechtstexte</li>
          </ul>
        </section>
      </div>

      <h2>Wie geprüft wird</h2>
      <ul>
        <li>Jede Änderung läuft als eigener Zwischenstand (Pull Request) und geht erst live, wenn ich sie freigebe.</li>
        <li>Automatische Tests prüfen unter anderem Anmeldung, WhatsApp-Codes, Registrierung und die Punkteregeln.</li>
        <li>Neue Funktionen werden vor dem Veröffentlichen im Browser ausprobiert, auch in Handygröße.</li>
      </ul>
      <p>
        Was es <strong>nicht</strong> gab: eine professionelle Sicherheitsprüfung und eine Prüfung der Rechtstexte durch einen Anwalt. Wenn dir eine Lücke oder ein
        Fehler auffällt, sag mir bitte Bescheid: {OPERATOR.email}.
      </p>

      <h2>KI in der App selbst</h2>
      <p>
        {config?.aiEnabled
          ? 'Fotos von Meldungen werden automatisch von einer KI (Claude) geprüft. Sie bekommt nur das Foto und die Art der Meldung, nichts über dich. Ist sie unsicher, entscheiden Mitschüler oder ein Admin.'
          : 'Im Moment nicht. Eine automatische Fotoprüfung per KI ist eingebaut, aber ausgeschaltet. Fotos gibt ein Admin frei, ob eine Meldung stimmt, entscheiden Mitschüler vor Ort. Sollte sie eingeschaltet werden, steht das hier und auf der Datenschutzseite.'}
      </p>

      <h2>Geld</h2>
      <p>
        Blitzblank ist kostenlos, hat keine Werbung und verkauft keine Daten. Die App läuft auf kostenlosen Angeboten von Cloudflare; die Domain zahle ich selbst.
      </p>

      <h2>Quellcode</h2>
      <p>Der Code liegt bei GitHub und ist im Moment nicht öffentlich.</p>
    </article>
  );
}
