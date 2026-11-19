/**
 * Anmeldeablauf:
 *   1. POST /api/auth/start            -> Zwischenstand + Code fuer den wa.me-Link
 *   2. (WhatsApp-Webhook setzt phone_hash; bekannte Nummer = direkt eingeloggt)
 *   3. POST /api/auth/nextcloud        -> Nextcloud-Login-Link (nur bei neuer Registrierung)
 *   4. POST /api/auth/nextcloud/poll   -> nach "Zugriff gewaehren": Account anlegen/finden, Session
 *   GET  /api/auth/status, GET /api/me, POST /api/auth/logout
 */
import type { Env } from '../env';
import { hmacHex, randomCode, randomToken } from '../lib/crypto';
import { cookie, getCookie, inMinutes, isSameOrigin, json, nowIso } from '../lib/http';
import { NextcloudError, pollFlow, startFlow } from './nextcloud';
import { createSession, currentUser, destroySession } from './session';

const PENDING_COOKIE = '__Host-bb_pending';
const PENDING_MINUTES = 20; // so lange gilt auch der Nextcloud-Poll-Token

type Step = 'whatsapp' | 'nextcloud' | 'done';

interface Pending {
  id: string;
  code: string;
  phone_hash: string | null;
  nc_poll_token: string | null;
  nc_poll_endpoint: string | null;
}

const clearPending = (): string => cookie(PENDING_COOKIE, '', 0);

async function loadPending(env: Env, request: Request): Promise<Pending | null> {
  const id = getCookie(request, PENDING_COOKIE);
  if (!id) return null;
  return env.DB.prepare(
    'SELECT id, code, phone_hash, nc_poll_token, nc_poll_endpoint FROM pending_auth WHERE id = ? AND expires_at > ?',
  )
    .bind(id, nowIso())
    .first<Pending>();
}

function nextStep(env: Env, p: Pending): Step {
  const whatsappRequired = env.REQUIRE_WHATSAPP !== 'false';
  return whatsappRequired && !p.phone_hash ? 'whatsapp' : 'nextcloud';
}

/** Session anlegen, Zwischenstand loeschen. */
async function finishLogin(env: Env, pendingId: string, userId: number): Promise<Response> {
  const sessionCookie = await createSession(env, userId);
  await env.DB.prepare('DELETE FROM pending_auth WHERE id = ?').bind(pendingId).run();
  return json({ step: 'done' satisfies Step }, 200, [sessionCookie, clearPending()]);
}

async function start(env: Env): Promise<Response> {
  const now = nowIso();
  // Abgelaufene Zwischenstaende und Sessions nebenbei aufraeumen
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pending_auth WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
  ]);

  const id = randomToken();
  const code = randomCode();
  await env.DB.prepare('INSERT INTO pending_auth (id, code, expires_at) VALUES (?, ?, ?)')
    .bind(id, code, inMinutes(PENDING_MINUTES))
    .run();

  const number = env.WHATSAPP_NUMBER?.replace(/\D/g, '');
  const whatsappUrl = number ? `https://wa.me/${number}?text=${encodeURIComponent(`Blitzblank-Code: ${code}`)}` : null;
  const pending: Pending = { id, code, phone_hash: null, nc_poll_token: null, nc_poll_endpoint: null };

  return json({ step: nextStep(env, pending), code, whatsapp_url: whatsappUrl }, 200, [
    cookie(PENDING_COOKIE, id, PENDING_MINUTES * 60),
  ]);
}

async function status(env: Env, request: Request): Promise<Response> {
  const p = await loadPending(env, request);
  if (!p) return json({ error: 'no_pending' }, 404, [clearPending()]);

  // Bekannte Handynummer: Login ohne erneute Nextcloud-Anmeldung
  if (p.phone_hash) {
    const user = await env.DB.prepare('SELECT id FROM users WHERE phone_hash = ?').bind(p.phone_hash).first<{ id: number }>();
    if (user) return finishLogin(env, p.id, user.id);
  }
  return json({ step: nextStep(env, p) });
}

async function nextcloudStart(env: Env, request: Request): Promise<Response> {
  const p = await loadPending(env, request);
  if (!p) return json({ error: 'no_pending' }, 404, [clearPending()]);
  if (nextStep(env, p) !== 'nextcloud') return json({ error: 'whatsapp_first' }, 409);

  const flow = await startFlow(env.NC_BASE_URL);
  await env.DB.prepare('UPDATE pending_auth SET nc_poll_token = ?, nc_poll_endpoint = ? WHERE id = ?')
    .bind(flow.pollToken, flow.pollEndpoint, p.id)
    .run();
  return json({ login_url: flow.loginUrl });
}

async function nextcloudPoll(env: Env, request: Request): Promise<Response> {
  const p = await loadPending(env, request);
  if (!p) return json({ error: 'no_pending' }, 404, [clearPending()]);
  if (!p.nc_poll_token || !p.nc_poll_endpoint) return json({ error: 'nextcloud_not_started' }, 409);

  const ncId = await pollFlow(env.NC_BASE_URL, p.nc_poll_endpoint, p.nc_poll_token);
  if (ncId === null) return json({ step: 'nextcloud' satisfies Step, waiting: true });

  // Poll-Token sofort entfernen: Nextcloud liefert die Zugangsdaten ohnehin nur einmal aus
  await env.DB.prepare('UPDATE pending_auth SET nc_poll_token = NULL, nc_poll_endpoint = NULL WHERE id = ?').bind(p.id).run();

  const ncHash = await hmacHex(env.HASH_PEPPER, `nc:${ncId}`);
  const existing = await env.DB.prepare('SELECT id, phone_hash FROM users WHERE nc_hash = ?')
    .bind(ncHash)
    .first<{ id: number; phone_hash: string | null }>();

  if (existing) {
    // Neue Handynummer fuer bestehenden Account (Nummernwechsel)
    if (p.phone_hash && p.phone_hash !== existing.phone_hash) {
      const taken = await env.DB.prepare('SELECT id FROM users WHERE phone_hash = ?').bind(p.phone_hash).first();
      if (taken) return json({ error: 'phone_in_use' }, 409, [clearPending()]);
      await env.DB.prepare('UPDATE users SET phone_hash = ? WHERE id = ?').bind(p.phone_hash, existing.id).run();
    }
    return finishLogin(env, p.id, existing.id);
  }

  const created = await env.DB.prepare('INSERT INTO users (nc_hash, phone_hash) VALUES (?, ?) RETURNING id')
    .bind(ncHash, p.phone_hash)
    .first<{ id: number }>();
  if (!created) return json({ error: 'create_failed' }, 500);
  return finishLogin(env, p.id, created.id);
}

/** Liefert eine Response, wenn die Route zur Anmeldung gehoert, sonst null. */
export async function handleAuth(request: Request, env: Env, path: string): Promise<Response | null> {
  const method = request.method;

  if (path === '/api/me' && method === 'GET') {
    const user = await currentUser(env, request);
    return user ? json({ user }) : json({ error: 'unauthenticated' }, 401);
  }
  if (path === '/api/auth/status' && method === 'GET') return status(env, request);

  const postRoutes: Record<string, () => Promise<Response>> = {
    '/api/auth/start': () => start(env),
    '/api/auth/nextcloud': () => nextcloudStart(env, request),
    '/api/auth/nextcloud/poll': () => nextcloudPoll(env, request),
    '/api/auth/logout': async () => json({ ok: true }, 200, [await destroySession(env, request)]),
  };
  const handler = postRoutes[path];
  if (!handler) return null;
  if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isSameOrigin(request)) return json({ error: 'bad_origin' }, 403);

  try {
    return await handler();
  } catch (e) {
    if (e instanceof NextcloudError) {
      // Nur der Fehlercode, nie Zugangsdaten
      console.error('nextcloud', e.message);
      return json({ error: e.message }, 502);
    }
    throw e;
  }
}
