/**
 *   POST /api/cleanings    Reinigung mit Vorher-/Nachher-Foto einreichen (KI prüft, sonst Admin)
 *
 * Nur aktiv mit CLEANING_ENABLED="true" – vorerst ausgeschaltet.
 */
import { z } from 'zod';
import type { ActionResult } from '../../shared/api';
import { CLEANABLE_KINDS, LIMITS } from '../../shared/rules';
import { aiEnabled, flag } from '../env';
import { decideCleaning } from '../domain/decisions';
import { HttpError, json, readJson } from '../lib/http';
import { minutesAgo, startOfBerlinDay } from '../lib/time';
import type { AuthedCtx, Router } from '../router';
import { judgeCleaning } from '../services/ai';
import { claimPhoto } from '../services/photos';
import { getToilet } from '../services/toilets';
import { acceptCleaning, rejectCleaning } from '../services/verification';

const CleaningBody = z.object({
  toilet: z.string().min(1),
  beforePhotoId: z.string().uuid(),
  afterPhotoId: z.string().uuid(),
  note: z.string().trim().max(LIMITS.noteMaxLength).optional(),
  reportIds: z.array(z.number().int().positive()).max(20).default([]),
});

async function create(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  if (!flag(env.CLEANING_ENABLED)) throw new HttpError(403, 'feature_disabled');
  const body = await readJson(ctx.request, CleaningBody);
  if (body.beforePhotoId === body.afterPhotoId) throw new HttpError(400, 'photo_invalid');
  const toilet = await getToilet(env.DB, body.toilet);

  const [before, after] = await Promise.all([claimPhoto(env, user.id, body.beforePhotoId), claimPhoto(env, user.id, body.afterPhotoId)]);
  const minutes = (Date.parse(after.created_at) - Date.parse(before.created_at)) / 60_000;
  if (minutes < LIMITS.cleaningMinMinutes || minutes > LIMITS.cleaningMaxMinutes) {
    throw new HttpError(400, 'cleaning_timing', { minMinutes: LIMITS.cleaningMinMinutes, maxMinutes: LIMITS.cleaningMaxMinutes });
  }

  const recent = await env.DB.prepare(
    "SELECT 1 FROM cleanings WHERE user_id = ? AND toilet_id = ? AND status != 'abgelehnt' AND created_at > ? LIMIT 1",
  )
    .bind(user.id, toilet.id, minutesAgo(LIMITS.cleaningCooldownMinutes))
    .first();
  if (recent) throw new HttpError(429, 'cooldown', { minutes: LIMITS.cleaningCooldownMinutes });
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM cleanings WHERE user_id = ? AND status != 'abgelehnt' AND created_at >= ?")
    .bind(user.id, startOfBerlinDay())
    .first<{ n: number }>();
  if ((today?.n ?? 0) >= LIMITS.cleaningsPerDay) throw new HttpError(429, 'daily_limit', { limit: LIMITS.cleaningsPerDay });

  // Nur offene, reinigbare Meldungen dieser Toilette verknüpfen
  let reportIds: number[] = [];
  if (body.reportIds.length) {
    const rows = await env.DB.prepare(
      `SELECT id FROM reports WHERE toilet_id = ? AND status IN ('pruefung', 'offen')
         AND kind IN (${CLEANABLE_KINDS.map(() => '?').join(', ')}) AND id IN (${body.reportIds.map(() => '?').join(', ')})`,
    )
      .bind(toilet.id, ...CLEANABLE_KINDS, ...body.reportIds)
      .all<{ id: number }>();
    reportIds = rows.results.map((r) => r.id);
  }

  const created = await env.DB.prepare('INSERT INTO cleanings (toilet_id, user_id, before_photo_id, after_photo_id, note) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(toilet.id, user.id, before.id, after.id, body.note || null)
    .first<{ id: number }>();
  const id = created!.id;
  if (reportIds.length) {
    await env.DB.batch(reportIds.map((rid) => env.DB.prepare('INSERT INTO cleaning_reports (cleaning_id, report_id) VALUES (?, ?)').bind(id, rid)));
  }

  if (!aiEnabled(env)) {
    return json({ id, status: 'pruefung', points: 0, message: 'Danke fürs Putzen! Ein Admin prüft deine Fotos, danach bekommst du deine Punkte.' } satisfies ActionResult);
  }
  const verdict = await judgeCleaning(env, ctx.url.origin, before, after, minutes);
  if (!verdict) {
    return json({ id, status: 'pruefung', points: 0, message: 'Danke fürs Putzen! Die automatische Prüfung hat gerade nicht geklappt, ein Admin schaut sich deine Fotos an.' } satisfies ActionResult);
  }

  const outcome = decideCleaning(verdict);
  const stored = { ...verdict, decision: outcome.decision, suggested_points: outcome.points };
  if (outcome.decision === 'akzeptiert') {
    const points = await acceptCleaning(env, id, outcome.points, { aiVerdict: stored });
    return json({ id, status: 'bestaetigt', points, message: `Blitzblank! ${verdict.reason}` } satisfies ActionResult);
  }
  if (outcome.decision === 'abgelehnt') {
    await rejectCleaning(env, id, { aiVerdict: stored, deletePhotos: outcome.deletePhotos });
    return json({ id, status: 'abgelehnt', points: 0, message: `Nicht angenommen: ${verdict.reason}` } satisfies ActionResult);
  }
  await env.DB.prepare('UPDATE cleanings SET ai_verdict = ? WHERE id = ?').bind(JSON.stringify(stored), id).run();
  return json({ id, status: 'pruefung', points: 0, message: `Danke fürs Putzen! Die KI ist sich nicht ganz sicher (${verdict.reason}), deshalb schaut noch ein Admin drauf.` } satisfies ActionResult);
}

export function registerCleaningRoutes(r: Router): void {
  r.post('/api/cleanings', 'user', create);
}
