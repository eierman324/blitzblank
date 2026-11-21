import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { LIMITS, PHOTO_REQUIRED_KINDS, POINTS, REPORT_KIND_LABELS } from '../../shared/rules';
import { PageTitle } from '../components/ui';
import { OPERATOR } from '../content';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';

interface Qa {
  q: string;
  /** Zusätzliche Suchwörter, die nicht in der Frage stehen */
  k?: string;
  a: ComponentChildren;
}

interface Group {
  title: string;
  items: Qa[];
}

const photoKinds = PHOTO_REQUIRED_KINDS.map((k) => REPORT_KIND_LABELS[k]).join(', ');

function groups(aiEnabled: boolean, cleaningEnabled: boolean): Group[] {
  return [
    {
      title: 'Allgemein',
      items: [
        {
          q: 'Was ist Blitzblank?',
          a: (
            <p>
              Eine Web-App, die zeigt, welche Schultoiletten gerade offen sind und in welchem Zustand. Wer Probleme meldet, geschlossene Toiletten meldet oder
              Toiletten besucht und bewertet, bekommt Punkte. So sieht jeder auf einen Blick, wo er hingehen kann, und Probleme werden sichtbar statt ignoriert.
            </p>
          ),
        },
        {
          q: 'Ist das ein Angebot der Schule?',
          k: 'offiziell lehrer schulleitung',
          a: (
            <p>
              Nein. Blitzblank ist ein privates Projekt eines Schülers. Die Schule hat es weder beauftragt noch betreibt sie es, und sie hat keinen Zugriff auf die
              Daten. Mehr dazu unter <Link href="/transparenz">Transparenz</Link> und im <Link href="/impressum">Impressum</Link>.
            </p>
          ),
        },
        {
          q: 'Wer hat die App gemacht?',
          k: 'ki claude vibecoding entwickler',
          a: (
            <p>
              {OPERATOR.name} (eierman). Den Code hat eine KI geschrieben, die Ideen, Regeln und Entscheidungen zu Daten und Punkten kommen von ihm. Die ganze
              Geschichte steht unter <Link href="/transparenz">Transparenz</Link>.
            </p>
          ),
        },
        {
          q: 'Kostet Blitzblank etwas?',
          k: 'geld werbung preis',
          a: <p>Nein. Keine Kosten, keine Werbung, keine In-App-Käufe, kein Verkauf von Daten.</p>,
        },
        {
          q: 'Muss ich eine App installieren?',
          k: 'app store play store herunterladen home-bildschirm',
          a: (
            <p>
              Nicht aus dem App Store. Auf dem Handy musst du Blitzblank aber auf deinen Home-Bildschirm legen, im normalen Browser geht es dort nicht. Das dauert
              zehn Sekunden, siehe „Wie lege ich Blitzblank auf meinen Home-Bildschirm?“ weiter unten. Am Computer läuft Blitzblank einfach im Browser.
            </p>
          ),
        },
        {
          q: 'Welche Toiletten sind dabei?',
          k: 'altbau neubau physik umkleide',
          a: (
            <p>
              Im Altbau Jungs und Mädchen, im Neubau das Erdgeschoss, das 2. OG (Physik) sowie Umkleide 1 und 2, jeweils Jungs und Mädchen. Fehlt eine, schreib an{' '}
              {OPERATOR.email}.
            </p>
          ),
        },
      ],
    },
    {
      title: 'Anmelden und Konto',
      items: [
        {
          q: 'Wer kann mitmachen?',
          k: 'registrieren konto erstellen',
          a: (
            <p>
              Alle mit einem Account der Schul-Nextcloud, also alle, die sich an den Schullaptops anmelden können. Ohne Anmeldung kannst du trotzdem sehen, welche
              Toiletten offen sind.
            </p>
          ),
        },
        {
          q: 'Wie melde ich mich an?',
          k: 'login einloggen',
          a: (
            <>
              <p>Es gibt zwei Wege, du wählst beim Anmelden:</p>
              <ul>
                <li>
                  <strong>Mit WhatsApp (empfohlen):</strong> Du schickst einen kurzen Code per WhatsApp. Nur beim allerersten Mal bestätigst du zusätzlich einmal mit
                  der Schul-Nextcloud, dass du an der Schule bist. Danach reicht immer WhatsApp.
                </li>
                <li>
                  <strong>Mit Nextcloud:</strong> Du meldest dich jedes Mal mit Benutzername und Passwort der Schul-Nextcloud an (dieselben wie an den
                  Schullaptops).
                </li>
              </ul>
            </>
          ),
        },
        {
          q: 'Warum ist WhatsApp empfohlen?',
          a: (
            <p>
              Es ist einfacher (Code schicken, fertig) und privater: Blitzblank braucht dann nur ein einziges Mal Zugriff auf deinen Schul-Account statt bei jeder
              Anmeldung.
            </p>
          ),
        },
        {
          q: 'Schreibt Blitzblank mir auf WhatsApp?',
          k: 'antwort nachricht spam',
          a: (
            <p>
              Nein, nie. Blitzblank empfängt nur deinen Code. Es kommen keine Antworten, keine Werbung und keine Benachrichtigungen. Ob die Anmeldung geklappt hat,
              siehst du direkt auf der Seite.
            </p>
          ),
        },
        {
          q: 'Was passiert mit meiner Handynummer?',
          k: 'telefonnummer',
          a: (
            <p>
              Gespeichert wird nur ein nicht umkehrbarer Code (HMAC) deiner Nummer. Damit erkennt Blitzblank dich beim nächsten Mal wieder, aber niemand kann aus
              dem Code deine Nummer zurückrechnen, auch ich nicht.
            </p>
          ),
        },
        {
          q: 'Ich habe kein WhatsApp. Geht es trotzdem?',
          a: <p>Ja. Wähle beim Anmelden „Mit Nextcloud“. Du musst dich dann nur jedes Mal mit deinem Schul-Account anmelden.</p>,
        },
        {
          q: 'Was macht Blitzblank mit meinem Schul-Account?',
          k: 'nextcloud passwort zugriff app-passwort',
          a: (
            <>
              <p>
                Dein Passwort gibst du auf der Seite der Schul-Nextcloud ein, nicht bei Blitzblank. Nextcloud gibt Blitzblank danach kurz ein App-Passwort. Damit
                fragt Blitzblank genau einmal deine Benutzer-ID ab und widerruft das App-Passwort sofort wieder.
              </p>
              <p>
                Gespeichert wird nur ein nicht umkehrbarer Code der Benutzer-ID, nicht dein Name und nicht dein Passwort. Auf deine Dateien, Mails oder Kalender
                greift Blitzblank nicht zu. Selbst nachprüfen kannst du das in der Nextcloud unter Einstellungen → Sicherheit → Geräte & Sitzungen.
              </p>
            </>
          ),
        },
        {
          q: 'Kann ich mehrere Konten haben?',
          a: <p>Nein. Ein Schul-Account und eine Handynummer gehören immer zu genau einem Konto. So kann niemand mit Zweitkonten Punkte sammeln.</p>,
        },
        {
          q: 'Ich habe eine neue Handynummer. Was jetzt?',
          k: 'handy gewechselt nummer ändern',
          a: (
            <p>
              Melde dich mit WhatsApp von der neuen Nummer an. Weil Blitzblank die Nummer noch nicht kennt, bestätigst du einmal mit der Schul-Nextcloud. Danach
              ist die neue Nummer mit deinem bisherigen Konto verknüpft, Punkte bleiben erhalten.
            </p>
          ),
        },
        {
          q: 'Wie lange bleibe ich angemeldet?',
          k: 'abmelden sitzung',
          a: (
            <p>
              Bis zu 60 Tage auf demselben Gerät, oder bis du dich abmeldest. Im <Link href="/profil">Profil</Link> kannst du dich auch auf allen Geräten
              gleichzeitig abmelden.
            </p>
          ),
        },
        {
          q: 'Wie lösche ich mein Konto?',
          k: 'löschen entfernen',
          a: (
            <p>
              Im <Link href="/profil">Profil</Link> ganz unten. Dein Konto, deine Punkte und deine Fotos werden sofort gelöscht. Deine Meldungen bleiben ohne Bezug
              zu dir stehen, damit der Zustand der Toiletten nicht verfälscht wird.
            </p>
          ),
        },
      ],
    },
    {
      title: 'Toiletten und Status',
      items: [
        {
          q: 'Was bedeuten Offen, Gemeldet, Kritisch und Geschlossen?',
          k: 'farben grün gelb rot status',
          a: (
            <ul>
              <li>
                <strong>Offen</strong> (grün): offen, nichts gemeldet.
              </li>
              <li>
                <strong>Gemeldet</strong> (gelb): offen, aber es gibt eine Meldung oder sie wurde zuletzt mehrfach als dreckig bewertet.
              </li>
              <li>
                <strong>Kritisch</strong> (rot): offen, aber verschmutzt, verstopft oder überflutet, oder es gibt drei oder mehr verschiedene Probleme.
              </li>
              <li>
                <strong>Geschlossen</strong> (rot): abgeschlossen oder gesperrt.
              </li>
            </ul>
          ),
        },
        {
          q: 'Wie aktuell ist die Übersicht?',
          k: 'aktualisieren neu laden',
          a: (
            <p>
              So aktuell wie die letzte Meldung. Die Startseite lädt sich alle 30 Sekunden von selbst neu, solange sie offen ist. Wenn niemand etwas meldet, kann
              ein Status natürlich veraltet sein. Je mehr mitmachen, desto genauer wird es.
            </p>
          ),
        },
        {
          q: 'Kann ich nur Jungs- oder nur Mädchentoiletten sehen?',
          k: 'filter',
          a: <p>Ja, oben auf der Startseite gibt es den Filter Alle / Jungs / Mädchen. Blitzblank merkt sich deine Auswahl auf diesem Gerät.</p>,
        },
      ],
    },
    {
      title: 'Melden',
      items: [
        {
          q: 'Wie melde ich ein Problem?',
          k: 'dreckig verstopft kaputt papier seife',
          a: (
            <p>
              In der Toilette: Scanne den QR-Code innen an der Tür, tippe auf „Problem melden“, wähle aus, was los ist, und mach bei Bedarf ein Foto. Ohne den
              QR-Code geht das bewusst nicht.
            </p>
          ),
        },
        {
          q: 'Warum kann ich Probleme nur per QR-Code melden?',
          a: (
            <p>
              Damit nur melden kann, wer wirklich dort ist. Sonst könnte man vom Klassenzimmer aus Falschmeldungen verschicken und Punkte sammeln. Der QR-Code
              enthält einen geheimen Schlüssel, den der Server bei jeder Meldung prüft.
            </p>
          ),
        },
        {
          q: 'Wie melde ich, dass eine Toilette geschlossen ist?',
          k: 'abgeschlossen gesperrt zu',
          a: (
            <p>
              Über „Melden“ unten in der Leiste: Toilette antippen, optional kurz beschreiben oder das Schild an der Tür fotografieren, absenden. Dafür gibt es{' '}
              {POINTS.closure} Punkte.
            </p>
          ),
        },
        {
          q: 'Warum kann ich per QR-Code nicht „geschlossen“ melden?',
          a: (
            <p>
              Der QR-Code hängt innen an der Tür. Wer ihn scannen kann, steht in einer offenen Toilette. Andersherum geht es: Ist eine Toilette fälschlich als
              geschlossen eingetragen, kannst du sie als wieder offen melden.
            </p>
          ),
        },
        {
          q: 'Wann brauche ich ein Foto?',
          a: (
            <p>
              Bei {photoKinds}. Bei „Kein Papier / keine Seife“ und „Sonstiges“ ist es freiwillig. Fotos machen Meldungen glaubwürdig und helfen beim Prüfen.
            </p>
          ),
        },
        {
          q: 'Was darf auf dem Foto zu sehen sein?',
          k: 'personen spiegel kabine',
          a: (
            <p>
              Nur der Raum und das Problem. <strong>Niemals Personen</strong>, auch nicht im Spiegel und nicht unter der Kabinentür. Fotos mit erkennbaren Personen
              werden sofort gelöscht, und so etwas kann zur Sperrung führen. Ortsdaten und Geräteinfos entfernt Blitzblank automatisch, bevor das Foto hochgeladen
              wird.
            </p>
          ),
        },
        {
          q: 'Was passiert nach dem Melden?',
          k: 'prüfung bestätigung',
          a: (
            <>
              <p>
                Ohne Foto ist deine Meldung sofort für alle sichtbar, mit Foto erst, wenn das Foto freigegeben ist. Sie steht dann als „unbestätigt“ da. Wer
                danach in die Toilette kommt und den QR-Code scannt, kann sagen „stimmt“
                oder „stimmt nicht“. Bei {LIMITS.confirmationsToVerify}× „stimmt“ ist sie bestätigt und du bekommst deine Punkte, bei{' '}
                {LIMITS.rejectionsToDismiss}× „stimmt nicht“ wird sie abgelehnt. Das gilt für Meldungen mit und ohne Foto.
              </p>
              <p>
                {aiEnabled
                  ? 'Hast du ein Foto gemacht, prüft es zuerst eine KI. Zeigt es das Problem eindeutig, ist die Meldung sofort bestätigt. Ist sie unsicher, gibt ein Admin das Foto frei, und erst dann erscheint deine Meldung.'
                  : 'Hast du ein Foto gemacht, gibt es zuerst ein Admin frei. Erst dann erscheint deine Meldung für alle und kann bestätigt werden. Ob die Meldung stimmt, entscheiden danach getrennt davon die Leute vor Ort oder ein Admin.'}
              </p>
            </>
          ),
        },
        {
          q: 'Das Problem wurde schon gemeldet. Was soll ich tun?',
          k: 'doppelt bestätigen',
          a: (
            <p>
              Sag bei der bestehenden Meldung „stimmt“, das geht nach dem Scannen des QR-Codes auf der Seite der Toilette. Das macht sie schneller gültig und
              bringt dir {POINTS.confirm} Punkt. Wer beim Besuch „Dreckig“ wählt, bestätigt passende Meldungen automatisch mit. Dieselbe
              Art von Problem an derselben Toilette kann innerhalb von {LIMITS.duplicateWindowMinutes / 60} Stunden nicht doppelt gemeldet werden.
            </p>
          ),
        },
        {
          q: 'Wann verschwindet eine Meldung wieder?',
          k: 'erledigt',
          a: (
            <p>
              Wenn sie als erledigt markiert wird. Das kann, wer sie gemeldet hat, oder ein Admin. Erledigte Meldungen stehen weiter in der Liste „Erledigte
              Meldungen“ der Toilette.
            </p>
          ),
        },
        {
          q: 'Bekommt der Hausmeister oder die Schule meine Meldung?',
          k: 'notfall hausmeister sekretariat',
          a: (
            <p>
              <strong>Nein, nicht automatisch.</strong> Blitzblank zeigt Probleme nur in der App an. Bei Notfällen wie Wasser auf dem Boden, Verstopfung, Kot,
              Erbrochenem, Blut oder Scherben sag bitte zusätzlich dem Hausmeister oder dem Sekretariat Bescheid, und fass nichts davon selbst an.
            </p>
          ),
        },
        {
          q: 'Was passiert bei Falschmeldungen?',
          k: 'betrug fake',
          a: (
            <p>
              Ein Admin lehnt sie ab, Punkte gibt es dafür keine. Wer absichtlich falsch meldet oder Fotos aus dem Internet benutzt, verliert Punkte und kann gesperrt
              werden.
            </p>
          ),
        },
      ],
    },
    {
      title: 'QR-Codes und Besuche',
      items: [
        {
          q: 'Wofür ist der QR-Code in der Toilette?',
          a: (
            <p>
              Für zwei Dinge: deinen Besuch eintragen ({POINTS.visit} Punkt, mit Bewertung sauber / geht so / dreckig {POINTS.visit + POINTS.visitRating} Punkte) und
              Probleme melden. Scanne ihn am besten mit <strong>„Scannen“</strong> unten in der App. Mit der normalen Kamera landest du auf dem iPhone im Browser
              statt in der App.
            </p>
          ),
        },
        {
          q: 'Wie oft kann ich einen Besuch eintragen?',
          k: 'limit',
          a: (
            <p>
              Bis zu {LIMITS.visitsPerDay} Mal am Tag, mit mindestens {LIMITS.visitCooldownMinutes} Minuten Abstand. Sonst würde sich das Scannen im Vorbeigehen
              lohnen.
            </p>
          ),
        },
        {
          q: 'Darf ich den Link vom QR-Code weitergeben?',
          k: 'teilen screenshot',
          a: (
            <p>
              Bitte nicht. Der Link enthält den geheimen Schlüssel der Toilette. Wird er herumgeschickt, bekommt die Toilette einen neuen QR-Code, und der alte gilt
              nicht mehr. Blitzblank entfernt den Schlüssel deshalb nach dem Eintragen aus der Adresszeile.
            </p>
          ),
        },
        {
          q: 'Der QR-Code fehlt, ist kaputt oder funktioniert nicht.',
          k: 'abgerissen',
          a: <p>Schreib kurz an {OPERATOR.email}, welche Toilette es ist. Dann gibt es einen neuen.</p>,
        },
      ],
    },
    {
      title: 'Punkte und Rangliste',
      items: [
        {
          q: 'Wofür bekomme ich wie viele Punkte?',
          a: (
            <ul>
              <li>Problem mit Foto melden: {POINTS.report}</li>
              <li>Problem ohne Foto melden: {POINTS.reportSimple}</li>
              <li>Fremde Meldung vor Ort bestätigen oder widersprechen: {POINTS.confirm}</li>
              <li>Geschlossene Toilette melden: {POINTS.closure}</li>
              <li>Wieder geöffnet melden: {POINTS.reopen}</li>
              <li>
                Besuch eintragen: {POINTS.visit}, mit Bewertung {POINTS.visit + POINTS.visitRating}
              </li>
            </ul>
          ),
        },
        {
          q: 'Gibt es Grenzen?',
          k: 'tageslimit limit',
          a: (
            <>
              <p>Ja, pro Tag gibt es Punkte für höchstens:</p>
              <ul>
                <li>{LIMITS.reportsPerDay} Meldungen</li>
                <li>{LIMITS.confirmationsPerDay} Abstimmungen zu fremden Meldungen</li>
                <li>{LIMITS.statusChangesPerDay} Mal geschlossen oder wieder offen melden</li>
                <li>{LIMITS.visitsPerDay} Besuche</li>
              </ul>
              <p>Melden kannst du darüber hinaus trotzdem, nur ohne Punkte. Der Tag beginnt um Mitternacht deutscher Zeit.</p>
            </>
          ),
        },
        {
          q: 'Warum habe ich keine Punkte bekommen?',
          a: (
            <ul>
              <li>Deine Meldung ist noch unbestätigt: Es haben noch nicht genug Leute vor Ort „stimmt“ gesagt.</li>
              <li>Du hast das Tageslimit erreicht.</li>
              <li>Du hast deine eigene Meldung zurückgeschaltet (z. B. selbst geschlossen und selbst wieder geöffnet).</li>
              <li>Der Status der Toilette wurde gerade erst geändert (weniger als 30 Minuten), damit sich Hin- und Herschalten nicht lohnt.</li>
              <li>Die Meldung wurde abgelehnt, von einem Admin oder weil andere vor Ort „stimmt nicht“ gesagt haben.</li>
            </ul>
          ),
        },
        {
          q: 'Was bringen mir die Punkte?',
          k: 'preis belohnung gewinnen',
          a: <p>Ehrlich gesagt: im Moment nur Ehre und einen Platz in der Rangliste. Preise gibt es bisher keine.</p>,
        },
        {
          q: 'Wie komme ich in die Rangliste?',
          k: 'spitzname nickname',
          a: (
            <p>
              Im <Link href="/profil">Profil</Link> einen Spitznamen festlegen und „In der Rangliste zeigen“ einschalten. Bist du unter 16, frag vorher deine
              Eltern. Ausschalten geht jederzeit.
            </p>
          ),
        },
        {
          q: 'Wer sieht meine Punkte?',
          a: (
            <p>
              Ohne Rangliste nur du. Mit Rangliste sehen angemeldete Nutzer deinen Spitznamen und deine Punkte. Dein echter Name taucht nirgends auf, weil
              Blitzblank ihn gar nicht kennt.
            </p>
          ),
        },
        {
          q: 'Welche Spitznamen sind erlaubt?',
          a: (
            <p>
              3 bis 20 Zeichen, Buchstaben, Zahlen, Leerzeichen, Punkt, Unterstrich und Bindestrich. Nicht dein echter Name, und nichts Beleidigendes. Unpassende
              Namen setzen Admins zurück.
            </p>
          ),
        },
        {
          q: 'Was bedeuten 7 Tage, 30 Tage und Gesamt?',
          a: <p>Die Rangliste zählt nur die Punkte aus diesem Zeitraum. So haben auch Neue eine Chance, in der Wochenwertung vorne zu landen.</p>,
        },
      ],
    },
    {
      title: 'Datenschutz und Sicherheit',
      items: [
        {
          q: 'Was speichert Blitzblank über mich?',
          k: 'daten dsgvo',
          a: (
            <p>
              Codes statt Klardaten für Schul-Account und Handynummer, optional einen Spitznamen, deine Meldungen, Besuche und Punkte, und Fotos für 30 Tage. Alles
              im Detail unter <Link href="/datenschutz">Datenschutz</Link>.
            </p>
          ),
        },
        {
          q: 'Kann die Schule sehen, was ich melde?',
          k: 'lehrer anonym',
          a: (
            <p>
              Nein, die Schule hat keinen Zugriff. Meldungen sind in der App für alle sichtbar, aber ohne deinen Namen. Admins sehen, welches Konto etwas gemeldet
              hat, kennen aber nur den Spitznamen, falls du einen gesetzt hast.
            </p>
          ),
        },
        {
          q: 'Wer sind die Admins?',
          a: (
            <p>
              Im Moment nur der Betreiber, {OPERATOR.name}. Admins geben Fotos frei oder löschen sie, entscheiden über Meldungen, setzen Spitznamen zurück und
              können Konten sperren.
            </p>
          ),
        },
        {
          q: 'Wie lange bleiben Fotos gespeichert?',
          a: (
            <p>
              30 Tage, danach werden sie automatisch gelöscht. Hochgeladene, aber nie abgeschickte Fotos verschwinden nach einem Tag. Fotos mit Personen werden
              sofort gelöscht.
            </p>
          ),
        },
        {
          q: 'Wer sieht meine Fotos?',
          a: (
            <p>
              Erst einmal nur du und die Admins. Für die anderen Angemeldeten wird ein Foto erst sichtbar, wenn es geprüft und freigegeben ist
              {aiEnabled ? ' (von der KI oder einem Admin)' : ' (von einem Admin)'}. Ohne Anmeldung kommt niemand an die Fotos, auch keine Suchmaschinen.
            </p>
          ),
        },
        {
          q: 'Werden meine Fotos von einer KI angeschaut?',
          k: 'claude anthropic',
          a: aiEnabled ? (
            <p>
              Ja. Eine KI (Claude von Anthropic) prüft, ob das Foto zur Meldung passt. Sie bekommt nur das Foto und die Art der Meldung, nichts über dich, und
              Anthropic trainiert damit nicht.
            </p>
          ) : (
            <p>Im Moment nicht. Die Funktion ist eingebaut, aber ausgeschaltet. Wird sie eingeschaltet, steht das hier und unter Datenschutz.</p>
          ),
        },
        {
          q: 'Benutzt Blitzblank Tracking oder Werbe-Cookies?',
          a: <p>Nein. Es gibt nur ein Cookie, das dich angemeldet hält. Keine Analyse-Tools, keine Werbung, keine Tracker.</p>,
        },
        {
          q: 'Ich bin unter 16. Darf ich mitmachen?',
          k: 'eltern alter minderjährig',
          a: (
            <p>
              Ja. Für die normale Nutzung brauchst du keine Erlaubnis deiner Eltern. Nur wenn du in der öffentlichen Rangliste auftauchen willst, sollten deine Eltern
              einverstanden sein.
            </p>
          ),
        },
      ],
    },
    {
      title: 'Technik und Hilfe',
      items: [
        {
          q: 'Wie lege ich Blitzblank auf meinen Home-Bildschirm?',
          k: 'app icon homescreen startbildschirm installieren',
          a: (
            <ul>
              <li>
                <strong>iPhone (Safari):</strong> Teilen-Knopf → „Zum Home-Bildschirm“.
              </li>
              <li>
                <strong>Android (Chrome):</strong> Menü ⋮ → „Zum Startbildschirm hinzufügen“ oder „App installieren“.
              </li>
            </ul>
          ),
        },
        {
          q: 'Warum muss ich Blitzblank auf den Home-Bildschirm legen?',
          k: 'browser web-app pwa',
          a: (
            <p>
              Nur so bleibst du dauerhaft angemeldet und kannst die QR-Codes direkt in Blitzblank scannen. Auf dem iPhone speichern Safari und Apps vom
              Home-Bildschirm Anmeldungen getrennt. Im Browser müsstest du dich deshalb ständig neu anmelden.
            </p>
          ),
        },
        {
          q: 'Ich habe den QR-Code mit der Kamera gescannt und lande im Browser.',
          k: 'kamera safari chrome scannen',
          a: (
            <p>
              Das liegt am Handy: Auf dem iPhone öffnet die Kamera Links immer in Safari. Öffne stattdessen Blitzblank vom Home-Bildschirm und tippe unten auf{' '}
              <strong>„Scannen“</strong>. Auf Android öffnet sich meist direkt die App, wenn du sie über Chrome installiert hast.
            </p>
          ),
        },
        {
          q: 'Auf welchen Geräten funktioniert Blitzblank?',
          k: 'browser handy laptop',
          a: <p>Auf jedem halbwegs aktuellen Handy, Tablet oder Computer mit Browser. Du brauchst eine Internetverbindung.</p>,
        },
        {
          q: 'Das Foto lässt sich nicht hochladen.',
          k: 'kamera fehler upload',
          a: (
            <p>
              Erlaube dem Browser den Zugriff auf die Kamera oder wähle ein Bild aus der Galerie. Pro Tag gehen bis zu {LIMITS.uploadsPerDay} Fotos. Klappt es
              trotzdem nicht, lade die Seite neu und versuch es noch einmal.
            </p>
          ),
        },
        ...(cleaningEnabled
          ? []
          : [
              {
                q: 'Kann ich Toiletten saubermachen und dafür Punkte bekommen?',
                k: 'putzen reinigen',
                a: <p>Im Moment nicht. Die Funktion ist eingebaut, aber ausgeschaltet. Vielleicht kommt sie später.</p>,
              },
            ]),
        {
          q: 'Ich habe einen Fehler gefunden oder eine Idee.',
          k: 'bug feedback vorschlag kontakt',
          a: <p>Sehr gern: {OPERATOR.email}. Bei Sicherheitslücken bitte nicht öffentlich posten, sondern direkt dorthin schreiben.</p>,
        },
      ],
    },
  ];
}

function normalize(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

export function FaqPage() {
  const { config } = useSession();
  const [query, setQuery] = useState('');
  const all = useMemo(() => groups(Boolean(config?.aiEnabled), Boolean(config?.cleaningEnabled)), [config?.aiEnabled, config?.cleaningEnabled]);
  const needle = normalize(query.trim());
  const shown = needle
    ? all.map((g) => ({ ...g, items: g.items.filter((i) => normalize(`${i.q} ${i.k ?? ''} ${g.title}`).includes(needle)) })).filter((g) => g.items.length)
    : all;
  const count = all.reduce((n, g) => n + g.items.length, 0);

  return (
    <>
      <PageTitle sub={`${count} Antworten auf alles, was man zu Blitzblank fragen kann. Tippe auf eine Frage, um die Antwort zu sehen.`}>Fragen & Antworten</PageTitle>

      <div class="field">
        <label class="field__label" for="faq-search">
          Suchen
        </label>
        <input id="faq-search" class="input" type="search" value={query} onInput={(e) => setQuery(e.currentTarget.value)} placeholder="z. B. Punkte, WhatsApp, Foto" />
      </div>

      {shown.length === 0 ? (
        <p class="empty">
          Dazu gibt es noch keine Antwort. Frag gern direkt: {OPERATOR.email}
        </p>
      ) : null}

      {shown.map((g) => (
        <section key={g.title} class="faq-group" aria-labelledby={`faq-${g.title}`}>
          <h2 id={`faq-${g.title}`}>{g.title}</h2>
          <div class="faq">
            {g.items.map((i) => (
              <details key={i.q} class="faq__item" open={Boolean(needle)}>
                <summary class="faq__q">{i.q}</summary>
                <div class="faq__a">{i.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
