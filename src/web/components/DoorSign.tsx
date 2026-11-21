import type { ToiletSummary } from '../../shared/api';
import { REPORT_KIND_LABELS } from '../../shared/rules';
import { relativeTime } from '../lib/format';
import { Link } from '../lib/router';
import { GenderIcon } from './icons';
import { LockIndicator } from './LockIndicator';

function subline(t: ToiletSummary): string {
  if (!t.isOpen) return t.statusNote ? `Geschlossen: ${t.statusNote}` : `Geschlossen ${relativeTime(t.statusChangedAt)}`;
  if (t.openReportKinds.length) {
    const kinds = t.openReportKinds.map((k) => REPORT_KIND_LABELS[k]).join(', ');
    return t.unconfirmedReports === t.openReports ? `${kinds} (unbestätigt)` : kinds;
  }
  if (t.condition === 'gemeldet' && t.recentRatings.dreckig > 0) return 'Gerade als dreckig bewertet';
  if (t.lastCleanedAt) return `Zuletzt geputzt ${relativeTime(t.lastCleanedAt)}`;
  return 'Nichts gemeldet';
}

/** Eine Toilette als Türschild: Piktogramm, Name, Schlossanzeiger. */
export function DoorSign({ toilet }: { toilet: ToiletSummary }) {
  const label = toilet.name;
  return (
    <Link href={`/t/${toilet.slug}`} class={`door door--${toilet.condition}`}>
      <span class="door__pict">
        <GenderIcon gender={toilet.gender} size={30} />
      </span>
      <span class="door__text">
        <span class="door__name">{label}</span>
        <span class="door__sub">{subline(toilet)}</span>
      </span>
      <LockIndicator condition={toilet.condition} />
    </Link>
  );
}
