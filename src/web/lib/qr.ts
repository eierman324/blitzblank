/**
 * Merkt sich den Schlüssel aus dem QR-Code innen an der Toilettentür für kurze Zeit.
 * So kann man nach dem Scannen eintragen und melden, ohne dass der Schlüssel in der
 * Adresszeile stehen bleibt (Screenshots, Teilen). Probleme melden geht nur damit.
 */
const PREFIX = 'bb.qr.';
const VALID_MS = 30 * 60_000;
const memory = new Map<string, { key: string; at: number }>();

export function rememberQr(slug: string, key: string): void {
  const entry = { key, at: Date.now() };
  memory.set(slug, entry);
  try {
    sessionStorage.setItem(PREFIX + slug, JSON.stringify(entry));
  } catch {
    /* nur im Speicher */
  }
}

export function qrKeyFor(slug: string): string | null {
  let entry = memory.get(slug) ?? null;
  if (!entry) {
    try {
      const raw = sessionStorage.getItem(PREFIX + slug);
      entry = raw ? (JSON.parse(raw) as { key: string; at: number }) : null;
    } catch {
      entry = null;
    }
  }
  if (!entry || typeof entry.key !== 'string' || Date.now() - entry.at > VALID_MS) return null;
  return entry.key;
}
