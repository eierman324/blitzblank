/**
 *   POST /api/photos          Foto hochladen (roher Body, image/jpeg|png|webp) → { id }
 *   GET  /api/photos/:id      Foto ansehen (nur angemeldet; vor der Freigabe nur Melder und Admins)
 *   GET  /api/photos/:id/ki   Foto für die KI-Prüfung (signierte, ablaufende URL)
 */
import type { PhotoUpload } from '../../shared/api';
import { LIMITS } from '../../shared/rules';
import { HttpError, json } from '../lib/http';
import type { AuthedCtx, Ctx, Router } from '../router';
import { photoVisible } from '../domain/review';
import { servePhoto, storePhoto, verifyPhotoSignature } from '../services/photos';

async function upload(ctx: AuthedCtx): Promise<Response> {
  const length = Number(ctx.request.headers.get('content-length') ?? '0');
  if (length > LIMITS.photoMaxBytes) throw new HttpError(413, 'photo_too_large');
  const body = await ctx.request.arrayBuffer();
  const id = await storePhoto(ctx.env, ctx.user.id, body, ctx.request.headers.get('content-type'));
  return json({ id } satisfies PhotoUpload, 201);
}

async function view(ctx: AuthedCtx): Promise<Response> {
  const id = ctx.params.id!;
  const row = await ctx.env.DB.prepare('SELECT user_id, approved_at FROM photos WHERE id = ?')
    .bind(id)
    .first<{ user_id: number | null; approved_at: string | null }>();
  if (!row) throw new HttpError(404, 'not_found');
  const approved = row.approved_at !== null;
  if (!photoVisible({ approved, mine: row.user_id === ctx.user.id, admin: ctx.user.role === 'admin' })) throw new HttpError(404, 'not_found');
  // Ungeprüfte Fotos nicht im Browser-Cache halten: nach dem Löschen sollen sie wirklich weg sein
  return servePhoto(ctx.env, id, approved ? 'private, max-age=86400, immutable' : 'private, no-store');
}

async function forAi(ctx: Ctx): Promise<Response> {
  const id = ctx.params.id!;
  const ok = await verifyPhotoSignature(ctx.env, id, ctx.url.searchParams.get('exp'), ctx.url.searchParams.get('sig'));
  if (!ok) throw new HttpError(403, 'forbidden');
  return servePhoto(ctx.env, id, 'private, no-store');
}

export function registerPhotoRoutes(r: Router): void {
  r.post('/api/photos', 'user', upload);
  r.get('/api/photos/:id', 'user', view);
  r.get('/api/photos/:id/ki', 'public', forAi);
}
