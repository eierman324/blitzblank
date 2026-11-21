import { LIVE_REPORT_SQL } from '../domain/review';
import type { ToiletCondition, ToiletSummary } from '../../shared/api';
import { CRITICAL_KINDS, type ReportKind } from '../../shared/rules';
import { HttpError } from '../lib/http';
import { minutesAgo } from '../lib/time';

export interface ToiletRow {
  id: number;
  slug: string;
  name: string;
  area: string;
  gender: 'jungs' | 'maedchen' | 'alle';
  sort: number;
  is_open: number;
  status_note: string | null;
  status_changed_at: string | null;
  qr_key: string;
  active: number;
}

const TOILET_COLUMNS = 'id, slug, name, area, gender, sort, is_open, status_note, status_changed_at, qr_key, active';

export async function getToilet(db: D1Database, slug: string, includeInactive = false): Promise<ToiletRow> {
  const row = await db
    .prepare(`SELECT ${TOILET_COLUMNS} FROM toilets WHERE slug = ?${includeInactive ? '' : ' AND active = 1'}`)
    .bind(slug)
    .first<ToiletRow>();
  if (!row) throw new HttpError(404, 'toilet_not_found');
  return row;
}

/** Bewertungen der letzten Stunden fließen in den Zustand ein. */
const RATING_WINDOW_MINUTES = 180;

/**
 * Zustand einer Toilette. `openReportKinds` sind bestätigte Meldungen; unbestätigte
 * (`unconfirmedKinds`) machen höchstens „gemeldet“, nie „kritisch“ – eine Spaßmeldung soll
 * keine Toilette rot färben.
 */
export function deriveCondition(t: {
  isOpen: boolean;
  openReportKinds: ReportKind[];
  unconfirmedKinds?: ReportKind[];
  recentRatings: ToiletSummary['recentRatings'];
}): ToiletCondition {
  if (!t.isOpen) return 'geschlossen';
  const critical = t.openReportKinds.some((k) => CRITICAL_KINDS.includes(k));
  if (critical || t.openReportKinds.length >= 3) return 'kritisch';
  const r = t.recentRatings;
  const anyReport = t.openReportKinds.length > 0 || (t.unconfirmedKinds?.length ?? 0) > 0;
  if (anyReport || (r.dreckig > 0 && r.dreckig >= r.sauber + r.ok)) return 'gemeldet';
  return 'gut';
}

export async function listToilets(db: D1Database, opts: { includeInactive?: boolean; slug?: string } = {}): Promise<(ToiletSummary & { row: ToiletRow })[]> {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (!opts.includeInactive) where.push('active = 1');
  if (opts.slug) {
    where.push('slug = ?');
    binds.push(opts.slug);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const since = minutesAgo(RATING_WINDOW_MINUTES);

  const [toilets, reports, cleanings, ratings] = await db.batch([
    db.prepare(`SELECT ${TOILET_COLUMNS} FROM toilets ${whereSql} ORDER BY sort, name`).bind(...binds),
    db.prepare(`SELECT r.toilet_id, r.kind, r.status FROM reports r WHERE r.status IN ('pruefung', 'offen') AND ${LIVE_REPORT_SQL('r')}`),
    db.prepare("SELECT toilet_id, MAX(created_at) AS last FROM cleanings WHERE status = 'bestaetigt' GROUP BY toilet_id"),
    db.prepare('SELECT toilet_id, rating, COUNT(*) AS n FROM visits WHERE rating IS NOT NULL AND created_at > ? GROUP BY toilet_id, rating').bind(since),
  ]);

  const kindsBy = new Map<number, ReportKind[]>();
  const pendingBy = new Map<number, ReportKind[]>();
  for (const r of reports!.results as { toilet_id: number; kind: ReportKind; status: string }[]) {
    const map = r.status === 'pruefung' ? pendingBy : kindsBy;
    const list = map.get(r.toilet_id) ?? [];
    list.push(r.kind);
    map.set(r.toilet_id, list);
  }
  const cleanedBy = new Map<number, string>();
  for (const c of cleanings!.results as { toilet_id: number; last: string }[]) cleanedBy.set(c.toilet_id, c.last);
  const ratingsBy = new Map<number, ToiletSummary['recentRatings']>();
  for (const r of ratings!.results as { toilet_id: number; rating: 'sauber' | 'ok' | 'dreckig'; n: number }[]) {
    const entry = ratingsBy.get(r.toilet_id) ?? { sauber: 0, ok: 0, dreckig: 0 };
    entry[r.rating] = r.n;
    ratingsBy.set(r.toilet_id, entry);
  }

  return (toilets!.results as ToiletRow[]).map((row) => {
    const kinds = kindsBy.get(row.id) ?? [];
    const pending = pendingBy.get(row.id) ?? [];
    const recentRatings = ratingsBy.get(row.id) ?? { sauber: 0, ok: 0, dreckig: 0 };
    const isOpen = row.is_open === 1;
    return {
      row,
      slug: row.slug,
      name: row.name,
      area: row.area,
      gender: row.gender,
      isOpen,
      statusNote: row.status_note,
      statusChangedAt: row.status_changed_at,
      condition: deriveCondition({ isOpen, openReportKinds: kinds, unconfirmedKinds: pending, recentRatings }),
      openReports: kinds.length + pending.length,
      openReportKinds: [...new Set([...kinds, ...pending])],
      unconfirmedReports: pending.length,
      lastCleanedAt: cleanedBy.get(row.id) ?? null,
      recentRatings,
    };
  });
}

export function stripRow<T extends { row: ToiletRow }>(t: T): Omit<T, 'row'> {
  const { row: _row, ...rest } = t;
  return rest;
}
