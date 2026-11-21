/**
 * Admin-Bereich (Rolle "admin", vergeben über ADMIN_NC_IDS oder durch andere Admins)
 *
 *   GET   /api/admin/stats
 *   GET   /api/admin/queue                      ungeprüfte Meldungen und Reinigungen
 *   GET   /api/admin/reports?status=             Meldungen nach Status (foto|pruefung|offen|erledigt|abgelehnt|alle)
 *   POST  /api/admin/reports/:id                akzeptieren | ablehnen | erledigt
 *   POST  /api/admin/reports/:id/status         Status direkt setzen
 *   PATCH /api/admin/reports/:id                Art und Notiz ändern
 *   POST  /api/admin/cleanings/:id              akzeptieren (mit Punkten) | ablehnen
 *   GET   /api/admin/toilets                    inkl. inaktiver, mit QR-URL
 *   POST  /api/admin/toilets                    anlegen
 *   PATCH /api/admin/toilets/:slug              bearbeiten, öffnen/schließen
 *   POST  /api/admin/toilets/:slug/qr-neu       QR-Schlüssel erneuern (alte Aushänge ungültig)
 *   GET   /api/admin/toilets/:slug/qr           QR-Code als SVG
 *   GET   /api/admin/users?q=                   Nutzer suchen
 *   PATCH /api/admin/users/:id                  sperren, Rolle, Spitzname zurücksetzen
 *   POST  /api/admin/users/:id/points           Punktekorrektur
 *   POST  /api/admin/photos/:id/freigeben       Foto für alle sichtbar machen
 *   DELETE /api/admin/photos/:id                Foto entfernen (Moderation)
 */
import { renderSVG } from 'uqr';
import { z } from 'zod';
import type { AdminReport, AdminQueue, AdminQueueCleaning, AdminQueuePhoto, AdminQueueReport, AdminStats, AdminToilet, AdminUser, AiVerdict } from '../../shared/api';
import { LIMITS, PHOTO_REQUIRED_KINDS, REPORT_KIND_LABELS, REPORT_KINDS, type ReportKind } from '../../shared/rules';
import { randomHex } from '../lib/crypto';
import { HttpError, json, readJson } from '../lib/http';
import { daysAgo, nowIso, startOfBerlinDay } from '../lib/time';
import type { AuthedCtx, Router } from '../router';
import { LIVE_REPORT_SQL } from '../domain/review';
import { approvePhoto, deletePhoto, photoUrl } from '../services/photos';
import { award } from '../services/points';
import { getToilet, listToilets, stripRow } from '../services/toilets';
import { acceptCleaning, acceptReport, rejectCleaning, rejectReport, resolveReport, setReportStatus } from '../services/verification';

function parseVerdict(raw: string | null): AiVerdict | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as AiVerdict;
    return typeof v === 'object' && v ? v : null;
  } catch {
    return null;
  }
}

function qrUrl(origin: string, slug: string, key: string): string {
  return `${origin}/t/${encodeURIComponent(slug)}?k=${key}`;
}

async function stats(ctx: AuthedCtx): Promise<Response> {
  const { env } = ctx;
  const today = startOfBerlinDay();
  const row = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM reports WHERE status IN ('pruefung', 'offen')) AS reportsOpen,
       (SELECT COUNT(*) FROM reports WHERE created_at >= ?1) AS reportsToday,
       (SELECT COUNT(*) FROM cleanings WHERE status = 'bestaetigt' AND created_at >= ?2) AS cleaningsWeek,
       (SELECT COUNT(*) FROM visits WHERE created_at >= ?1) AS visitsToday,
       (SELECT COUNT(*) FROM reports r WHERE r.status = 'pruefung' AND ${LIVE_REPORT_SQL('r')}) + (SELECT COUNT(*) FROM cleanings WHERE status = 'pruefung')
         + (SELECT COUNT(*) FROM photos p WHERE p.approved_at IS NULL AND p.deleted_at IS NULL
              AND (EXISTS (SELECT 1 FROM reports r WHERE r.photo_id = p.id AND r.status IN ('pruefung', 'offen'))
                   OR EXISTS (SELECT 1 FROM status_events e WHERE e.photo_id = p.id))) AS queue`,
  )
    .bind(today, daysAgo(7))
    .first<AdminStats>();
  return json(row);
}

async function queue(ctx: AuthedCtx): Promise<Response> {
  const { env } = ctx;
  const [reports, cleanings, photos] = await env.DB.batch([
    env.DB.prepare(
      `SELECT r.id, t.name AS toilet, r.kind, r.note, r.photo_id, p.deleted_at AS photo_deleted, p.approved_at AS photo_approved, r.ai_verdict, r.created_at, u.nickname,
              (SELECT COUNT(*) FROM report_confirmations c WHERE c.report_id = r.id AND c.vote = 1) AS yes,
              (SELECT COUNT(*) FROM report_confirmations c WHERE c.report_id = r.id AND c.vote = -1) AS no
       FROM reports r JOIN toilets t ON t.id = r.toilet_id
       LEFT JOIN photos p ON p.id = r.photo_id LEFT JOIN users u ON u.id = r.user_id
       WHERE r.status = 'pruefung' AND ${LIVE_REPORT_SQL('r')} ORDER BY r.created_at ASC LIMIT 50`,
    ),
    env.DB.prepare(
      `SELECT c.id, t.name AS toilet, c.note, c.ai_verdict, c.created_at, u.nickname,
              c.before_photo_id, pb.deleted_at AS before_deleted, c.after_photo_id, pa.deleted_at AS after_deleted
       FROM cleanings c JOIN toilets t ON t.id = c.toilet_id
       LEFT JOIN photos pb ON pb.id = c.before_photo_id LEFT JOIN photos pa ON pa.id = c.after_photo_id
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.status = 'pruefung' ORDER BY c.created_at ASC LIMIT 50`,
    ),
    // Erst Foto, dann Meldung: alle noch nicht freigegebenen Fotos von Meldungen und Schließungen
    env.DB.prepare(
      `SELECT p.id, p.created_at, u.nickname, t.name AS toilet, r.kind, r.status AS report_status, r.note AS report_note, e.note AS event_note, e.id AS event_id
       FROM photos p
       LEFT JOIN reports r ON r.photo_id = p.id AND r.status IN ('pruefung', 'offen')
       LEFT JOIN status_events e ON e.photo_id = p.id
       JOIN toilets t ON t.id = COALESCE(r.toilet_id, e.toilet_id)
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.approved_at IS NULL AND p.deleted_at IS NULL AND e.id IS NOT NULL
       ORDER BY p.created_at ASC LIMIT 50`,
    ),
  ]);

  type R = {
    id: number; toilet: string; kind: ReportKind; note: string | null; photo_id: string | null; photo_deleted: string | null; photo_approved: string | null;
    ai_verdict: string | null; created_at: string; nickname: string | null; yes: number; no: number;
  };
  type P = {
    id: string; created_at: string; nickname: string | null; toilet: string; kind: ReportKind | null; report_status: string | null;
    report_note: string | null; event_note: string | null; event_id: number | null;
  };
  type C = { id: number; toilet: string; note: string | null; ai_verdict: string | null; created_at: string; nickname: string | null; before_photo_id: string; before_deleted: string | null; after_photo_id: string; after_deleted: string | null };

  const body: AdminQueue = {
    reports: (reports!.results as R[]).map(
      (r): AdminQueueReport => ({
        id: r.id,
        toilet: r.toilet,
        kind: r.kind,
        note: r.note,
        photoUrl: photoUrl(r.photo_id, r.photo_deleted),
        photoApproved: r.photo_approved !== null,
        ai: parseVerdict(r.ai_verdict),
        votes: { yes: r.yes, no: r.no },
        by: r.nickname,
        createdAt: r.created_at,
      }),
    ),
    cleanings: (cleanings!.results as C[]).map((c): AdminQueueCleaning => {
      const ai = parseVerdict(c.ai_verdict);
      const suggested = typeof ai?.suggested_points === 'number' ? ai.suggested_points : 20;
      return {
        id: c.id,
        toilet: c.toilet,
        note: c.note,
        beforeUrl: photoUrl(c.before_photo_id, c.before_deleted),
        afterUrl: photoUrl(c.after_photo_id, c.after_deleted),
        ai,
        suggestedPoints: suggested,
        by: c.nickname,
        createdAt: c.created_at,
      };
    }),
    photos: (photos!.results as P[]).map(
      (p): AdminQueuePhoto => ({
        id: p.id,
        url: photoUrl(p.id)!,
        toilet: p.toilet,
        context: p.event_id
          ? 'Foto zur Schließung'
          : p.report_status === 'pruefung'
            ? `Foto zur Meldung „${p.kind ? REPORT_KIND_LABELS[p.kind] : ''}“ (Meldung erscheint erst nach Freigabe)`
            : `Foto zur bestätigten Meldung „${p.kind ? REPORT_KIND_LABELS[p.kind] : ''}“`,
        note: p.event_id ? p.event_note : p.report_note,
        by: p.nickname,
        createdAt: p.created_at,
      }),
    ),
  };
  return json(body);
}

const ReportAction = z.object({ action: z.enum(['akzeptieren', 'ablehnen', 'erledigt']), deletePhoto: z.boolean().default(false) });

async function reviewReport(ctx: AuthedCtx): Promise<Response> {
  const body = await readJson(ctx.request, ReportAction);
  const id = Number(ctx.params.id);
  const exists = await ctx.env.DB.prepare('SELECT 1 FROM reports WHERE id = ?').bind(id).first();
  if (!exists) throw new HttpError(404, 'not_found');
  if (body.action === 'akzeptieren') {
    // Admin hat Meldung und Foto gesehen: beides freigeben
    const r = await ctx.env.DB.prepare('SELECT photo_id FROM reports WHERE id = ?').bind(id).first<{ photo_id: string | null }>();
    if (r?.photo_id) await approvePhoto(ctx.env, r.photo_id);
    await acceptReport(ctx.env, id);
  }
  else if (body.action === 'ablehnen') await rejectReport(ctx.env, id, { deletePhoto: body.deletePhoto });
  else await resolveReport(ctx.env, id);
  return json({ ok: true });
}

const STATUSES = ['pruefung', 'offen', 'erledigt', 'abgelehnt'] as const;

async function reports(ctx: AuthedCtx): Promise<Response> {
  const raw = ctx.url.searchParams.get('status') ?? 'pruefung';
  // „foto“: unbestätigt, Foto wartet auf Freigabe (für andere unsichtbar); „pruefung“: nur sichtbare unbestätigte
  const photoWaiting = raw === 'foto';
  const status = photoWaiting ? 'pruefung' : (STATUSES as readonly string[]).includes(raw) ? raw : null;
  const live = status === 'pruefung' ? (photoWaiting ? 0 : 1) : null;
  const rows = await ctx.env.DB.prepare(
    `SELECT r.id, t.name AS toilet, r.kind, r.note, r.status, r.points, r.photo_id, p.approved_at, p.deleted_at AS photo_deleted,
            r.ai_verdict, r.created_at, r.resolved_at, u.nickname,
            (SELECT COUNT(*) FROM report_confirmations c WHERE c.report_id = r.id AND c.vote = 1) AS yes,
            (SELECT COUNT(*) FROM report_confirmations c WHERE c.report_id = r.id AND c.vote = -1) AS no
     FROM reports r JOIN toilets t ON t.id = r.toilet_id
     LEFT JOIN photos p ON p.id = r.photo_id LEFT JOIN users u ON u.id = r.user_id
     WHERE (?1 IS NULL OR r.status = ?1) AND (?2 IS NULL OR ${LIVE_REPORT_SQL('r')} = ?2) AND (?3 IS NULL OR t.slug = ?3)
     ORDER BY r.created_at DESC LIMIT 100`,
  )
    .bind(status, live, ctx.url.searchParams.get('toilet'))
    .all<{
      id: number; toilet: string; kind: ReportKind; note: string | null; status: AdminReport['status']; points: number; photo_id: string | null;
      approved_at: string | null; photo_deleted: string | null; ai_verdict: string | null; created_at: string; resolved_at: string | null;
      nickname: string | null; yes: number; no: number;
    }>();
  const body: AdminReport[] = rows.results.map((r) => ({
    id: r.id,
    toilet: r.toilet,
    kind: r.kind,
    note: r.note,
    status: r.status,
    points: r.points,
    photoId: r.photo_id,
    photoUrl: photoUrl(r.photo_id, r.photo_deleted),
    photoState: !r.photo_id ? 'keins' : r.photo_deleted ? 'geloescht' : r.approved_at ? 'freigegeben' : 'wartet',
    ai: parseVerdict(r.ai_verdict),
    votes: { yes: r.yes, no: r.no },
    by: r.nickname,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
  }));
  return json({ reports: body });
}

const StatusBody = z.object({ status: z.enum(STATUSES) });

const ReportEdit = z.object({
  kind: z.enum(REPORT_KINDS).optional(),
  note: z.string().trim().max(LIMITS.noteMaxLength).nullable().optional(),
});

async function editReport(ctx: AuthedCtx): Promise<Response> {
  const body = await readJson(ctx.request, ReportEdit);
  const id = Number(ctx.params.id);
  const sets: string[] = [];
  const binds: unknown[] = [];
  if (body.kind) {
    sets.push('kind = ?');
    binds.push(body.kind);
  }
  if (body.note !== undefined) {
    sets.push('note = ?');
    binds.push(body.note || null);
  }
  if (sets.length === 0) return json({ ok: true });
  const res = await ctx.env.DB.prepare(`UPDATE reports SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, id).run();
  if ((res.meta.changes ?? 0) === 0) throw new HttpError(404, 'not_found');
  return json({ ok: true });
}

async function reportStatus(ctx: AuthedCtx): Promise<Response> {
  const body = await readJson(ctx.request, StatusBody);
  const ok = await setReportStatus(ctx.env, Number(ctx.params.id), body.status);
  if (!ok) throw new HttpError(404, 'not_found');
  return json({ ok: true });
}

const CleaningAction = z.object({
  action: z.enum(['akzeptieren', 'ablehnen']),
  points: z.number().int().min(0).max(100).optional(),
  deletePhotos: z.boolean().default(false),
});

async function reviewCleaning(ctx: AuthedCtx): Promise<Response> {
  const body = await readJson(ctx.request, CleaningAction);
  const id = Number(ctx.params.id);
  const row = await ctx.env.DB.prepare('SELECT ai_verdict FROM cleanings WHERE id = ?').bind(id).first<{ ai_verdict: string | null }>();
  if (!row) throw new HttpError(404, 'not_found');
  if (body.action === 'akzeptieren') {
    const ai = parseVerdict(row.ai_verdict);
    const points = body.points ?? (typeof ai?.suggested_points === 'number' ? ai.suggested_points : 20);
    await acceptCleaning(ctx.env, id, points, { reviewerId: ctx.user.id });
  } else {
    await rejectCleaning(ctx.env, id, { reviewerId: ctx.user.id, deletePhotos: body.deletePhotos });
  }
  return json({ ok: true });
}

async function toilets(ctx: AuthedCtx): Promise<Response> {
  const list = await listToilets(ctx.env.DB, { includeInactive: true });
  const body: AdminToilet[] = list.map((t) => ({
    ...stripRow(t),
    id: t.row.id,
    sort: t.row.sort,
    active: t.row.active === 1,
    qrUrl: qrUrl(ctx.url.origin, t.slug, t.row.qr_key),
  }));
  return json({ toilets: body });
}

const ToiletBody = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
  name: z.string().trim().min(2).max(80),
  area: z.string().trim().min(1).max(60),
  gender: z.enum(['jungs', 'maedchen', 'alle']),
  sort: z.number().int().default(100),
});

async function createToilet(ctx: AuthedCtx): Promise<Response> {
  const b = await readJson(ctx.request, ToiletBody);
  const exists = await ctx.env.DB.prepare('SELECT 1 FROM toilets WHERE slug = ?').bind(b.slug).first();
  if (exists) throw new HttpError(409, 'invalid_body', { reason: 'slug_vergeben' });
  await ctx.env.DB.prepare('INSERT INTO toilets (slug, name, area, gender, sort, qr_key) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(b.slug, b.name, b.area, b.gender, b.sort, randomHex())
    .run();
  return toilets(ctx);
}

const ToiletPatch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  area: z.string().trim().min(1).max(60).optional(),
  gender: z.enum(['jungs', 'maedchen', 'alle']).optional(),
  sort: z.number().int().optional(),
  active: z.boolean().optional(),
  isOpen: z.boolean().optional(),
  statusNote: z.string().trim().max(280).nullable().optional(),
});

async function patchToilet(ctx: AuthedCtx): Promise<Response> {
  const { env } = ctx;
  const b = await readJson(ctx.request, ToiletPatch);
  const t = await getToilet(env.DB, ctx.params.slug!, true);
  const stmts: D1PreparedStatement[] = [];
  const set: string[] = [];
  const binds: unknown[] = [];
  const add = (col: string, v: unknown) => {
    set.push(`${col} = ?`);
    binds.push(v);
  };
  if (b.name !== undefined) add('name', b.name);
  if (b.area !== undefined) add('area', b.area);
  if (b.gender !== undefined) add('gender', b.gender);
  if (b.sort !== undefined) add('sort', b.sort);
  if (b.active !== undefined) add('active', b.active ? 1 : 0);
  if (b.statusNote !== undefined) add('status_note', b.statusNote || null);
  if (b.isOpen !== undefined && (t.is_open === 1) !== b.isOpen) {
    add('is_open', b.isOpen ? 1 : 0);
    add('status_changed_at', nowIso());
    stmts.push(
      env.DB.prepare("INSERT INTO status_events (toilet_id, user_id, is_open, note, source) VALUES (?, ?, ?, ?, 'admin')").bind(
        t.id,
        ctx.user.id,
        b.isOpen ? 1 : 0,
        b.statusNote ?? null,
      ),
    );
  }
  if (set.length) stmts.unshift(env.DB.prepare(`UPDATE toilets SET ${set.join(', ')} WHERE id = ?`).bind(...binds, t.id));
  if (stmts.length) await env.DB.batch(stmts);
  return toilets(ctx);
}

async function rotateQr(ctx: AuthedCtx): Promise<Response> {
  const t = await getToilet(ctx.env.DB, ctx.params.slug!, true);
  await ctx.env.DB.prepare('UPDATE toilets SET qr_key = ? WHERE id = ?').bind(randomHex(), t.id).run();
  return toilets(ctx);
}

async function qrSvg(ctx: AuthedCtx): Promise<Response> {
  const t = await getToilet(ctx.env.DB, ctx.params.slug!, true);
  const svg = renderSVG(qrUrl(ctx.url.origin, t.slug, t.qr_key), { ecc: 'M', border: 2, pixelSize: 10 });
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'private, no-store' } });
}

async function users(ctx: AuthedCtx): Promise<Response> {
  const q = (ctx.url.searchParams.get('q') ?? '').trim();
  const rows = await ctx.env.DB.prepare(
    `SELECT u.id, u.nickname, u.role, u.banned, u.created_at, u.last_seen_at, COALESCE(SUM(p.delta), 0) AS points
     FROM users u LEFT JOIN points p ON p.user_id = u.id
     WHERE (?1 = '' OR u.nickname LIKE '%' || ?1 || '%' OR CAST(u.id AS TEXT) = ?1)
     GROUP BY u.id ORDER BY points DESC LIMIT 100`,
  )
    .bind(q)
    .all<{ id: number; nickname: string | null; role: 'user' | 'admin'; banned: number; created_at: string; last_seen_at: string | null; points: number }>();
  const body: AdminUser[] = rows.results.map((u) => ({
    id: u.id,
    nickname: u.nickname,
    role: u.role,
    banned: u.banned === 1,
    points: u.points,
    createdAt: u.created_at,
    lastSeenAt: u.last_seen_at,
  }));
  return json({ users: body });
}

const UserPatch = z.object({
  banned: z.boolean().optional(),
  role: z.enum(['user', 'admin']).optional(),
  resetNickname: z.boolean().optional(),
});

async function patchUser(ctx: AuthedCtx): Promise<Response> {
  const { env } = ctx;
  const b = await readJson(ctx.request, UserPatch);
  const id = Number(ctx.params.id);
  if (id === ctx.user.id && (b.banned || b.role === 'user')) throw new HttpError(400, 'invalid_body', { reason: 'nicht_dich_selbst' });
  const exists = await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first();
  if (!exists) throw new HttpError(404, 'not_found');
  const stmts: D1PreparedStatement[] = [];
  if (b.banned !== undefined) {
    stmts.push(env.DB.prepare('UPDATE users SET banned = ? WHERE id = ?').bind(b.banned ? 1 : 0, id));
    if (b.banned) stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id));
  }
  if (b.role !== undefined) stmts.push(env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(b.role, id));
  if (b.resetNickname) stmts.push(env.DB.prepare('UPDATE users SET nickname = NULL, leaderboard_opt_in = 0 WHERE id = ?').bind(id));
  if (stmts.length) await env.DB.batch(stmts);
  return users(ctx);
}

const PointsBody = z.object({ delta: z.number().int().min(-1000).max(1000).refine((n) => n !== 0) });

async function correctPoints(ctx: AuthedCtx): Promise<Response> {
  const b = await readJson(ctx.request, PointsBody);
  const id = Number(ctx.params.id);
  const exists = await ctx.env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first();
  if (!exists) throw new HttpError(404, 'not_found');
  await award(ctx.env.DB, id, b.delta, 'korrektur', 'admin', ctx.user.id);
  return users(ctx);
}

async function releasePhoto(ctx: AuthedCtx): Promise<Response> {
  await approvePhoto(ctx.env, ctx.params.id!);
  return json({ ok: true });
}

async function removePhoto(ctx: AuthedCtx): Promise<Response> {
  const id = ctx.params.id!;
  // Meldung, die ohne Foto nicht gültig wäre und noch nicht entschieden ist: mit ablehnen
  const r = await ctx.env.DB.prepare("SELECT id, kind FROM reports WHERE photo_id = ? AND status = 'pruefung'").bind(id).first<{ id: number; kind: ReportKind }>();
  if (r && PHOTO_REQUIRED_KINDS.includes(r.kind)) await rejectReport(ctx.env, r.id, { deletePhoto: true });
  else await deletePhoto(ctx.env, id);
  return json({ ok: true });
}

export function registerAdminRoutes(r: Router): void {
  r.get('/api/admin/stats', 'admin', stats);
  r.get('/api/admin/queue', 'admin', queue);
  r.get('/api/admin/reports', 'admin', reports);
  r.post('/api/admin/reports/:id', 'admin', reviewReport);
  r.post('/api/admin/reports/:id/status', 'admin', reportStatus);
  r.patch('/api/admin/reports/:id', 'admin', editReport);
  r.post('/api/admin/cleanings/:id', 'admin', reviewCleaning);
  r.get('/api/admin/toilets', 'admin', toilets);
  r.post('/api/admin/toilets', 'admin', createToilet);
  r.patch('/api/admin/toilets/:slug', 'admin', patchToilet);
  r.post('/api/admin/toilets/:slug/qr-neu', 'admin', rotateQr);
  r.get('/api/admin/toilets/:slug/qr', 'admin', qrSvg);
  r.get('/api/admin/users', 'admin', users);
  r.patch('/api/admin/users/:id', 'admin', patchUser);
  r.post('/api/admin/users/:id/points', 'admin', correctPoints);
  r.post('/api/admin/photos/:id/freigeben', 'admin', releasePhoto);
  r.delete('/api/admin/photos/:id', 'admin', removePhoto);
}
