-- Fotos sind erst nach Freigabe (KI oder Admin) für andere sichtbar.
ALTER TABLE photos ADD COLUMN approved_at TEXT;
-- Bisherige Fotos waren schon sichtbar: als freigegeben übernehmen.
UPDATE photos SET approved_at = created_at WHERE deleted_at IS NULL;

-- Mitschüler vor Ort stimmen ab: 1 = stimmt, -1 = stimmt nicht.
-- Bisherige Bestätigungen zählen als „stimmt“.
ALTER TABLE report_confirmations ADD COLUMN vote INTEGER NOT NULL DEFAULT 1;
