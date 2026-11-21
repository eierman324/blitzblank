/**
 *   POST /api/visits    "Ich war hier" – per QR-Code an der Toilette, optional mit Bewertung
 */
import { z } from 'zod';
import type { ActionResult } from '../../shared/api';
import { LIMITS, POINTS, VISIT_RATINGS } from '../../shared/rules';
import { flag } from '../env';
import { HttpError, json, readJson } from '../lib/http';
import { minutesAgo, startOfBerlinDay } from '../lib/time';
import type { AuthedCtx, Router } from '../router';
import { award } from '../services/points';
import { confirmByDirtyRating } from '../services/verification';
import { getToilet } from '../services/toilets';

const VisitBody = z.object({
  toilet: z.string().min(1),
  key: z.string().max(64).optional(),
  rating: z.enum(VISIT_RATINGS).optional(),
});

async function create(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const body = await readJson(ctx.request, VisitBody);
  const toilet = await getToilet(env.DB, body.toilet);
  if (flag(env.REQUIRE_QR) && body.key !== toilet.qr_key) throw new HttpError(403, 'qr_required');

  const last = await env.DB.prepare('SELECT created_at FROM visits WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(user.id)
    .first<{ created_at: string }>();
  if (last && last.created_at > minutesAgo(LIMITS.visitCooldownMinutes)) {
    const wait = Math.ceil(LIMITS.visitCooldownMinutes - (Date.now() - Date.parse(last.created_at)) / 60_000);
    throw new HttpError(429, 'cooldown', { minutes: wait });
  }
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM visits WHERE user_id = ? AND created_at >= ?')
    .bind(user.id, startOfBerlinDay())
    .first<{ n: number }>();
  if ((today?.n ?? 0) >= LIMITS.visitsPerDay) throw new HttpError(429, 'daily_limit', { limit: LIMITS.visitsPerDay });

  const points = POINTS.visit + (body.rating ? POINTS.visitRating : 0);
  const visit = await env.DB.prepare('INSERT INTO visits (toilet_id, user_id, rating, points) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(toilet.id, user.id, body.rating ?? null, points)
    .first<{ id: number }>();
  await award(env.DB, user.id, points, 'besuch', 'visit', visit!.id);
  // „Dreckig“ vor Ort bestätigt passende, noch unbestätigte Meldungen
  const confirmed = body.rating === 'dreckig' ? await confirmByDirtyRating(env, toilet.id, user.id) : 0;

  return json({
    id: visit!.id,
    status: 'eingetragen',
    points,
    message:
      body.rating === 'dreckig'
        ? confirmed > 0
          ? 'Eingetragen. Damit hast du auch die offene Meldung hier bestätigt. Fehlt noch etwas, melde es gern.'
          : 'Eingetragen. Magst du kurz melden, was nicht stimmt?'
        : 'Eingetragen – danke!',
  } satisfies ActionResult);
}

export function registerVisitRoutes(r: Router): void {
  r.post('/api/visits', 'user', create);
}
