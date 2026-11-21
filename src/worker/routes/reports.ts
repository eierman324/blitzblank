/**
 *   POST /api/reports                 Problem melden (nur per QR-Code in der Toilette; Foto je nach Art Pflicht, KI prüft)
 *   POST /api/reports/:id/vote        vor Ort (QR-Code) abstimmen: stimmt | stimmt nicht
 *   POST /api/reports/:id/withdraw    eigene Meldung als erledigt markieren
 */
import { z } from 'zod';
import type { ActionResult } from '../../shared/api';
import { LIMITS, PHOTO_REQUIRED_KINDS, POINTS, REPORT_KINDS, reportPoints } from '../../shared/rules';
import { aiEnabled, flag } from '../env';
import { LIVE_REPORT_SQL, voteValue } from '../domain/review';
import { decideReport } from '../domain/decisions';
import { HttpError, json, readJson } from '../lib/http';
import { minutesAgo } from '../lib/time';
import type { AuthedCtx, Router } from '../router';
import { judgeReport } from '../services/ai';
import { approvePhoto, claimPhoto } from '../services/photos';
import { award, countToday } from '../services/points';
import { getToilet } from '../services/toilets';
import { acceptReport, rejectReport, resolveReport, settleVotes } from '../services/verification';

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

  // Doppelt ist nur, was die Person auch sehen kann: sichtbare Meldungen oder eigene
  const dup = await env.DB.prepare(
    `SELECT r.id FROM reports r WHERE r.toilet_id = ? AND r.kind = ? AND r.status IN ('pruefung', 'offen') AND r.created_at > ?
       AND (${LIVE_REPORT_SQL('r')} OR r.user_id = ?) ORDER BY r.created_at DESC LIMIT 1`,
  )
    .bind(toilet.id, body.kind, minutesAgo(LIMITS.duplicateWindowMinutes), user.id)
    .first<{ id: number }>();
  if (dup) throw new HttpError(409, 'duplicate_report', { reportId: dup.id });

  const photo = body.photoId ? await claimPhoto(env, user.id, body.photoId, 60) : null;

  const created = await env.DB.prepare('INSERT INTO reports (toilet_id, user_id, kind, note, photo_id) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(toilet.id, user.id, body.kind, body.note || null, photo?.id ?? null)
    .first<{ id: number }>();
  const id = created!.id;
  const pts = reportPoints(body.kind);
  const waiting = `Danke! Deine Meldung ist für alle sichtbar, aber noch unbestätigt. Sobald ${LIMITS.confirmationsToVerify} andere vor Ort sie bestätigen, bekommst du ${pts} Punkte.`;

  // Ohne Foto oder ohne KI: Mitschüler vor Ort bestätigen. Ein Foto sieht vorher nur ein Admin.
  if (!photo) return json({ id, status: 'pruefung', points: 0, message: waiting } satisfies ActionResult);
  const afterAdmin = `Danke! Ein Admin schaut sich zuerst dein Foto an. Danach erscheint deine Meldung für alle, und sobald ${LIMITS.confirmationsToVerify} andere vor Ort sie bestätigen, bekommst du ${pts} Punkte.`;
  if (!aiEnabled(env)) return json({ id, status: 'pruefung', points: 0, message: afterAdmin } satisfies ActionResult);

  const verdict = await judgeReport(env, ctx.url.origin, photo, body.kind, body.note || null);
  if (!verdict) {
    return json({ id, status: 'pruefung', points: 0, message: `${afterAdmin} (Die automatische Fotoprüfung hat gerade nicht geklappt.)` } satisfies ActionResult);
  }

  const outcome = decideReport(verdict);
  const stored = { ...verdict, decision: outcome.decision };
  if (outcome.decision === 'akzeptiert') {
    // Ein geprüftes Foto, das das Problem zeigt, ist Beleg genug
    await approvePhoto(env, photo.id);
    const points = await acceptReport(env, id, stored);
    return json({
      id,
      status: 'offen',
      points,
      message: points > 0 ? 'Foto geprüft, Meldung bestätigt – danke!' : 'Foto geprüft, Meldung bestätigt! Dein Tageslimit für Meldepunkte ist allerdings erreicht.',
    } satisfies ActionResult);
  }
  if (outcome.decision === 'abgelehnt') {
    await rejectReport(env, id, { aiVerdict: stored, deletePhoto: outcome.deletePhoto });
    return json({ id, status: 'abgelehnt', points: 0, message: `Nicht angenommen: ${verdict.reason}` } satisfies ActionResult);
  }
  await env.DB.prepare('UPDATE reports SET ai_verdict = ? WHERE id = ?').bind(JSON.stringify(stored), id).run();
  return json({ id, status: 'pruefung', points: 0, message: `${afterAdmin} (Die KI war sich nicht sicher: ${verdict.reason})` } satisfies ActionResult);
}

const VoteBody = z.object({
  vote: z.enum(['stimmt', 'stimmt_nicht']),
  /** Schlüssel aus dem QR-Code: abstimmen kann nur, wer vor Ort ist */
  key: z.string().max(64).optional(),
});

async function vote(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const body = await readJson(ctx.request, VoteBody);
  const id = Number(ctx.params.id);
  const report = await env.DB.prepare(
    `SELECT r.id, r.user_id, r.status, t.qr_key, ${LIVE_REPORT_SQL('r')} AS live FROM reports r JOIN toilets t ON t.id = r.toilet_id WHERE r.id = ?`,
  )
    .bind(id)
    .first<{ id: number; user_id: number | null; status: string; qr_key: string; live: number }>();
  // Meldungen mit noch nicht freigegebenem Foto sind für andere unsichtbar
  if (!report || report.live !== 1) throw new HttpError(404, 'not_found');
  if (flag(env.REQUIRE_QR) && body.key !== report.qr_key) throw new HttpError(403, 'qr_required');
  if (report.user_id === user.id) throw new HttpError(409, 'own_report');
  if (report.status !== 'pruefung') throw new HttpError(409, 'report_closed');

  const inserted = await env.DB.prepare('INSERT OR IGNORE INTO report_confirmations (report_id, user_id, vote) VALUES (?, ?, ?)')
    .bind(id, user.id, voteValue(body.vote))
    .run();
  if ((inserted.meta.changes ?? 0) === 0) throw new HttpError(409, 'already_confirmed');

  const today = await countToday(env.DB, "SELECT COUNT(*) AS n FROM points WHERE user_id = ? AND reason = 'bestaetigung' AND created_at >= ?", user.id);
  const points = today < LIMITS.confirmationsPerDay ? POINTS.confirm : 0;
  if (points) await award(env.DB, user.id, points, 'bestaetigung', 'report', id);

  const outcome = await settleVotes(env, id);
  const message =
    outcome === 'bestaetigt'
      ? 'Danke! Damit ist die Meldung bestätigt.'
      : outcome === 'abgelehnt'
        ? 'Danke! Damit ist die Meldung abgelehnt.'
        : body.vote === 'stimmt'
          ? 'Danke fürs Bestätigen!'
          : 'Danke! Wir haben vermerkt, dass es nicht stimmt.';
  return json({ status: 'bestaetigt', points, message } satisfies ActionResult);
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
  r.post('/api/reports/:id/vote', 'user', vote);
  r.post('/api/reports/:id/withdraw', 'user', withdraw);
}
