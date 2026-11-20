import type { ApiErrorCode } from '../../shared/api';

/** Fehlertexte: sagen, was passiert ist und was man tun kann. */
const MESSAGES: Record<ApiErrorCode, string> = {
  bad_origin: 'Die Anfrage kam nicht von Blitzblank. Lade die Seite neu.',
  invalid_body: 'Da fehlt etwas oder ist ungültig. Prüfe deine Eingaben.',
  not_found: 'Das gibt es nicht (mehr).',
  method_not_allowed: 'Diese Aktion geht hier nicht.',
  unauthenticated: 'Melde dich an, um das zu tun.',
  forbidden: 'Dafür fehlen dir die Rechte.',
  banned: 'Dein Konto ist gesperrt. Wende dich an die Admins.',
  rate_limited: 'Zu viele Versuche. Warte ein paar Minuten.',
  no_flow: 'Die Anmeldung ist abgelaufen. Starte sie neu.',
  whatsapp_unavailable: 'Die Anmeldung per WhatsApp ist gerade nicht verfügbar. Melde dich mit der Schul-Nextcloud an.',
  whatsapp_required: 'Neue Konten werden über WhatsApp angelegt. Wähle „Mit WhatsApp anmelden“, beim ersten Mal kommt danach einmal die Schul-Nextcloud.',
  nextcloud_not_started: 'Starte zuerst die Bestätigung mit der Schul-Nextcloud.',
  nextcloud_error: 'Die Schul-Nextcloud hat nicht geantwortet. Versuch es gleich noch mal.',
  nextcloud_revoke_failed:
    'Der Zugriff konnte nicht automatisch zurückgegeben werden. Entferne „Blitzblank“ in der Nextcloud unter Einstellungen → Sicherheit → Geräte & Sitzungen.',
  phone_in_use: 'Diese Handynummer gehört schon zu einem anderen Konto.',
  nickname_invalid: 'Spitzname: 3–20 Zeichen, Buchstaben, Zahlen, Leerzeichen, Punkt, Binde- und Unterstrich.',
  nickname_blocked: 'Dieser Spitzname geht nicht. Nimm einen anderen.',
  nickname_taken: 'Diesen Spitznamen hat schon jemand.',
  photo_invalid: 'Das Foto passt nicht. Mach bitte ein neues.',
  photo_too_large: 'Das Foto ist zu groß.',
  photo_duplicate: 'Genau dieses Foto wurde schon eingereicht. Mach ein neues.',
  photo_not_yours: 'Du kannst nur deine eigenen Fotos verwenden.',
  photo_required: 'Für diese Meldung brauchen wir ein Foto.',
  duplicate_report: 'Das wurde hier gerade schon gemeldet. Bestätige die bestehende Meldung.',
  own_report: 'Deine eigene Meldung kannst du nicht bestätigen.',
  already_confirmed: 'Du hast das schon bestätigt.',
  report_closed: 'Diese Meldung ist schon erledigt.',
  toilet_not_found: 'Diese Toilette gibt es nicht.',
  already_in_state: 'Der Status ist schon so eingetragen.',
  qr_required: 'Scanne dafür den QR-Code innen an der Toilettentür.',
  cooldown: 'Das geht erst in ein paar Minuten wieder.',
  daily_limit: 'Tageslimit erreicht. Morgen geht es weiter.',
  cleaning_timing: 'Zwischen Vorher- und Nachher-Foto muss mindestens 1 Minute und höchstens 3 Stunden liegen.',
  feature_disabled: 'Diese Funktion ist gerade ausgeschaltet.',
  internal: 'Da ist etwas schiefgelaufen. Versuch es noch mal.',
};

export class ApiFailure extends Error {
  constructor(
    readonly code: ApiErrorCode | 'network',
    readonly status: number,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }

  get userMessage(): string {
    if (this.code === 'network') return 'Keine Verbindung. Prüfe dein Internet.';
    if (this.code === 'cooldown' && typeof this.details.minutes === 'number') {
      return `Das geht erst in ${this.details.minutes} Minuten wieder.`;
    }
    if (this.code === 'daily_limit' && typeof this.details.limit === 'number') {
      return `Tageslimit erreicht (${this.details.limit} pro Tag). Morgen geht es weiter.`;
    }
    return MESSAGES[this.code as ApiErrorCode] ?? MESSAGES.internal;
  }
}

export function errorText(e: unknown): string {
  if (e instanceof ApiFailure) return e.userMessage;
  // Eigene Fehler aus dem Browser (z. B. Foto nicht lesbar) haben schon einen verständlichen Text
  if (e instanceof Error && e.message && !/^[a-z_]+$/.test(e.message)) return e.message;
  return MESSAGES.internal;
}
