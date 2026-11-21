/**
 * Spielregeln: Punkte und Limits an einer Stelle.
 * Wird vom Worker (Vergabe) und vom Frontend (Anzeige) gleichermaßen genutzt.
 */

/** Schließungen laufen nicht als Meldung, sondern über den Toilettenstatus (mit optionalem Foto). */
export const REPORT_KINDS = ['verschmutzt', 'beschmiert', 'verstopft', 'ueberflutet', 'kaputt', 'kein_papier', 'sonstiges'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_KIND_LABELS: Record<ReportKind, string> = {
  verschmutzt: 'Verschmutzt',
  beschmiert: 'Beschmiert',
  verstopft: 'Verstopft',
  ueberflutet: 'Überflutet',
  kaputt: 'Kaputt',
  kein_papier: 'Kein Papier / keine Seife',
  sonstiges: 'Sonstiges',
};

export const REPORT_KIND_HINTS: Record<ReportKind, string> = {
  verschmutzt: 'Kot, Urin, Erbrochenes, Müll',
  beschmiert: 'Wände, Türen oder Spiegel beschmiert',
  verstopft: 'Toilette oder Waschbecken läuft nicht ab',
  ueberflutet: 'Wasser auf dem Boden',
  kaputt: 'Spülung, Schloss, Wasserhahn, Licht',
  kein_papier: 'Klopapier, Seife oder Handtücher fehlen',
  sonstiges: 'Alles andere',
};

/** Diese Arten sind für alle in der Toilette ein echtes Problem und färben den Status rot. */
export const CRITICAL_KINDS: readonly ReportKind[] = ['verschmutzt', 'verstopft', 'ueberflutet'];

/** Bei diesen Arten ist ein Foto Pflicht und wird von der KI geprüft. */
export const PHOTO_REQUIRED_KINDS: readonly ReportKind[] = ['verschmutzt', 'beschmiert', 'verstopft', 'ueberflutet', 'kaputt'];

/** Diese Arten kann eine Reinigung erledigen. */
export const CLEANABLE_KINDS: readonly ReportKind[] = ['verschmutzt', 'beschmiert', 'ueberflutet', 'kein_papier', 'sonstiges'];

export const VISIT_RATINGS = ['sauber', 'ok', 'dreckig'] as const;
export type VisitRating = (typeof VISIT_RATINGS)[number];

export const POINTS = {
  /** Meldung mit Foto, nach Prüfung (KI, zwei Bestätigungen oder Admin). */
  report: 5,
  /** Meldung ohne Foto-Pflicht (z. B. kein Papier). */
  reportSimple: 2,
  /** Fremde Meldung bestätigen. */
  confirm: 1,
  /** Schließung melden. */
  closure: 3,
  /** Wieder geöffnet melden. */
  reopen: 2,
  /** Reinigung: Grundpunkte … */
  cleaningBase: 15,
  /** … plus Bonus je nach Verbesserung (0–10 Skala), höchstens: */
  cleaningBonusMax: 15,
  /** Toilettenbesuch per QR-Code. */
  visit: 1,
  /** Zusatzpunkt, wenn beim Besuch der Zustand bewertet wird. */
  visitRating: 1,
} as const;

export const LIMITS = {
  /** Meldungen pro Tag, die Punkte geben. */
  reportsPerDay: 8,
  confirmationsPerDay: 15,
  statusChangesPerDay: 4,
  cleaningsPerDay: 3,
  /** Mindestabstand zwischen zwei eigenen Reinigungen derselben Toilette. */
  cleaningCooldownMinutes: 120,
  /** Zeit zwischen Vorher- und Nachher-Foto. */
  cleaningMinMinutes: 1,
  cleaningMaxMinutes: 180,
  visitsPerDay: 4,
  visitCooldownMinutes: 45,
  uploadsPerDay: 40,
  /** Gleiche Art an gleicher Toilette innerhalb dieser Zeit gilt als Duplikat. */
  duplicateWindowMinutes: 240,
  /** So viele „stimmt“ von Mitschülern vor Ort machen eine Meldung gültig. */
  confirmationsToVerify: 2,
  /** So viele „stimmt nicht“ lehnen eine Meldung ab. */
  rejectionsToDismiss: 2,
  photoMaxBytes: 4 * 1024 * 1024,
  noteMaxLength: 280,
} as const;

/** Punkte für eine Reinigung aus der Verschmutzung vorher/nachher (je 0–10). */
export function cleaningPoints(beforeDirt: number, afterDirt: number): number {
  const improvement = Math.max(0, Math.min(10, beforeDirt) - Math.max(0, afterDirt));
  const bonus = Math.min(POINTS.cleaningBonusMax, Math.round(improvement * 1.5));
  return POINTS.cleaningBase + bonus;
}

export function reportPoints(kind: ReportKind): number {
  return PHOTO_REQUIRED_KINDS.includes(kind) ? POINTS.report : POINTS.reportSimple;
}

export const NICKNAME_PATTERN = /^[A-Za-z0-9ÄÖÜäöüß][A-Za-z0-9ÄÖÜäöüß _.-]{1,18}[A-Za-z0-9ÄÖÜäöüß]$/;

/** Kleine Liste, damit niemand die Rangliste missbraucht. Admins können Namen zusätzlich zurücksetzen. */
const BLOCKED_NICKNAME_PARTS = ['admin', 'blitzblank', 'lehrer', 'schulleitung', 'hitler', 'nazi', 'fick', 'hure', 'nutte', 'wichser', 'fotze', 'schwuchtel', 'neger', 'opfer'];

export function validateNickname(raw: string): { ok: true; value: string } | { ok: false; reason: 'format' | 'blocked' } {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (!NICKNAME_PATTERN.test(value)) return { ok: false, reason: 'format' };
  const lower = value.toLowerCase().replace(/[^a-zäöüß]/g, '');
  if (BLOCKED_NICKNAME_PARTS.some((p) => lower.includes(p))) return { ok: false, reason: 'blocked' };
  return { ok: true, value };
}
