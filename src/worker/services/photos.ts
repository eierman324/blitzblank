import { LIMITS } from '../../shared/rules';
import type { Env } from '../env';
import { hmacHex, sha256Hex } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { minutesAgo, nowIso, startOfBerlinDay } from '../lib/time';

export interface PhotoRow {
  id: string;
  user_id: number | null;
  r2_key: string;
  mime: string;
  created_at: string;
  deleted_at: string | null;
}

const TYPES: Record<string, { ext: string; magic: (b: Uint8Array) => boolean }> = {
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  'image/webp': {
    ext: 'webp',
    magic: (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP',
  },
};

/** Speichert ein hochgeladenes Foto (roher Body) in R2. Gleiche Bilddatei wird nur einmal akzeptiert. */
export async function storePhoto(env: Env, userId: number, body: ArrayBuffer, contentType: string | null): Promise<string> {
  const mime = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  const type = TYPES[mime];
  if (!type) throw new HttpError(415, 'photo_invalid');
  if (body.byteLength === 0) throw new HttpError(400, 'photo_invalid');
  if (body.byteLength > LIMITS.photoMaxBytes) throw new HttpError(413, 'photo_too_large');
  if (!type.magic(new Uint8Array(body, 0, Math.min(16, body.byteLength)))) throw new HttpError(415, 'photo_invalid');

  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE user_id = ? AND created_at >= ?')
    .bind(userId, startOfBerlinDay())
    .first<{ n: number }>();
  if ((today?.n ?? 0) >= LIMITS.uploadsPerDay) throw new HttpError(429, 'daily_limit', { limit: LIMITS.uploadsPerDay });

  const hash = await sha256Hex(body);
  const dup = await env.DB.prepare('SELECT 1 FROM photos WHERE sha256 = ?').bind(hash).first();
  if (dup) throw new HttpError(409, 'photo_duplicate');

  const id = crypto.randomUUID();
  const d = new Date();
  const key = `fotos/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${id}.${type.ext}`;
  await env.PHOTOS.put(key, body, { httpMetadata: { contentType: mime } });
  try {
    await env.DB.prepare('INSERT INTO photos (id, user_id, r2_key, sha256, mime, bytes) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, userId, key, hash, mime, body.byteLength)
      .run();
  } catch (e) {
    await env.PHOTOS.delete(key);
    throw e;
  }
  return id;
}

/**
 * Prüft, dass ein Foto vom Nutzer stammt, frisch ist und noch nirgends verwendet wurde.
 */
export async function claimPhoto(env: Env, userId: number, photoId: string, maxAgeMinutes = LIMITS.cleaningMaxMinutes + 60): Promise<PhotoRow> {
  const photo = await env.DB.prepare('SELECT id, user_id, r2_key, mime, created_at, deleted_at FROM photos WHERE id = ?')
    .bind(photoId)
    .first<PhotoRow>();
  if (!photo || photo.deleted_at) throw new HttpError(400, 'photo_invalid');
  if (photo.user_id !== userId) throw new HttpError(403, 'photo_not_yours');
  if (photo.created_at < minutesAgo(maxAgeMinutes)) throw new HttpError(400, 'photo_invalid', { reason: 'zu_alt' });
  const used = await env.DB.prepare(
    `SELECT 1 FROM reports WHERE photo_id = ?1
     UNION ALL SELECT 1 FROM cleanings WHERE before_photo_id = ?1 OR after_photo_id = ?1 LIMIT 1`,
  )
    .bind(photoId)
    .first();
  if (used) throw new HttpError(409, 'photo_invalid', { reason: 'schon_verwendet' });
  return photo;
}

export const photoUrl = (id: string | null, deletedAt?: string | null): string | null =>
  id && !deletedAt ? `/api/photos/${id}` : null;

/** Foto für alle Angemeldeten freigeben (nach KI- oder Admin-Prüfung). */
export async function approvePhoto(env: Env, id: string): Promise<void> {
  await env.DB.prepare('UPDATE photos SET approved_at = ? WHERE id = ? AND approved_at IS NULL AND deleted_at IS NULL').bind(nowIso(), id).run();
}

/** Zeitlich begrenzte, signierte URL, über die die KI ein Foto abrufen kann. */
export async function signedPhotoUrl(env: Env, origin: string, id: string, minutes = 15): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + minutes * 60;
  const sig = await hmacHex(env.HASH_PEPPER, `photo:${id}:${exp}`);
  return `${origin}/api/photos/${id}/ki?exp=${exp}&sig=${sig}`;
}

export async function verifyPhotoSignature(env: Env, id: string, exp: string | null, sig: string | null): Promise<boolean> {
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const expected = await hmacHex(env.HASH_PEPPER, `photo:${id}:${exp}`);
  return expected.length === sig.length && crypto.subtle.timingSafeEqual(new TextEncoder().encode(expected), new TextEncoder().encode(sig));
}

export async function servePhoto(env: Env, id: string, cacheControl: string): Promise<Response> {
  const photo = await env.DB.prepare('SELECT r2_key, mime, deleted_at FROM photos WHERE id = ?')
    .bind(id)
    .first<{ r2_key: string; mime: string; deleted_at: string | null }>();
  if (!photo || photo.deleted_at) throw new HttpError(404, 'not_found');
  const obj = await env.PHOTOS.get(photo.r2_key);
  if (!obj) throw new HttpError(404, 'not_found');
  return new Response(obj.body, {
    headers: {
      'content-type': photo.mime,
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'",
    },
  });
}

export async function deletePhoto(env: Env, id: string): Promise<void> {
  const photo = await env.DB.prepare('SELECT r2_key FROM photos WHERE id = ? AND deleted_at IS NULL').bind(id).first<{ r2_key: string }>();
  if (!photo) return;
  await env.PHOTOS.delete(photo.r2_key);
  await env.DB.prepare('UPDATE photos SET deleted_at = ? WHERE id = ?').bind(nowIso(), id).run();
}

/** Base64 eines Fotos (nur für lokale Entwicklung, wenn die KI keine öffentliche URL abrufen kann). */
export async function photoBase64(env: Env, key: string): Promise<string | null> {
  const obj = await env.PHOTOS.get(key);
  if (!obj) return null;
  const bytes = new Uint8Array(await obj.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
