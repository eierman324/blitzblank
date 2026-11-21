/**
 * Zustandswechsel für Meldungen und Reinigungen inkl. Punktebuchung.
 * Wird von der KI-Prüfung, von Bestätigungen durch Mitschüler und vom Admin-Bereich genutzt.
 */
import { CLEANABLE_KINDS, LIMITS, reportPoints, type ReportKind } from '../../shared/rules';
import { DIRTY_RATING_CONFIRMS, LIVE_REPORT_SQL, voteOutcome } from '../domain/review';
import type { Env } from '../env';
import { nowIso, startOfBerlinDay } from '../lib/time';
import { awardStmt, revokeRef } from './points';
import { approvePhoto, deletePhoto } from './photos';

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

/** Stimmen auszählen und die Meldung ggf. bestätigen oder ablehnen. */
export async function settleVotes(env: Env, reportId: number): Promise<'bestaetigt' | 'abgelehnt' | null> {
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(vote = 1), 0) AS yes, COALESCE(SUM(vote = -1), 0) AS no FROM report_confirmations WHERE report_id = ?',
  )
    .bind(reportId)
    .first<{ yes: number; no: number }>();
  const outcome = voteOutcome(row?.yes ?? 0, row?.no ?? 0);
  if (outcome === 'bestaetigt') await acceptReport(env, reportId);
  else if (outcome === 'abgelehnt') await rejectReport(env, reportId);
  return outcome;
}

/** Besuch mit Bewertung „dreckig“: passende unbestätigte Meldungen dieser Toilette gelten als bestätigt (eine Stimme). */
export async function confirmByDirtyRating(env: Env, toiletId: number, userId: number): Promise<number> {
  const pending = await env.DB.prepare(
    `SELECT r.id FROM reports r WHERE r.toilet_id = ? AND r.status = 'pruefung' AND (r.user_id IS NULL OR r.user_id != ?) AND ${LIVE_REPORT_SQL('r')}
       AND r.kind IN (${DIRTY_RATING_CONFIRMS.map(() => '?').join(', ')})`,
  )
    .bind(toiletId, userId, ...DIRTY_RATING_CONFIRMS)
    .all<{ id: number }>();
  let confirmed = 0;
  for (const r of pending.results) {
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO report_confirmations (report_id, user_id, vote) VALUES (?, ?, 1)').bind(r.id, userId).run();
    if ((ins.meta.changes ?? 0) > 0) {
      confirmed++;
      await settleVotes(env, r.id);
    }
  }
  return confirmed;
}

/**
 * Admin setzt den Status einer Meldung direkt. Punkte werden passend gebucht oder zurückgenommen:
 * - bestätigt („offen“): Foto freigeben, Punkte vergeben (aus „erledigt“ zurück ohne neue Punkte)
 * - abgelehnt: Punkte zurücknehmen
 * - unbestätigt („pruefung“): Punkte zurücknehmen, Abstimmung läuft weiter
 * - erledigt: aus jedem Status, Punkte bleiben
 */
export async function setReportStatus(env: Env, reportId: number, target: 'pruefung' | 'offen' | 'erledigt' | 'abgelehnt'): Promise<boolean> {
  const r = await env.DB.prepare('SELECT status, photo_id FROM reports WHERE id = ?').bind(reportId).first<{ status: string; photo_id: string | null }>();
  if (!r) return false;
  if (r.status === target) return true;
  const now = nowIso();
  if (target === 'offen') {
    if (r.photo_id) await approvePhoto(env, r.photo_id);
    if (r.status === 'erledigt') {
      await env.DB.prepare("UPDATE reports SET status = 'offen', resolved_at = NULL WHERE id = ?").bind(reportId).run();
    } else {
      if (r.status !== 'pruefung') await env.DB.prepare("UPDATE reports SET status = 'pruefung', resolved_at = NULL WHERE id = ?").bind(reportId).run();
      await acceptReport(env, reportId);
    }
  } else if (target === 'abgelehnt') {
    await rejectReport(env, reportId);
  } else if (target === 'pruefung') {
    await revokeRef(env.DB, 'report', reportId);
    await env.DB.prepare("UPDATE reports SET status = 'pruefung', points = 0, resolved_at = NULL WHERE id = ?").bind(reportId).run();
  } else {
    await env.DB.prepare("UPDATE reports SET status = 'erledigt', resolved_at = ? WHERE id = ?").bind(now, reportId).run();
  }
  return true;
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
