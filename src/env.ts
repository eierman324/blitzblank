export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Geheimer Wert fuer HMAC von Nextcloud-ID und Handynummer (Secret). */
  HASH_PEPPER: string;
  /** Basis-URL der Schul-Nextcloud, ohne Slash am Ende. */
  NC_BASE_URL: string;
  /** "false", solange die WhatsApp-Verifizierung noch nicht angebunden ist. */
  REQUIRE_WHATSAPP: string;
  /** WhatsApp-Nummer fuer den wa.me-Link (nur Ziffern, mit Laendervorwahl), leer = noch keine. */
  WHATSAPP_NUMBER: string;
}
