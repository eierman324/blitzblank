import { ButtonLink, PageTitle } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <PageTitle sub="Diese Seite gibt es nicht. Vielleicht ist der Link alt oder falsch abgetippt.">Falsche Tür</PageTitle>
      <ButtonLink href="/">Zur Übersicht</ButtonLink>
    </>
  );
}
