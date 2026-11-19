import type { Env } from '../env';
import { randomToken, sha256Hex } from '../lib/crypto';
import { cookie, getCookie, HttpError } from '../lib/http';
import { minutesAgo, nowIso } from '../lib/time';

export const SESSION_COOKIE = '__Host-bb_session';
const SESSION_DAYS = 60;

export interface SessionUser {
  id: number;
  nickname: string | null;
  role: 'user' | 'admin';
}

interface SessionRow extends SessionUser {
  banned: number;
  last_seen_at: string | null;
}

/** Legt eine Session an und gibt das Set-Cookie zurück. Gespeichert wird nur der Hash des Tokens. */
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
  const row = await env.DB.prepare(
    `SELECT u.id, u.nickname, u.role, u.banned, u.last_seen_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256Hex(token), nowIso())
    .first<SessionRow>();
  if (!row) return null;
  if (row.banned) throw new HttpError(403, 'banned');

  // "Zuletzt gesehen" höchstens stündlich schreiben
  if (!row.last_seen_at || row.last_seen_at < minutesAgo(60)) {
    await env.DB.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(nowIso(), row.id).run();
  }
  return { id: row.id, nickname: row.nickname, role: row.role };
}

/** Löscht die aktuelle Session und gibt das Cookie zum Entfernen zurück. */
export async function destroySession(env: Env, request: Request): Promise<string> {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
  return cookie(SESSION_COOKIE, '', 0);
}
