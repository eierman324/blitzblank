/**
 * Anmeldung und Registrierung – zwei Wege, frei wählbar:
 *
 *   WhatsApp (empfohlen):  Code per WhatsApp → bekannte Nummer = angemeldet.
 *                          Neue Nummer → einmalig Nextcloud zur Registrierung.
 *   Nextcloud:             jedes Mal über die Schul-Nextcloud.
 *
 *   POST /api/auth/start             { method } → Ablauf + Code für den wa.me-Link
 *   (WhatsApp-Webhook)               Code kommt an → Handynummer (Hash) am Ablauf
 *   GET  /api/auth/status            bekannte Nummer → angemeldet, sonst "nextcloud"
 *   POST /api/auth/nextcloud         Nextcloud-Login-Link
 *   POST /api/auth/nextcloud/poll    nach "Zugriff gewähren": Konto finden/anlegen → Session
 *   POST /api/auth/logout
 *   GET/POST /api/whatsapp/webhook   Meta-Webhook (Verifizierung + Nachrichten)
 */
import { z } from 'zod';
import type { AuthDone, AuthStart, AuthStep } from '../../shared/api';
import { registrationAllowed } from '../domain/auth';
import { flag, whatsappEnabled, type Env } from '../env';
import { hmacHex, randomCode, randomToken } from '../lib/crypto';
import { cookie, getCookie, HttpError, json, readJson } from '../lib/http';
import { minutesAgo, minutesFromNow, nowIso } from '../lib/time';
import type { Ctx, Router } from '../router';
import { NextcloudError, pollFlow, startFlow } from '../auth/nextcloud';
import { createSession, destroySession } from '../auth/session';
import { codeOutcome, extractCode, parseMessages, REPLIES, sendReply, verifySignature, waMeLink } from '../auth/whatsapp';

const FLOW_COOKIE = '__Host-bb_flow';
/** So lange gilt ein Ablauf – genauso lange wie der Nextcloud-Poll-Token. */
const FLOW_MINUTES = 20;
const MAX_FLOWS_PER_IP_10_MIN = 12;

interface Flow {
  id: string;
  code: string;
  phone_hash: string | null;
  nc_poll_token: string | null;
  nc_poll_endpoint: string | null;
  expires_at: string;
}

const clearFlow = (): string => cookie(FLOW_COOKIE, '', 0);

async function loadFlow(ctx: Ctx): Promise<Flow> {
  const id = getCookie(ctx.request, FLOW_COOKIE);
  const flow = id
    ? await ctx.env.DB.prepare(
        'SELECT id, code, phone_hash, nc_poll_token, nc_poll_endpoint, expires_at FROM auth_flows WHERE id = ? AND expires_at > ?',
      )
        .bind(id, nowIso())
        .first<Flow>()
    : null;
  if (!flow) throw new HttpError(404, 'no_flow');
  return flow;
}

/** Nach eingegangenem Code geht es (nur für neue Nummern) mit Nextcloud weiter. */
function nextStep(flow: Pick<Flow, 'phone_hash'>): AuthStep {
  return flow.phone_hash ? 'nextcloud' : 'whatsapp';
}

function adminIds(env: Env): Set<string> {
  return new Set(
    (env.ADMIN_NC_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

async function finish(ctx: Ctx, flowId: string, userId: number, outcome: AuthDone['outcome']): Promise<Response> {
  const session = await createSession(ctx.env, userId);
  await ctx.env.DB.prepare('DELETE FROM auth_flows WHERE id = ?').bind(flowId).run();
  return json({ step: 'done', outcome } satisfies AuthDone, 200, [session, clearFlow()]);
}

const StartBody = z.object({ method: z.enum(['whatsapp', 'nextcloud']).default('whatsapp') });

async function start(ctx: Ctx): Promise<Response> {
  const { env } = ctx;
  const { method } = await readJson(ctx.request, StartBody);
  if (method === 'whatsapp' && !whatsappEnabled(env)) throw new HttpError(409, 'whatsapp_unavailable');
  const now = nowIso();
  const ipHash = await hmacHex(env.HASH_PEPPER, `ip:${ctx.request.headers.get('cf-connecting-ip') ?? 'unknown'}`);

  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_flows WHERE ip_hash = ? AND created_at > ?')
    .bind(ipHash, minutesAgo(10))
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_FLOWS_PER_IP_10_MIN) throw new HttpError(429, 'rate_limited');

  const id = randomToken();
  const expiresAt = minutesFromNow(FLOW_MINUTES);
  let code = randomCode();
  // Kollision extrem unwahrscheinlich, aber ein Code muss eindeutig sein
  for (let i = 0; i < 3; i++) {
    const taken = await env.DB.prepare('SELECT 1 FROM auth_flows WHERE code = ?').bind(code).first();
    if (!taken) break;
    code = randomCode();
  }
  await env.DB.prepare('INSERT INTO auth_flows (id, code, ip_hash, expires_at) VALUES (?, ?, ?, ?)').bind(id, code, ipHash, expiresAt).run();

  const body: AuthStart = {
    step: method === 'whatsapp' ? 'whatsapp' : 'nextcloud',
    code,
    whatsappUrl: method === 'whatsapp' ? waMeLink(env.WHATSAPP_NUMBER, code) : null,
    expiresAt,
  };
  // Aufräumen nebenbei
  ctx.exec.waitUntil(
    env.DB.batch([
      env.DB.prepare('DELETE FROM auth_flows WHERE expires_at <= ?').bind(now),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    ]),
  );
  return json(body, 200, [cookie(FLOW_COOKIE, id, FLOW_MINUTES * 60)]);
}

async function status(ctx: Ctx): Promise<Response> {
  const flow = await loadFlow(ctx);
  if (flow.phone_hash) {
    const user = await ctx.env.DB.prepare('SELECT id, banned FROM users WHERE phone_hash = ?')
      .bind(flow.phone_hash)
      .first<{ id: number; banned: number }>();
    if (user?.banned) throw new HttpError(403, 'banned');
    if (user) return finish(ctx, flow.id, user.id, 'angemeldet');
  }
  return json({ step: nextStep(flow) });
}

async function nextcloudStart(ctx: Ctx): Promise<Response> {
  const { env } = ctx;
  const flow = await loadFlow(ctx);
  try {
    const nc = await startFlow(env.NC_BASE_URL);
    await env.DB.prepare('UPDATE auth_flows SET nc_poll_token = ?, nc_poll_endpoint = ? WHERE id = ?')
      .bind(nc.pollToken, nc.pollEndpoint, flow.id)
      .run();
    return json({ loginUrl: nc.loginUrl });
  } catch (e) {
    if (e instanceof NextcloudError) {
      console.error('nextcloud', e.message);
      throw new HttpError(502, 'nextcloud_error');
    }
    throw e;
  }
}

async function nextcloudPoll(ctx: Ctx): Promise<Response> {
  const { env } = ctx;
  const flow = await loadFlow(ctx);
  if (!flow.nc_poll_token || !flow.nc_poll_endpoint) throw new HttpError(409, 'nextcloud_not_started');

  let ncId: string | null;
  try {
    ncId = await pollFlow(env.NC_BASE_URL, flow.nc_poll_endpoint, flow.nc_poll_token);
  } catch (e) {
    if (e instanceof NextcloudError) {
      console.error('nextcloud', e.message); // nur der Fehlercode, nie Zugangsdaten
      await env.DB.prepare('UPDATE auth_flows SET nc_poll_token = NULL, nc_poll_endpoint = NULL WHERE id = ?').bind(flow.id).run();
      throw new HttpError(502, e.revokeFailed ? 'nextcloud_revoke_failed' : 'nextcloud_error');
    }
    throw e;
  }
  if (ncId === null) return json({ step: 'nextcloud' satisfies AuthStep, waiting: true });

  // Nextcloud liefert Zugangsdaten nur einmal aus; Poll-Daten sofort verwerfen
  await env.DB.prepare('UPDATE auth_flows SET nc_poll_token = NULL, nc_poll_endpoint = NULL WHERE id = ?').bind(flow.id).run();

  const ncHash = await hmacHex(env.HASH_PEPPER, `nc:${ncId.toLowerCase()}`);
  const isAdmin = adminIds(env).has(ncId) || adminIds(env).has(ncId.toLowerCase());
  const existing = await env.DB.prepare('SELECT id, phone_hash, banned, role FROM users WHERE nc_hash = ?')
    .bind(ncHash)
    .first<{ id: number; phone_hash: string | null; banned: number; role: string }>();

  if (existing) {
    if (existing.banned) throw new HttpError(403, 'banned', {});
    let outcome: AuthDone['outcome'] = 'angemeldet';
    if (flow.phone_hash && flow.phone_hash !== existing.phone_hash) {
      // Nummer verknüpfen bzw. wechseln – aber nur, wenn sie noch frei ist
      const taken = await env.DB.prepare('SELECT 1 FROM users WHERE phone_hash = ? AND id != ?').bind(flow.phone_hash, existing.id).first();
      if (taken) throw new HttpError(409, 'phone_in_use');
      await env.DB.prepare('UPDATE users SET phone_hash = ? WHERE id = ?').bind(flow.phone_hash, existing.id).run();
      outcome = 'nummer_verknuepft';
    }
    if (isAdmin && existing.role !== 'admin') {
      await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(existing.id).run();
    }
    return finish(ctx, flow.id, existing.id, outcome);
  }

  // Neues Konto: ggf. nur mit WhatsApp-Nummer (eine Person = ein Konto)
  if (!registrationAllowed({ requireWhatsapp: flag(env.REQUIRE_WHATSAPP), whatsappEnabled: whatsappEnabled(env), hasPhone: Boolean(flow.phone_hash) })) {
    throw new HttpError(403, 'whatsapp_required');
  }
  if (flow.phone_hash) {
    const taken = await env.DB.prepare('SELECT 1 FROM users WHERE phone_hash = ?').bind(flow.phone_hash).first();
    if (taken) throw new HttpError(409, 'phone_in_use');
  }
  const created = await env.DB.prepare('INSERT INTO users (nc_hash, phone_hash, role) VALUES (?, ?, ?) RETURNING id')
    .bind(ncHash, flow.phone_hash, isAdmin ? 'admin' : 'user')
    .first<{ id: number }>();
  if (!created) throw new HttpError(500, 'internal');
  return finish(ctx, flow.id, created.id, 'registriert');
}

async function webhookVerify(ctx: Ctx): Promise<Response> {
  const p = ctx.url.searchParams;
  const token = ctx.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get('hub.mode') === 'subscribe' && p.get('hub.verify_token') === token) {
    return new Response(p.get('hub.challenge') ?? '', { status: 200, headers: { 'content-type': 'text/plain' } });
  }
  return new Response('forbidden', { status: 403 });
}

async function webhookReceive(ctx: Ctx): Promise<Response> {
  const { env } = ctx;
  if (!env.WHATSAPP_APP_SECRET) return new Response('not configured', { status: 503 });
  const raw = await ctx.request.arrayBuffer();
  if (!(await verifySignature(env.WHATSAPP_APP_SECRET, raw, ctx.request.headers.get('x-hub-signature-256')))) {
    return new Response('bad signature', { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return new Response('ok');
  }

  for (const msg of parseMessages(payload)) {
    const code = extractCode(msg.text);
    if (!code) {
      ctx.exec.waitUntil(sendReply(env, msg.from, REPLIES.kein_code!));
      continue;
    }
    const phoneHash = await hmacHex(env.HASH_PEPPER, `phone:${msg.from}`);
    const flow = await env.DB.prepare('SELECT id, phone_hash FROM auth_flows WHERE code = ? AND expires_at > ?')
      .bind(code, nowIso())
      .first<{ id: string; phone_hash: string | null }>();
    let outcome = codeOutcome(flow, phoneHash);
    if (outcome === 'verknuepft') {
      // Bedingtes Update gegen gleichzeitige Zustellungen
      const res = await env.DB.prepare('UPDATE auth_flows SET phone_hash = ? WHERE id = ? AND phone_hash IS NULL').bind(phoneHash, flow!.id).run();
      if ((res.meta.changes ?? 0) === 0) outcome = 'wiederholung';
    }
    const reply = REPLIES[outcome];
    if (reply) ctx.exec.waitUntil(sendReply(env, msg.from, reply));
  }
  // Meta erwartet schnell eine 200, sonst wird erneut zugestellt
  return new Response('ok');
}

export function registerAuthRoutes(r: Router): void {
  r.post('/api/auth/start', 'public', start);
  r.get('/api/auth/status', 'public', status);
  r.post('/api/auth/nextcloud', 'public', nextcloudStart);
  r.post('/api/auth/nextcloud/poll', 'public', nextcloudPoll);
  r.post('/api/auth/logout', 'public', async (ctx) => json({ ok: true }, 200, [await destroySession(ctx.env, ctx.request)]));
  r.webhook('GET', '/api/whatsapp/webhook', webhookVerify);
  r.webhook('POST', '/api/whatsapp/webhook', webhookReceive);
}
