-- Nextcloud Login Flow v2: Poll-Daten im Registrierungs-Zwischenstand.
-- Der Poll-Token wird nach Abschluss oder Ablauf (20 min) geloescht.
ALTER TABLE pending_auth ADD COLUMN nc_poll_token TEXT;
ALTER TABLE pending_auth ADD COLUMN nc_poll_endpoint TEXT;

-- phone_hash optional machen, solange WhatsApp noch nicht angebunden ist.
-- SQLite kann NOT NULL nicht per ALTER entfernen, daher Neuaufbau (Tabelle ist noch leer).
PRAGMA defer_foreign_keys = true;

CREATE TABLE users_new (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  nc_hash            TEXT NOT NULL UNIQUE,
  phone_hash         TEXT UNIQUE,
  display_name       TEXT,
  leaderboard_opt_in INTEGER NOT NULL DEFAULT 0,
  is_admin           INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO users_new SELECT id, nc_hash, phone_hash, display_name, leaderboard_opt_in, is_admin, created_at FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE INDEX idx_sessions_expires ON sessions(expires_at);
CREATE INDEX idx_pending_expires ON pending_auth(expires_at);
