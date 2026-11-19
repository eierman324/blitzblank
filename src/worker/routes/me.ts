/**
 *   GET    /api/me             eigenes Profil mit Punkten und Rang
 *   PATCH  /api/me             Spitzname, Teilnahme an der Rangliste
 *   GET    /api/me/points      Punkteverlauf
 *   POST   /api/me/logout-all  alle Geräte abmelden
 *   DELETE /api/me             Konto löschen
 *   GET    /api/leaderboard    Rangliste (freiwillig, nur mit Spitzname)
 *   GET    /api/config         öffentliche Einstellungen
 */
import { z } from 'zod';
import type { Leaderboard, LeaderboardEntry, LeaderboardPeriod, Me, PointsEntry, PublicConfig } from '../../shared/api';
import { validateNickname } from '../../shared/rules';
import { aiEnabled, flag, whatsappEnabled } from '../env';
import { SESSION_COOKIE } from '../auth/session';
import { cookie, HttpError, json, readJson } from '../lib/http';
import { daysAgo } from '../lib/time';
import type { AuthedCtx, Ctx, Router } from '../router';
import { deletePhoto } from '../services/photos';

function periodStart(period: LeaderboardPeriod): string {
  if (period === 'woche') return daysAgo(7);
  if (period === 'monat') return daysAgo(30);
  return '1970-01-01T00:00:00.000Z';
}

/** Rang unter allen Teilnehmern der Rangliste (Gleichstand = gleicher Rang). */
async function rankOf(db: D1Database, userId: number, since: string): Promise<number | null> {
  const row = await db
    .prepare(
      `WITH totals AS (
         SELECT u.id, COALESCE(SUM(p.delta), 0) AS pts
         FROM users u LEFT JOIN points p ON p.user_id = u.id AND p.created_at >= ?1
         WHERE u.leaderboard_opt_in = 1 AND u.nickname IS NOT NULL AND u.banned = 0
         GROUP BY u.id
       )
       SELECT (SELECT COUNT(*) FROM totals t2 WHERE t2.pts > t.pts) + 1 AS rank
       FROM totals t WHERE t.id = ?2`,
    )
    .bind(since, userId)
    .first<{ rank: number }>();
  return row?.rank ?? null;
}

async function getMe(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const [profile, totals, counts] = await env.DB.batch([
    env.DB.prepare('SELECT nickname, leaderboard_opt_in, role, phone_hash IS NOT NULL AS has_phone FROM users WHERE id = ?').bind(user.id),
    env.DB.prepare('SELECT COALESCE(SUM(delta), 0) AS total, COALESCE(SUM(CASE WHEN created_at >= ? THEN delta END), 0) AS week FROM points WHERE user_id = ?').bind(
      daysAgo(7),
      user.id,
    ),
    env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM reports WHERE user_id = ?1 AND status != 'abgelehnt') AS reports,
         (SELECT COUNT(*) FROM cleanings WHERE user_id = ?1 AND status = 'bestaetigt') AS cleanings,
         (SELECT COUNT(*) FROM visits WHERE user_id = ?1) AS visits,
         (SELECT COUNT(*) FROM report_confirmations WHERE user_id = ?1) AS confirmations`,
    ).bind(user.id),
  ]);
  const p = profile!.results[0] as { nickname: string | null; leaderboard_opt_in: number; role: 'user' | 'admin'; has_phone: number };
  const t = totals!.results[0] as { total: number; week: number };
  const c = counts!.results[0] as Me['counts'];
  const optedIn = p.leaderboard_opt_in === 1 && p.nickname !== null;
  const me: Me = {
    id: user.id,
    nickname: p.nickname,
    leaderboardOptIn: p.leaderboard_opt_in === 1,
    role: p.role,
    hasPhone: p.has_phone === 1,
    points: { total: t.total, week: t.week },
    rank: optedIn ? await rankOf(env.DB, user.id, periodStart('gesamt')) : null,
    counts: c,
  };
  return json(me);
}

const MeBody = z.object({
  nickname: z.string().max(40).nullable().optional(),
  leaderboardOptIn: z.boolean().optional(),
});

async function patchMe(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const body = await readJson(ctx.request, MeBody);
  if (body.nickname !== undefined) {
    if (body.nickname === null || body.nickname.trim() === '') {
      await env.DB.prepare('UPDATE users SET nickname = NULL, leaderboard_opt_in = 0 WHERE id = ?').bind(user.id).run();
    } else {
      const v = validateNickname(body.nickname);
      if (!v.ok) throw new HttpError(400, v.reason === 'blocked' ? 'nickname_blocked' : 'nickname_invalid');
      const taken = await env.DB.prepare('SELECT 1 FROM users WHERE nickname = ? AND id != ?').bind(v.value, user.id).first();
      if (taken) throw new HttpError(409, 'nickname_taken');
      await env.DB.prepare('UPDATE users SET nickname = ? WHERE id = ?').bind(v.value, user.id).run();
    }
  }
  if (body.leaderboardOptIn !== undefined) {
    const row = await env.DB.prepare('SELECT nickname FROM users WHERE id = ?').bind(user.id).first<{ nickname: string | null }>();
    if (body.leaderboardOptIn && !row?.nickname) throw new HttpError(400, 'nickname_invalid', { reason: 'erst_spitzname' });
    await env.DB.prepare('UPDATE users SET leaderboard_opt_in = ? WHERE id = ?').bind(body.leaderboardOptIn ? 1 : 0, user.id).run();
  }
  return getMe(ctx);
}

async function myPoints(ctx: AuthedCtx): Promise<Response> {
  const rows = await ctx.env.DB.prepare(
    `SELECT p.delta, p.reason, p.created_at,
       CASE p.ref_type
         WHEN 'report' THEN (SELECT t.name FROM reports r JOIN toilets t ON t.id = r.toilet_id WHERE r.id = p.ref_id)
         WHEN 'cleaning' THEN (SELECT t.name FROM cleanings c JOIN toilets t ON t.id = c.toilet_id WHERE c.id = p.ref_id)
         WHEN 'visit' THEN (SELECT t.name FROM visits v JOIN toilets t ON t.id = v.toilet_id WHERE v.id = p.ref_id)
         WHEN 'status' THEN (SELECT t.name FROM status_events e JOIN toilets t ON t.id = e.toilet_id WHERE e.id = p.ref_id)
       END AS toilet
     FROM points p WHERE p.user_id = ? ORDER BY p.created_at DESC LIMIT 100`,
  )
    .bind(ctx.user.id)
    .all<{ delta: number; reason: PointsEntry['reason']; created_at: string; toilet: string | null }>();
  const entries: PointsEntry[] = rows.results.map((r) => ({ delta: r.delta, reason: r.reason, createdAt: r.created_at, toilet: r.toilet }));
  return json({ entries });
}

async function logoutAll(ctx: AuthedCtx): Promise<Response> {
  await ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(ctx.user.id).run();
  return json({ ok: true }, 200, [cookie(SESSION_COOKIE, '', 0)]);
}

const DeleteBody = z.object({ confirm: z.literal('LÖSCHEN') });

async function deleteMe(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  await readJson(ctx.request, DeleteBody);
  // Fotos des Kontos entfernen; Meldungen/Reinigungen bleiben anonym erhalten (Toilettenstatus)
  const photos = await env.DB.prepare('SELECT id FROM photos WHERE user_id = ? AND deleted_at IS NULL').bind(user.id).all<{ id: string }>();
  for (const p of photos.results) await deletePhoto(env, p.id);
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
  return json({ ok: true }, 200, [cookie(SESSION_COOKIE, '', 0)]);
}

async function leaderboard(ctx: Ctx): Promise<Response> {
  const { env, user } = ctx;
  const raw = ctx.url.searchParams.get('period');
  const period: LeaderboardPeriod = raw === 'monat' || raw === 'gesamt' ? raw : 'woche';
  const since = periodStart(period);

  const rows = await env.DB.prepare(
    `SELECT u.id, u.nickname, SUM(p.delta) AS pts
     FROM users u JOIN points p ON p.user_id = u.id AND p.created_at >= ?
     WHERE u.leaderboard_opt_in = 1 AND u.nickname IS NOT NULL AND u.banned = 0
     GROUP BY u.id HAVING pts > 0
     ORDER BY pts DESC, MIN(p.created_at) ASC LIMIT 50`,
  )
    .bind(since)
    .all<{ id: number; nickname: string; pts: number }>();

  const entries: LeaderboardEntry[] = [];
  let lastPts = Number.POSITIVE_INFINITY;
  let lastRank = 0;
  rows.results.forEach((r, i) => {
    const rank = r.pts === lastPts ? lastRank : i + 1;
    lastPts = r.pts;
    lastRank = rank;
    entries.push({ rank, nickname: r.nickname, points: r.pts, isMe: r.id === user?.id });
  });

  let me: Leaderboard['me'] = null;
  if (user) {
    const [mine, profile] = await env.DB.batch([
      env.DB.prepare('SELECT COALESCE(SUM(delta), 0) AS pts FROM points WHERE user_id = ? AND created_at >= ?').bind(user.id, since),
      env.DB.prepare('SELECT leaderboard_opt_in, nickname FROM users WHERE id = ?').bind(user.id),
    ]);
    const pts = (mine!.results[0] as { pts: number }).pts;
    const prof = profile!.results[0] as { leaderboard_opt_in: number; nickname: string | null };
    const optedIn = prof.leaderboard_opt_in === 1 && prof.nickname !== null;
    me = { points: pts, optedIn, rank: optedIn && pts > 0 ? await rankOf(env.DB, user.id, since) : null };
  }
  return json({ period, entries, me } satisfies Leaderboard);
}

async function config(ctx: Ctx): Promise<Response> {
  const { env } = ctx;
  const body: PublicConfig = {
    whatsappEnabled: whatsappEnabled(env),
    requireWhatsapp: flag(env.REQUIRE_WHATSAPP) && whatsappEnabled(env),
    requireQr: flag(env.REQUIRE_QR),
    aiEnabled: aiEnabled(env),
    cleaningEnabled: flag(env.CLEANING_ENABLED),
    nextcloudHost: new URL(env.NC_BASE_URL).host,
  };
  return json(body);
}

export function registerMeRoutes(r: Router): void {
  r.get('/api/config', 'public', config);
  r.get('/api/me', 'user', getMe);
  r.patch('/api/me', 'user', patchMe);
  r.get('/api/me/points', 'user', myPoints);
  r.post('/api/me/logout-all', 'user', logoutAll);
  r.delete('/api/me', 'user', deleteMe);
  r.get('/api/leaderboard', 'optional', leaderboard);
}
