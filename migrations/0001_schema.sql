-- Blitzblank – Datenbankschema
-- Personenbezogenes wird nur als HMAC gespeichert (Nextcloud-ID, Handynummer, IP).

CREATE TABLE toilets (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  slug              TEXT NOT NULL UNIQUE,          -- stabil für Links und QR-Codes
  name              TEXT NOT NULL,
  area              TEXT NOT NULL,                 -- Gebäudeteil, z. B. "Neubau EG"
  gender            TEXT NOT NULL CHECK (gender IN ('jungs', 'maedchen', 'alle')),
  sort              INTEGER NOT NULL DEFAULT 0,
  is_open           INTEGER NOT NULL DEFAULT 1,
  status_note       TEXT,
  status_changed_at TEXT,
  qr_key            TEXT NOT NULL,                 -- geheimer Teil der QR-URL (Check-in nur vor Ort)
  active            INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE users (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  nc_hash            TEXT NOT NULL UNIQUE,
  phone_hash         TEXT UNIQUE,
  nickname           TEXT UNIQUE COLLATE NOCASE,
  leaderboard_opt_in INTEGER NOT NULL DEFAULT 0,
  role               TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  banned             INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at       TEXT
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

-- Laufende An- bzw. Registrierung (WhatsApp-Code, dann ggf. Nextcloud)
CREATE TABLE auth_flows (
  id               TEXT PRIMARY KEY,
  code             TEXT NOT NULL UNIQUE,
  phone_hash       TEXT,
  nc_poll_token    TEXT,
  nc_poll_endpoint TEXT,
  ip_hash          TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at       TEXT NOT NULL
);
CREATE INDEX idx_auth_flows_expires ON auth_flows(expires_at);
CREATE INDEX idx_auth_flows_ip ON auth_flows(ip_hash, created_at);

CREATE TABLE photos (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  r2_key     TEXT NOT NULL,
  sha256     TEXT NOT NULL UNIQUE,                -- dasselbe Foto kann nicht zweimal eingereicht werden
  mime       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);
CREATE INDEX idx_photos_user ON photos(user_id, created_at);
CREATE INDEX idx_photos_created ON photos(created_at);

CREATE TABLE reports (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id     INTEGER NOT NULL REFERENCES toilets(id),
  user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('verschmutzt', 'beschmiert', 'verstopft', 'ueberflutet', 'kaputt', 'kein_papier', 'sonstiges')),
  note          TEXT,
  photo_id      TEXT REFERENCES photos(id),
  status        TEXT NOT NULL DEFAULT 'pruefung' CHECK (status IN ('pruefung', 'offen', 'erledigt', 'abgelehnt')),
  ai_verdict    TEXT,                             -- JSON der KI-Prüfung
  points        INTEGER NOT NULL DEFAULT 0,
  resolved_at   TEXT,
  resolved_by_cleaning_id INTEGER,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_reports_toilet ON reports(toilet_id, status, created_at);
CREATE INDEX idx_reports_user ON reports(user_id, created_at);
CREATE INDEX idx_reports_status ON reports(status, created_at);

CREATE TABLE report_confirmations (
  report_id  INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (report_id, user_id)
);
CREATE INDEX idx_confirmations_user ON report_confirmations(user_id, created_at);

CREATE TABLE cleanings (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id       INTEGER NOT NULL REFERENCES toilets(id),
  user_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  before_photo_id TEXT NOT NULL REFERENCES photos(id),
  after_photo_id  TEXT NOT NULL REFERENCES photos(id),
  note            TEXT,
  status          TEXT NOT NULL DEFAULT 'pruefung' CHECK (status IN ('pruefung', 'bestaetigt', 'abgelehnt')),
  ai_verdict      TEXT,
  points          INTEGER NOT NULL DEFAULT 0,
  reviewed_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_cleanings_toilet ON cleanings(toilet_id, status, created_at);
CREATE INDEX idx_cleanings_user ON cleanings(user_id, created_at);
CREATE INDEX idx_cleanings_status ON cleanings(status, created_at);

-- Welche Meldungen eine Reinigung erledigen soll
CREATE TABLE cleaning_reports (
  cleaning_id INTEGER NOT NULL REFERENCES cleanings(id) ON DELETE CASCADE,
  report_id   INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  PRIMARY KEY (cleaning_id, report_id)
);

CREATE TABLE visits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id  INTEGER NOT NULL REFERENCES toilets(id),
  user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  rating     TEXT CHECK (rating IN ('sauber', 'ok', 'dreckig')),
  points     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_visits_user ON visits(user_id, created_at);
CREATE INDEX idx_visits_toilet ON visits(toilet_id, created_at);

-- Verlauf von Öffnen/Schließen
CREATE TABLE status_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  toilet_id  INTEGER NOT NULL REFERENCES toilets(id),
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_open    INTEGER NOT NULL,
  note       TEXT,
  photo_id   TEXT REFERENCES photos(id),
  source     TEXT NOT NULL CHECK (source IN ('nutzer', 'admin')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_status_events_toilet ON status_events(toilet_id, created_at);
CREATE INDEX idx_status_events_user ON status_events(user_id, created_at);

-- Punkte als Buchungen: nachvollziehbar und korrigierbar
CREATE TABLE points (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta      INTEGER NOT NULL,
  reason     TEXT NOT NULL CHECK (reason IN ('meldung', 'bestaetigung', 'schliessung', 'oeffnung', 'reinigung', 'besuch', 'korrektur')),
  ref_type   TEXT,
  ref_id     INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_points_user ON points(user_id, created_at);
CREATE INDEX idx_points_created ON points(created_at);
CREATE INDEX idx_points_ref ON points(ref_type, ref_id);
