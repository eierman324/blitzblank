/**
 * Zustandswechsel für Meldungen und Reinigungen inkl. Punktebuchung.
 * Wird von der KI-Prüfung, von Bestätigungen durch Mitschüler und vom Admin-Bereich genutzt.
 */
import { CLEANABLE_KINDS, LIMITS, reportPoints, type ReportKind } from '../../shared/rules';
import type { Env } from '../env';
import { nowIso, startOfBerlinDay } from '../lib/time';
import { awardStmt, revokeRef } from './points';
import { deletePhoto } from './photos';

interface ReportRow {
  id: number;
  user_id: number | null;
  kind: ReportKind;
  status: string;
  photo_id: string | null;
  created_at: string;
}

async function reportsWithPointsToday(db: D1Database, userId: number): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM points WHERE user_id = ? AND reason = 'meldung' AND delta > 0 AND created_at >= ?")
    .bind(userId, startOfBerlinDay())
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Meldung gilt als geprüft: Status "offen", Melder bekommt Punkte (mit Tageslimit). Gibt vergebene Punkte zurück. */
export async function acceptReport(env: Env, reportId: number, aiVerdict?: unknown): Promise<number> {
  const report = await env.DB.prepare('SELECT id, user_id, kind, status, photo_id, created_at FROM reports WHERE id = ?')
    .bind(reportId)
    .first<ReportRow>();
  if (!report || report.status !== 'pruefung') return 0;

  let points = 0;
  if (report.user_id !== null && (await reportsWithPointsToday(env.DB, report.user_id)) < LIMITS.reportsPerDay) {
    points = reportPoints(report.kind);
  }
  const stmts = [
    env.DB.prepare("UPDATE reports SET status = 'offen', points = ?, ai_verdict = COALESCE(?, ai_verdict) WHERE id = ? AND status = 'pruefung'").bind(
      points,
      aiVerdict === undefined ? null : JSON.stringify(aiVerdict),
      reportId,
    ),
  ];
  if (points > 0 && report.user_id !== null) stmts.push(awardStmt(env.DB, report.user_id, points, 'meldung', 'report', reportId));
  await env.DB.batch(stmts);
  return points;
}

export async function rejectReport(env: Env, reportId: number, opts: { aiVerdict?: unknown; deletePhoto?: boolean } = {}): Promise<void> {
  const report = await env.DB.prepare('SELECT photo_id FROM reports WHERE id = ?').bind(reportId).first<{ photo_id: string | null }>();
  if (!report) return;
  await env.DB.prepare("UPDATE reports SET status = 'abgelehnt', points = 0, ai_verdict = COALESCE(?, ai_verdict) WHERE id = ?")
    .bind(opts.aiVerdict === undefined ? null : JSON.stringify(opts.aiVerdict), reportId)
    .run();
  await revokeRef(env.DB, 'report', reportId);
  if (opts.deletePhoto && report.photo_id) await deletePhoto(env, report.photo_id);
}

export async function resolveReport(env: Env, reportId: number, cleaningId: number | null = null): Promise<void> {
  await env.DB.prepare("UPDATE reports SET status = 'erledigt', resolved_at = ?, resolved_by_cleaning_id = ? WHERE id = ? AND status IN ('pruefung', 'offen')")
    .bind(nowIso(), cleaningId, reportId)
    .run();
}

interface CleaningRow {
  id: number;
  toilet_id: number;
  user_id: number | null;
  status: string;
  before_photo_id: string;
  after_photo_id: string;
}

/** Reinigung bestätigen: Punkte buchen, verknüpfte Meldungen erledigen. */
export async function acceptCleaning(env: Env, cleaningId: number, points: number, opts: { aiVerdict?: unknown; reviewerId?: number } = {}): Promise<number> {
  const c = await env.DB.prepare('SELECT id, toilet_id, user_id, status, before_photo_id, after_photo_id FROM cleanings WHERE id = ?')
    .bind(cleaningId)
    .first<CleaningRow>();
  if (!c || c.status !== 'pruefung') return 0;
  const now = nowIso();
  const stmts = [
    env.DB.prepare(
      "UPDATE cleanings SET status = 'bestaetigt', points = ?, ai_verdict = COALESCE(?, ai_verdict), reviewed_by = ?, reviewed_at = ? WHERE id = ? AND status = 'pruefung'",
    ).bind(points, opts.aiVerdict === undefined ? null : JSON.stringify(opts.aiVerdict), opts.reviewerId ?? null, now, cleaningId),
    env.DB.prepare(
      `UPDATE reports SET status = 'erledigt', resolved_at = ?, resolved_by_cleaning_id = ?
       WHERE id IN (SELECT report_id FROM cleaning_reports WHERE cleaning_id = ?) AND status IN ('pruefung', 'offen')
         AND kind IN (${CLEANABLE_KINDS.map(() => '?').join(', ')})`,
    ).bind(now, cleaningId, cleaningId, ...CLEANABLE_KINDS),
  ];
  if (points > 0 && c.user_id !== null) stmts.push(awardStmt(env.DB, c.user_id, points, 'reinigung', 'cleaning', cleaningId));
  await env.DB.batch(stmts);
  return points;
}

export async function rejectCleaning(env: Env, cleaningId: number, opts: { aiVerdict?: unknown; reviewerId?: number; deletePhotos?: boolean } = {}): Promise<void> {
  const c = await env.DB.prepare('SELECT before_photo_id, after_photo_id FROM cleanings WHERE id = ?')
    .bind(cleaningId)
    .first<{ before_photo_id: string; after_photo_id: string }>();
  if (!c) return;
  await env.DB.prepare(
    "UPDATE cleanings SET status = 'abgelehnt', points = 0, ai_verdict = COALESCE(?, ai_verdict), reviewed_by = ?, reviewed_at = ? WHERE id = ?",
  )
    .bind(opts.aiVerdict === undefined ? null : JSON.stringify(opts.aiVerdict), opts.reviewerId ?? null, nowIso(), cleaningId)
    .run();
  await revokeRef(env.DB, 'cleaning', cleaningId);
  if (opts.deletePhotos) {
    await deletePhoto(env, c.before_photo_id);
    await deletePhoto(env, c.after_photo_id);
  }
}
