/**
 *   POST /api/reports                 Problem melden (nur per QR-Code in der Toilette; Foto je nach Art Pflicht, KI prüft)
 *   POST /api/reports/:id/confirm     fremde Meldung bestätigen
 *   POST /api/reports/:id/withdraw    eigene Meldung als erledigt markieren
 */
import { z } from 'zod';
import type { ActionResult } from '../../shared/api';
import { LIMITS, PHOTO_REQUIRED_KINDS, POINTS, REPORT_KINDS, reportPoints } from '../../shared/rules';
import { aiEnabled, flag } from '../env';
import { decideReport } from '../domain/decisions';
import { HttpError, json, readJson } from '../lib/http';
import { minutesAgo } from '../lib/time';
import type { AuthedCtx, Router } from '../router';
import { judgeReport } from '../services/ai';
import { claimPhoto } from '../services/photos';
import { award, countToday } from '../services/points';
import { getToilet } from '../services/toilets';
import { acceptReport, rejectReport, resolveReport } from '../services/verification';

const ReportBody = z.object({
  toilet: z.string().min(1),
  kind: z.enum(REPORT_KINDS),
  /** Schlüssel aus dem QR-Code innen an der Tür: Probleme meldet nur, wer wirklich drin ist */
  key: z.string().max(64).optional(),
  note: z.string().trim().max(LIMITS.noteMaxLength).optional(),
  photoId: z.string().uuid().optional(),
});

async function create(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const body = await readJson(ctx.request, ReportBody);
  const toilet = await getToilet(env.DB, body.toilet);
  if (flag(env.REQUIRE_QR) && body.key !== toilet.qr_key) throw new HttpError(403, 'qr_required');

  const needsPhoto = PHOTO_REQUIRED_KINDS.includes(body.kind);
  if (needsPhoto && !body.photoId) throw new HttpError(400, 'photo_required');

  const dup = await env.DB.prepare(
    "SELECT id FROM reports WHERE toilet_id = ? AND kind = ? AND status IN ('pruefung', 'offen') AND created_at > ? ORDER BY created_at DESC LIMIT 1",
  )
    .bind(toilet.id, body.kind, minutesAgo(LIMITS.duplicateWindowMinutes))
    .first<{ id: number }>();
  if (dup) throw new HttpError(409, 'duplicate_report', { reportId: dup.id });

  const photo = body.photoId ? await claimPhoto(env, user.id, body.photoId, 60) : null;

  const created = await env.DB.prepare('INSERT INTO reports (toilet_id, user_id, kind, note, photo_id) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(toilet.id, user.id, body.kind, body.note || null, photo?.id ?? null)
    .first<{ id: number }>();
  const id = created!.id;

  // Ohne Foto: sofort gültig (geringe Punkte, Tageslimit)
  if (!photo) {
    const points = await acceptReport(env, id);
    return json({ id, status: 'offen', points, message: 'Danke für deine Meldung!' } satisfies ActionResult);
  }

  if (!aiEnabled(env)) {
    return json({
      id,
      status: 'pruefung',
      points: 0,
      message: `Danke! Deine Meldung wird geprüft. Sobald sie bestätigt ist (von einem Admin oder zwei Mitschülern), bekommst du ${reportPoints(body.kind)} Punkte.`,
    } satisfies ActionResult);
  }

  const verdict = await judgeReport(env, ctx.url.origin, photo, body.kind, body.note || null);
  if (!verdict) {
    return json({ id, status: 'pruefung', points: 0, message: 'Danke! Die automatische Prüfung hat gerade nicht geklappt, ein Admin schaut sich deine Meldung an.' } satisfies ActionResult);
  }

  const outcome = decideReport(verdict);
  const stored = { ...verdict, decision: outcome.decision };
  if (outcome.decision === 'akzeptiert') {
    const points = await acceptReport(env, id, stored);
    return json({
      id,
      status: 'offen',
      points,
      message: points > 0 ? 'Geprüft und bestätigt – danke!' : 'Geprüft und bestätigt! Dein Tageslimit für Meldepunkte ist allerdings erreicht.',
    } satisfies ActionResult);
  }
  if (outcome.decision === 'abgelehnt') {
    await rejectReport(env, id, { aiVerdict: stored, deletePhoto: outcome.deletePhoto });
    return json({ id, status: 'abgelehnt', points: 0, message: `Nicht angenommen: ${verdict.reason}` } satisfies ActionResult);
  }
  await env.DB.prepare('UPDATE reports SET ai_verdict = ? WHERE id = ?').bind(JSON.stringify(stored), id).run();
  return json({ id, status: 'pruefung', points: 0, message: `Danke! Die KI ist sich nicht sicher (${verdict.reason}). Ein Admin oder zwei Mitschüler können deine Meldung bestätigen.` } satisfies ActionResult);
}

async function confirm(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const id = Number(ctx.params.id);
  const report = await env.DB.prepare('SELECT id, user_id, status FROM reports WHERE id = ?')
    .bind(id)
    .first<{ id: number; user_id: number | null; status: string }>();
  if (!report) throw new HttpError(404, 'not_found');
  if (report.user_id === user.id) throw new HttpError(409, 'own_report');
  if (report.status !== 'pruefung' && report.status !== 'offen') throw new HttpError(409, 'report_closed');

  const inserted = await env.DB.prepare('INSERT OR IGNORE INTO report_confirmations (report_id, user_id) VALUES (?, ?)').bind(id, user.id).run();
  if ((inserted.meta.changes ?? 0) === 0) throw new HttpError(409, 'already_confirmed');

  const today = await countToday(env.DB, "SELECT COUNT(*) AS n FROM points WHERE user_id = ? AND reason = 'bestaetigung' AND created_at >= ?", user.id);
  const points = today < LIMITS.confirmationsPerDay ? POINTS.confirm : 0;
  if (points) await award(env.DB, user.id, points, 'bestaetigung', 'report', id);

  if (report.status === 'pruefung') {
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM report_confirmations WHERE report_id = ?').bind(id).first<{ n: number }>();
    if ((n?.n ?? 0) >= LIMITS.confirmationsToVerify) await acceptReport(env, id);
  }
  return json({ status: 'bestaetigt', points, message: 'Danke fürs Bestätigen!' } satisfies ActionResult);
}

async function withdraw(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const id = Number(ctx.params.id);
  const report = await env.DB.prepare('SELECT user_id, status FROM reports WHERE id = ?').bind(id).first<{ user_id: number | null; status: string }>();
  if (!report) throw new HttpError(404, 'not_found');
  if (report.user_id !== user.id && user.role !== 'admin') throw new HttpError(403, 'forbidden');
  if (report.status !== 'pruefung' && report.status !== 'offen') throw new HttpError(409, 'report_closed');
  await resolveReport(env, id);
  return json({ status: 'erledigt', points: 0, message: 'Meldung als erledigt markiert.' } satisfies ActionResult);
}

export function registerReportRoutes(r: Router): void {
  r.post('/api/reports', 'user', create);
  r.post('/api/reports/:id/confirm', 'user', confirm);
  r.post('/api/reports/:id/withdraw', 'user', withdraw);
}
