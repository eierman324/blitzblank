/** Druckbogen: ein QR-Aushang pro Toilette (A4, zwei pro Seite). */
import { useEffect, useState } from 'preact/hooks';
import type { AdminToilet } from '../../shared/api';
import { GenderIcon } from '../components/icons';
import { Button, Loading, Notice } from '../components/ui';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';

export function QrSheetPage() {
  const { me } = useSession();
  const [toilets, setToilets] = useState<AdminToilet[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me?.role === 'admin') api.admin.toilets().then((r) => setToilets(r.toilets.filter((t) => t.active)), (e) => setError(errorText(e)));
  }, [me?.role]);

  if (me === undefined) return <Loading />;
  if (me?.role !== 'admin') return <Notice tone="error">Nur für Admins.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!toilets) return <Loading />;

  return (
    <div class="qr-sheet">
      <div class="qr-sheet__controls no-print">
        <Link href="/admin?tab=toiletten">Zurück</Link>
        <Button onClick={() => window.print()}>Drucken</Button>
        <p class="muted">Ein Aushang pro Toilette, zwei pro A4-Seite. Am besten innen an die Tür oder neben das Waschbecken hängen.</p>
      </div>
      {toilets.map((t) => (
        <section key={t.slug} class="qr-card">
          <div class="qr-card__head">
            <GenderIcon gender={t.gender} size={48} />
            <div>
              <h2>{t.name}</h2>
              <p>{t.area}</p>
            </div>
          </div>
          <img class="qr-card__code" src={api.admin.qrSvgUrl(t.slug)} alt={`QR-Code für ${t.name}`} />
          <p class="qr-card__claim">Warst du hier? Scannen, bewerten, Punkte sammeln.</p>
          <p class="qr-card__small">Etwas kaputt oder dreckig? Über den Code kannst du es direkt melden. Blitzblank, die Toiletten-App unserer Schule.</p>
        </section>
      ))}
    </div>
  );
}
