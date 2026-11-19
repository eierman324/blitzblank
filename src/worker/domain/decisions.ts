/**
 * Entscheidungen aus dem KI-Urteil. Reine Funktionen, damit sie testbar sind.
 * "unklar" landet immer in der Admin-Prüfung – die KI lehnt nur ab, wenn sie sich sicher ist.
 */
import { cleaningPoints } from '../../shared/rules';

export type Decision = 'akzeptiert' | 'abgelehnt' | 'unklar';

export interface ReportJudgement {
  is_restroom: boolean;
  shows_reported_problem: boolean;
  person_identifiable: boolean;
  inappropriate: boolean;
  confidence: 'niedrig' | 'mittel' | 'hoch';
  reason: string;
}

export interface CleaningJudgement {
  both_restroom: boolean;
  same_place: boolean;
  before_dirt: number;
  after_dirt: number;
  person_identifiable: boolean;
  inappropriate: boolean;
  looks_staged: boolean;
  confidence: 'niedrig' | 'mittel' | 'hoch';
  reason: string;
}

export interface ReportOutcome {
  decision: Decision;
  /** Foto sofort löschen (Person erkennbar oder unangemessen). */
  deletePhoto: boolean;
}

export function decideReport(j: ReportJudgement): ReportOutcome {
  if (j.person_identifiable || j.inappropriate) return { decision: 'abgelehnt', deletePhoto: true };
  if (!j.is_restroom) return { decision: j.confidence === 'hoch' ? 'abgelehnt' : 'unklar', deletePhoto: false };
  if (j.shows_reported_problem && j.confidence !== 'niedrig') return { decision: 'akzeptiert', deletePhoto: false };
  if (!j.shows_reported_problem && j.confidence === 'hoch') return { decision: 'abgelehnt', deletePhoto: false };
  return { decision: 'unklar', deletePhoto: false };
}

export interface CleaningOutcome {
  decision: Decision;
  deletePhotos: boolean;
  points: number;
}

const clamp = (n: number) => Math.max(0, Math.min(10, Math.round(Number.isFinite(n) ? n : 0)));

export function decideCleaning(j: CleaningJudgement): CleaningOutcome {
  const before = clamp(j.before_dirt);
  const after = clamp(j.after_dirt);
  const points = cleaningPoints(before, after);

  if (j.person_identifiable || j.inappropriate) return { decision: 'abgelehnt', deletePhotos: true, points: 0 };
  if (!j.both_restroom || !j.same_place) {
    return { decision: j.confidence === 'hoch' ? 'abgelehnt' : 'unklar', deletePhotos: false, points };
  }
  if (j.looks_staged) return { decision: 'unklar', deletePhotos: false, points };

  const improvement = before - after;
  if (improvement >= 2 && j.confidence !== 'niedrig') return { decision: 'akzeptiert', deletePhotos: false, points };
  if (improvement <= 0 && j.confidence === 'hoch') return { decision: 'abgelehnt', deletePhotos: false, points: 0 };
  return { decision: 'unklar', deletePhotos: false, points };
}
