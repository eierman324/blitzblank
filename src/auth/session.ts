import type { Env } from '../env';
import { sha256Hex, randomToken } from '../lib/crypto';
import { cookie, getCookie, nowIso } from '../lib/http';

export const SESSION_COOKIE = '__Host-bb_session';
const SESSION_DAYS = 30;

export interface SessionUser {
  id: number;
  display_name: string | null;
  leaderboard_opt_in: number;
  is_admin: number;
}

/** Legt eine Session an und gibt das Set-Cookie zurueck. In der DB steht nur der Hash des Tokens. */
export async function createSession(env: Env, userId: number): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256Hex(token), userId, expires)
    .run();
  return cookie(SESSION_COOKIE, token, SESSION_DAYS * 86_400);
}

export async function currentUser(env: Env, request: Request): Promise<SessionUser | null> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT u.id, u.display_name, u.leaderboard_opt_in, u.is_admin
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256Hex(token), nowIso())
    .first<SessionUser>();
}

/** Loescht die Session und gibt das Cookie zum Entfernen zurueck. */
export async function destroySession(env: Env, request: Request): Promise<string> {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
  }
  return cookie(SESSION_COOKIE, '', 0);
}
