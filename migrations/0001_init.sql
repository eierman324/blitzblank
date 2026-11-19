-- Blitzblank: Grundschema. Nur Hashes von Nextcloud-ID und Handynummer werden gespeichert.

CREATE TABLE toilets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,            -- stabil fuer QR-Codes, z. B. "altbau-jungs"
  name       TEXT NOT NULL,                   -- Anzeigename
  location   TEXT NOT NULL,                   -- Gebaeudeteil
  gender     TEXT NOT NULL CHECK (gender IN ('jungs','maedchen')),
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  nc_hash            TEXT NOT NULL UNIQUE,    -- HMAC(Nextcloud-ID)
  phone_hash         TEXT NOT NULL UNIQUE,    -- HMAC(Handynummer)
  display_name       TEXT,                    -- frei waehlbares Pseudonym
  leaderboard_opt_in INTEGER NOT NULL DEFAULT 0,
  is_admin           INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,                -- SHA-256 des Session-Tokens
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- Zwischenstand waehrend der Registrierung (WhatsApp-Code + Nextcloud-Login)
CREATE TABLE pending_auth (
  id         TEXT PRIMARY KEY,                -- zufaellige Session-ID
  code       TEXT NOT NULL UNIQUE,            -- Code im wa.me-Link
  phone_hash TEXT,                            -- gesetzt, sobald die WhatsApp-Nachricht ankam
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id  INTEGER NOT NULL REFERENCES toilets(id),
  user_id    INTEGER NOT NULL REFERENCES users(id),
  kind       TEXT NOT NULL CHECK (kind IN ('dirty','clogged','flooded','closed')),
  photo_key  TEXT,                            -- R2-Objektschluessel
  note       TEXT,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_reports_toilet ON reports(toilet_id, status);

CREATE TABLE cleanings (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id   INTEGER NOT NULL REFERENCES toilets(id),
  user_id     INTEGER NOT NULL REFERENCES users(id),
  before_key  TEXT NOT NULL,
  after_key   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE visits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id  INTEGER NOT NULL REFERENCES toilets(id),
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_visits_user ON visits(user_id, created_at);

-- Punkte als Buchungsliste: nachvollziehbar und korrigierbar
CREATE TABLE points_ledger (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  delta      INTEGER NOT NULL,
  reason     TEXT NOT NULL,                   -- 'report','cleaning','visit', ...
  ref_id     INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_points_user ON points_ledger(user_id);
