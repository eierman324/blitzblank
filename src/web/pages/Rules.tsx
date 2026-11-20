import { LIMITS, POINTS, REPORT_KIND_LABELS, PHOTO_REQUIRED_KINDS } from '../../shared/rules';
import { PageTitle } from '../components/ui';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';

export function RulesPage() {
  const { config } = useSession();
  const photoKinds = PHOTO_REQUIRED_KINDS.map((k) => REPORT_KIND_LABELS[k]).join(', ');
  const cleaning = config?.cleaningEnabled === true;

  return (
    <article class="prose">
      <PageTitle sub="Blitzblank zeigt, welche Toiletten offen und in Ordnung sind. Wer hilft, dass das so bleibt, bekommt Punkte.">So funktioniert's</PageTitle>

      <h2>Punkte</h2>
      <table class="points-table">
        <tbody>
          <tr>
            <th scope="row">Problem mit Foto melden ({photoKinds}), per QR-Code in der Toilette</th>
            <td>+{POINTS.report}</td>
          </tr>
          <tr>
            <th scope="row">Problem ohne Foto melden (z. B. kein Papier), per QR-Code in der Toilette</th>
            <td>+{POINTS.reportSimple}</td>
          </tr>
          <tr>
            <th scope="row">Fremde Meldung bestätigen</th>
            <td>+{POINTS.confirm}</td>
          </tr>
          <tr>
            <th scope="row">Geschlossene Toilette melden (über „Melden“)</th>
            <td>+{POINTS.closure}</td>
          </tr>
          <tr>
            <th scope="row">Wieder geöffnet melden</th>
            <td>+{POINTS.reopen}</td>
          </tr>
          {cleaning ? (
            <tr>
              <th scope="row">Saubermachen mit Vorher- und Nachher-Foto</th>
              <td>
                +{POINTS.cleaningBase} bis +{POINTS.cleaningBase + POINTS.cleaningBonusMax}
              </td>
            </tr>
          ) : null}
          <tr>
            <th scope="row">Besuch per QR-Code eintragen (mit Bewertung)</th>
            <td>
              +{POINTS.visit} (+{POINTS.visit + POINTS.visitRating})
            </td>
          </tr>
        </tbody>
      </table>

      <h2>Wie geprüft wird</h2>
      <p>
        {config?.aiEnabled
          ? `Fotos prüft zuerst eine KI: Ist das ein Sanitärraum, ist das Problem zu sehen${cleaning ? ', ist bei einer Reinigung wirklich ein Unterschied da' : ''}? Ist sie sich unsicher, entscheidet ein Mensch.`
          : `Meldungen mit Foto werden gültig, sobald zwei Mitschüler sie bestätigen oder ein Admin sie freigibt.${cleaning ? ' Reinigungen gibt ein Admin frei.' : ''}`}{' '}
        Wer betrügt, verliert die Punkte und kann gesperrt werden.
      </p>

      <h2>Grenzen, damit es fair bleibt</h2>
      <ul>
        <li>Punkte für höchstens {LIMITS.reportsPerDay} Meldungen pro Tag.</li>
        {cleaning ? (
          <li>
            Höchstens {LIMITS.cleaningsPerDay} Reinigungen pro Tag, dieselbe Toilette frühestens nach {LIMITS.cleaningCooldownMinutes / 60} Stunden wieder.
          </li>
        ) : null}
        <li>
          Höchstens {LIMITS.visitsPerDay} Besuche pro Tag, mit mindestens {LIMITS.visitCooldownMinutes} Minuten Abstand.
        </li>
        <li>Jedes Foto zählt nur einmal.</li>
        <li>Falsche Meldungen oder Fotos aus dem Internet sind Betrug und kosten die Punkte.</li>
      </ul>

      <h2>Sicherheit geht vor</h2>
      <p>
        Kot, Erbrochenes, Blut, Scherben und Verstopfungen fasst du nicht an. Melde sie hier und sag dem Hausmeister oder dem Sekretariat Bescheid.
      </p>

      <h2>Rangliste</h2>
      <p>
        Die Rangliste ist freiwillig. Du erscheinst dort nur, wenn du einen Spitznamen festlegst und die Teilnahme in deinem <Link href="/profil">Profil</Link>{' '}
        einschaltest.
      </p>
    </article>
  );
}
