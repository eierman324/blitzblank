/**
 * Darf ein neues Konto angelegt werden?
 * Mit REQUIRE_WHATSAPP entstehen neue Konten nur über den WhatsApp-Weg (eine Nummer = ein Konto).
 * Ist WhatsApp gar nicht eingerichtet, greift die Pflicht nicht – sonst käme niemand mehr rein.
 * Bestehende Konten können sich immer auch nur mit Nextcloud anmelden.
 */
export function registrationAllowed(o: { requireWhatsapp: boolean; whatsappEnabled: boolean; hasPhone: boolean }): boolean {
  return !(o.requireWhatsapp && o.whatsappEnabled && !o.hasPhone);
}
