export interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  ASSETS: Fetcher;

  // --- Einstellungen (vars in wrangler.jsonc) ---
  /** Basis-URL der Schul-Nextcloud, ohne Slash am Ende. */
  NC_BASE_URL: string;
  /** "true": Registrierung/Anmeldung nur mit WhatsApp-Code. */
  REQUIRE_WHATSAPP: string;
  /** WhatsApp-Nummer für den wa.me-Link (nur Ziffern mit Ländervorwahl, z. B. 4915112345678). */
  WHATSAPP_NUMBER: string;
  /** Graph-API-Version für Antworten per WhatsApp, z. B. "v27.0". */
  WHATSAPP_GRAPH_VERSION: string;
  /** "true": Bestätigung per WhatsApp zurückschicken. Standard "false": nur empfangen, nie senden. */
  WHATSAPP_REPLIES: string;
  /** "true": Check-ins nur mit Schlüssel aus dem QR-Code an der Toilette. */
  REQUIRE_QR: string;
  /** Claude-Modell für die Foto-Prüfung. */
  AI_MODEL: string;
  /** Nach so vielen Tagen werden Fotos gelöscht. */
  PHOTO_RETENTION_DAYS: string;
  /** "true": Reinigungen mit Vorher-/Nachher-Foto sind möglich. Vorerst aus. */
  CLEANING_ENABLED: string;

  // --- Secrets (wrangler secret put) ---
  /** Geheimer Wert für alle HMACs. Nie ändern, sonst passen gespeicherte Hashes nicht mehr. */
  HASH_PEPPER: string;
  /** Kommagetrennte Nextcloud-IDs, die Admin-Rechte bekommen. */
  ADMIN_NC_IDS?: string;
  /** Ohne Schlüssel gehen Fotos zur Prüfung an die Admins. */
  ANTHROPIC_API_KEY?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
}

export const flag = (value: string | undefined): boolean => value === 'true';

export function whatsappEnabled(env: Env): boolean {
  return Boolean(env.WHATSAPP_NUMBER && env.WHATSAPP_APP_SECRET && env.WHATSAPP_VERIFY_TOKEN);
}

export function aiEnabled(env: Env): boolean {
  return Boolean(env.ANTHROPIC_API_KEY);
}
