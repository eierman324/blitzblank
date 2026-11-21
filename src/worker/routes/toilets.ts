/**
 *   GET  /api/toilets                Übersicht (öffentlich)
 *   GET  /api/toilets/:slug          Details (Notizen/Fotos nur angemeldet)
 *   POST /api/toilets/:slug/status   geöffnet/geschlossen melden
 */
import { z } from 'zod';
import type { ActionResult, CleaningView, ReportView, StatusEventView, ToiletDetail } from '../../shared/api';
import { LIMITS, POINTS } from '../../shared/rules';
import { HttpError, json, readJson } from '../lib/http';
import { daysAgo, minutesAgo, nowIso } from '../lib/time';
import type { AuthedCtx, Ctx, Router } from '../router';
import { awardStmt, countToday } from '../services/points';
import { LIVE_REPORT_SQL, photoVisible } from '../domain/review';
import { claimPhoto, photoUrl } from '../services/photos';
import { getToilet, listToilets, stripRow } from '../services/toilets';

async function list(ctx: Ctx): Promise<Response> {
  const toilets = await listToilets(ctx.env.DB);
  return json({ toilets: toilets.map(stripRow) });
}

async function detail(ctx: Ctx): Promise<Response> {
  const { env, user } = ctx;
  const [summary] = await listToilets(env.DB, { slug: ctx.params.slug! });
  if (!summary) throw new HttpError(404, 'toilet_not_found');
  const toiletId = summary.row.id;
  const me = user?.id ?? -1;
  const since = daysAgo(14);

  const [reports, cleanings, events] = await env.DB.batch([
    env.DB.prepare(
      `SELECT r.id, r.kind, r.note, r.status, r.photo_id, p.deleted_at AS photo_deleted, p.approved_at AS photo_approved, r.created_at, r.resolved_at, r.user_id,
              (SELECT COUNT(*) FROM report_confirmations c WHERE c.report_id = r.id AND c.vote = 1) AS yes,
              (SELECT COUNT(*) FROM report_confirmations c WHERE c.report_id = r.id AND c.vote = -1) AS no,
              (SELECT c.vote FROM report_confirmations c WHERE c.report_id = r.id AND c.user_id = ?2) AS my_vote,
              ${LIVE_REPORT_SQL('r')} AS live
       FROM reports r LEFT JOIN photos p ON p.id = r.photo_id
       WHERE r.toilet_id = ?1 AND (r.status IN ('pruefung', 'offen') OR (r.created_at > ?3 AND (r.status = 'erledigt' OR r.user_id = ?2)))
         AND (${LIVE_REPORT_SQL('r')} OR r.user_id = ?2 OR ?4 = 1)
       ORDER BY CASE WHEN r.status IN ('pruefung', 'offen') THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 40`,
    ).bind(toiletId, me, since, user?.role === 'admin' ? 1 : 0),
    env.DB.prepare(
      `SELECT c.id, c.status, c.points, c.created_at, c.user_id, u.nickname, u.leaderboard_opt_in,
              c.before_photo_id, pb.deleted_at AS before_deleted, c.after_photo_id, pa.deleted_at AS after_deleted
       FROM cleanings c
       LEFT JOIN users u ON u.id = c.user_id
       LEFT JOIN photos pb ON pb.id = c.before_photo_id
       LEFT JOIN photos pa ON pa.id = c.after_photo_id
       WHERE c.toilet_id = ?1 AND (c.status = 'bestaetigt' OR c.user_id = ?2) AND c.created_at > ?3
       ORDER BY c.created_at DESC LIMIT 10`,
    ).bind(toiletId, me, daysAgo(30)),
    env.DB.prepare(
      `SELECT e.is_open, e.note, e.source, e.created_at, e.user_id, e.photo_id, p.deleted_at AS photo_deleted, p.approved_at AS photo_approved
       FROM status_events e LEFT JOIN photos p ON p.id = e.photo_id
       WHERE e.toilet_id = ? ORDER BY e.created_at DESC LIMIT 10`,
    ).bind(toiletId),
  ]);

  const loggedIn = Boolean(user);
  type ReportRow = {
    id: number; kind: ReportView['kind']; note: string | null; status: ReportView['status']; photo_id: string | null;
    photo_deleted: string | null; photo_approved: string | null; created_at: string; resolved_at: string | null; user_id: number | null;
    yes: number; no: number; my_vote: number | null; live: number;
  };
  type CleaningRow = {
    id: number; status: CleaningView['status']; points: number; created_at: string; user_id: number | null; nickname: string | null;
    leaderboard_opt_in: number; before_photo_id: string; before_deleted: string | null; after_photo_id: string; after_deleted: string | null;
  };
  type EventRow = {
    is_open: number; note: string | null; source: StatusEventView['source']; created_at: string; user_id: number | null;
    photo_id: string | null; photo_deleted: string | null; photo_approved: string | null;
  };
  const admin = user?.role === 'admin';
  /** Foto-Adresse nur, wenn freigegeben (oder eigenes, oder Admin); sonst „wird geprüft“ */
  const photo = (id: string | null, deleted: string | null, approved: string | null, ownerId: number | null) => {
    const url = loggedIn ? photoUrl(id, deleted) : null;
    if (!url) return { url: null, pending: false };
    return photoVisible({ approved: approved !== null, mine: ownerId === me, admin }) ? { url, pending: approved === null } : { url: null, pending: true };
  };

  const body: ToiletDetail = {
    ...stripRow(summary),
    reports: (reports!.results as ReportRow[]).map((r) => {
      const p = photo(r.photo_id, r.photo_deleted, r.photo_approved, r.user_id);
      return {
      id: r.id,
      kind: r.kind,
      note: loggedIn ? r.note : null,
      status: r.status,
      photoUrl: p.url,
      photoPending: p.pending,
      votes: { yes: r.yes, no: r.no },
      myVote: r.my_vote === 1 ? ('stimmt' as const) : r.my_vote === -1 ? ('stimmt_nicht' as const) : null,
      waitingForPhoto: r.live !== 1,
      mine: r.user_id === me,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
      };
    }),
    cleanings: (cleanings!.results as CleaningRow[]).map((c) => ({
      id: c.id,
      status: c.status,
      points: c.points,
      beforeUrl: loggedIn ? photoUrl(c.before_photo_id, c.before_deleted) : null,
      afterUrl: loggedIn ? photoUrl(c.after_photo_id, c.after_deleted) : null,
      by: c.user_id === me ? 'Du' : c.leaderboard_opt_in && c.nickname ? c.nickname : null,
      createdAt: c.created_at,
    })),
    statusHistory: (events!.results as EventRow[]).map((e) => ({
      isOpen: e.is_open === 1,
      note: loggedIn ? e.note : null,
      photoUrl: photo(e.photo_id, e.photo_deleted, e.photo_approved, e.user_id).url,
      photoPending: photo(e.photo_id, e.photo_deleted, e.photo_approved, e.user_id).pending,
      source: e.source,
      createdAt: e.created_at,
    })),
  };
  return json(body);
}

const StatusBody = z.object({
  isOpen: z.boolean(),
  note: z.string().trim().max(LIMITS.noteMaxLength).optional(),
  photoId: z.string().uuid().optional(),
});

/** Anti-Ping-Pong: Wechselt der Status innerhalb dieser Zeit erneut, gibt es keine Punkte. */
const STATUS_POINTS_QUIET_MINUTES = 30;

async function setStatus(ctx: AuthedCtx): Promise<Response> {
  const { env, user } = ctx;
  const body = await readJson(ctx.request, StatusBody);
  const toilet = await getToilet(env.DB, ctx.params.slug!);
  if ((toilet.is_open === 1) === body.isOpen) throw new HttpError(409, 'already_in_state');
  const photo = body.photoId ? await claimPhoto(env, user.id, body.photoId, 60) : null;

  const lastEvent = await env.DB.prepare('SELECT user_id, created_at FROM status_events WHERE toilet_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(toilet.id)
    .first<{ user_id: number | null; created_at: string }>();
  const today = await countToday(env.DB, 'SELECT COUNT(*) AS n FROM points WHERE user_id = ? AND reason IN (\'schliessung\', \'oeffnung\') AND created_at >= ?', user.id);

  const flapping = lastEvent && lastEvent.created_at > minutesAgo(STATUS_POINTS_QUIET_MINUTES);
  const ownToggle = lastEvent?.user_id === user.id;
  const eligible = !flapping && !ownToggle && today < LIMITS.statusChangesPerDay;
  const points = eligible ? (body.isOpen ? POINTS.reopen : POINTS.closure) : 0;

  const now = nowIso();
  const inserted = await env.DB.prepare(
    "INSERT INTO status_events (toilet_id, user_id, is_open, note, photo_id, source) VALUES (?, ?, ?, ?, ?, 'nutzer') RETURNING id",
  )
    .bind(toilet.id, user.id, body.isOpen ? 1 : 0, body.note || null, photo?.id ?? null)
    .first<{ id: number }>();
  const stmts = [
    env.DB.prepare('UPDATE toilets SET is_open = ?, status_note = ?, status_changed_at = ? WHERE id = ?').bind(
      body.isOpen ? 1 : 0,
      body.isOpen ? null : body.note || null,
      now,
      toilet.id,
    ),
  ];
  if (points > 0) stmts.push(awardStmt(env.DB, user.id, points, body.isOpen ? 'oeffnung' : 'schliessung', 'status', inserted!.id));
  await env.DB.batch(stmts);

  const result: ActionResult = {
    status: body.isOpen ? 'geoeffnet' : 'geschlossen',
    points,
    message: body.isOpen
      ? 'Danke! Die Toilette ist wieder als geöffnet markiert.'
      : 'Danke! Die Toilette ist jetzt für alle als geschlossen markiert.',
  };
  if (points === 0 && !eligible) {
    result.message += ownToggle ? ' (Keine Punkte für das Umschalten deiner eigenen Meldung.)' : flapping ? ' (Der Status wurde gerade erst geändert, deshalb gibt es diesmal keine Punkte.)' : ' (Tageslimit für Punkte erreicht.)';
  }
  return json(result);
}

export function registerToiletRoutes(r: Router): void {
  r.get('/api/toilets', 'public', list);
  r.get('/api/toilets/:slug', 'optional', detail);
  r.post('/api/toilets/:slug/status', 'user', setStatus);
}
