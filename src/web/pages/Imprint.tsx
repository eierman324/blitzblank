import { PageTitle } from '../components/ui';
import { OPERATOR, SCHOOL_DISCLAIMER } from '../content';
import { Link } from '../lib/router';

export function ImprintPage() {
  return (
    <article class="prose">
      <PageTitle>Impressum</PageTitle>

      <h2>Angaben gemäß § 5 DDG</h2>
      <p>
        {OPERATOR.name}
        <br />
        {OPERATOR.street}
        <br />
        {OPERATOR.city}
        <br />
        {OPERATOR.country}
      </p>

      <h2>Kontakt</h2>
      <p>E-Mail: {OPERATOR.email}</p>

      <h2>Verantwortlich für den Inhalt</h2>
      <p>
        {OPERATOR.name}, Anschrift wie oben.
      </p>

      <h2>Kein Angebot der Schule</h2>
      <p>{SCHOOL_DISCLAIMER}</p>

      <h2>Inhalte von Nutzern</h2>
      <p>
        Meldungen, Fotos und Spitznamen stammen von den Nutzerinnen und Nutzern. Unpassende Inhalte werden nach Hinweis an die oben genannte E-Mail-Adresse
        geprüft und entfernt.
      </p>

      <p>
        Informationen zum Umgang mit deinen Daten findest du im <Link href="/datenschutz">Datenschutz</Link>.
      </p>
    </article>
  );
}
