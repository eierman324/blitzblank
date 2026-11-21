/**
 * Prüfregeln für Meldungen und Fotos. Reine Funktionen, damit sie testbar sind.
 *
 * Zwei getrennte Prüfungen:
 * - Ist das Foto in Ordnung? Entscheiden nur KI oder Admin. Vorher sieht es niemand außer dem Melder.
 * - Stimmt die Meldung? Entscheiden Mitschüler vor Ort (per QR-Code), bei Meldungen mit und ohne Foto.
 *   Ein freigegebenes Foto, das das Problem zeigt (KI „akzeptiert“), zählt ebenfalls als Beleg.
 */
import { LIMITS, type ReportKind } from '../../shared/rules';

export type Vote = 'stimmt' | 'stimmt_nicht';

export const voteValue = (v: Vote): 1 | -1 => (v === 'stimmt' ? 1 : -1);

/** Nach einer Stimme: Ist die Meldung jetzt bestätigt, abgelehnt oder noch offen? Wer zuerst die Schwelle erreicht, entscheidet. */
export function voteOutcome(yes: number, no: number): 'bestaetigt' | 'abgelehnt' | null {
  if (yes >= LIMITS.confirmationsToVerify) return 'bestaetigt';
  if (no >= LIMITS.rejectionsToDismiss) return 'abgelehnt';
  return null;
}

/** Wer beim Besuch „dreckig“ wählt, bestätigt offene Meldungen dieser Arten mit. */
export const DIRTY_RATING_CONFIRMS: readonly ReportKind[] = ['verschmutzt', 'beschmiert', 'verstopft', 'ueberflutet'];

/** Darf jemand ein Foto sehen? Freigegebene alle Angemeldeten, sonst nur der Melder selbst und Admins. */
export function photoVisible(p: { approved: boolean; mine: boolean; admin: boolean }): boolean {
  return p.approved || p.mine || p.admin;
}
