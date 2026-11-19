import type { PointsEntry } from '../../shared/api';
import { HttpError } from '../lib/http';
import { startOfBerlinDay } from '../lib/time';

export type PointReason = PointsEntry['reason'];
export type RefType = 'report' | 'status' | 'cleaning' | 'visit' | 'admin';

export async function award(db: D1Database, userId: number, delta: number, reason: PointReason, refType: RefType, refId: number): Promise<void> {
  if (delta === 0) return;
  await db
    .prepare('INSERT INTO points (user_id, delta, reason, ref_type, ref_id) VALUES (?, ?, ?, ?, ?)')
    .bind(userId, delta, reason, refType, refId)
    .run();
}

export function awardStmt(db: D1Database, userId: number, delta: number, reason: PointReason, refType: RefType, refId: number): D1PreparedStatement {
  return db
    .prepare('INSERT INTO points (user_id, delta, reason, ref_type, ref_id) VALUES (?, ?, ?, ?, ?)')
    .bind(userId, delta, reason, refType, refId);
}

/** Bucht vergebene Punkte zu einem Vorgang wieder aus (z. B. wenn ein Admin ablehnt). */
export async function revokeRef(db: D1Database, refType: RefType, refId: number): Promise<number> {
  const rows = await db
    .prepare('SELECT user_id, SUM(delta) AS total FROM points WHERE ref_type = ? AND ref_id = ? GROUP BY user_id')
    .bind(refType, refId)
    .all<{ user_id: number; total: number }>();
  let revoked = 0;
  for (const row of rows.results) {
    if (row.total > 0) {
      await award(db, row.user_id, -row.total, 'korrektur', refType, refId);
      revoked += row.total;
    }
  }
  return revoked;
}

/** Zählt Einträge seit Tagesbeginn (Europe/Berlin). `sql` muss genau zwei Platzhalter haben: user_id, seit. */
export async function countToday(db: D1Database, sql: string, userId: number): Promise<number> {
  const row = await db.prepare(sql).bind(userId, startOfBerlinDay()).first<{ n: number }>();
  return row?.n ?? 0;
}

export async function assertDailyLimit(db: D1Database, sql: string, userId: number, limit: number): Promise<void> {
  if ((await countToday(db, sql, userId)) >= limit) throw new HttpError(429, 'daily_limit', { limit });
}
