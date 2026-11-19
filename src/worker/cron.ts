import type { Env } from './env';
import { daysAgo, nowIso } from './lib/time';
import { deletePhoto } from './services/photos';

/** Tägliche Aufräumarbeiten: abgelaufene Anmeldungen/Sessions, alte Fotos (Datensparsamkeit). */
export async function runDailyCleanup(env: Env): Promise<void> {
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_flows WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
  ]);

  const days = Math.max(1, Number(env.PHOTO_RETENTION_DAYS) || 30);
  // Fotos noch ungeprüfter Vorgänge bleiben, bis ein Admin entschieden hat
  const old = await env.DB.prepare(
    `SELECT p.id FROM photos p
     WHERE p.deleted_at IS NULL AND p.created_at < ?
       AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.photo_id = p.id AND r.status = 'pruefung')
       AND NOT EXISTS (SELECT 1 FROM cleanings c WHERE (c.before_photo_id = p.id OR c.after_photo_id = p.id) AND c.status = 'pruefung')
     LIMIT 500`,
  )
    .bind(daysAgo(days))
    .all<{ id: string }>();
  for (const p of old.results) await deletePhoto(env, p.id);

  // Nie verwendete Uploads (abgebrochene Meldungen) nach einem Tag löschen
  const orphans = await env.DB.prepare(
    `SELECT p.id FROM photos p
     WHERE p.deleted_at IS NULL AND p.created_at < ?
       AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.photo_id = p.id)
       AND NOT EXISTS (SELECT 1 FROM cleanings c WHERE c.before_photo_id = p.id OR c.after_photo_id = p.id)
       AND NOT EXISTS (SELECT 1 FROM status_events e WHERE e.photo_id = p.id)
     LIMIT 500`,
  )
    .bind(daysAgo(1))
    .all<{ id: string }>();
  for (const p of orphans.results) await deletePhoto(env, p.id);

  console.log('cleanup', { oldPhotos: old.results.length, orphans: orphans.results.length });
}
