import { describe, expect, it } from 'vitest';
import { DIRTY_RATING_CONFIRMS, photoVisible, voteOutcome } from '../src/worker/domain/review';
import { deriveCondition } from '../src/worker/services/toilets';

const none = { sauber: 0, ok: 0, dreckig: 0 };

describe('Abstimmung vor Ort', () => {
  it('bestätigt bei zwei „stimmt“', () => {
    expect(voteOutcome(1, 0)).toBeNull();
    expect(voteOutcome(2, 0)).toBe('bestaetigt');
    expect(voteOutcome(2, 1)).toBe('bestaetigt');
  });
  it('lehnt bei zwei „stimmt nicht“ ab', () => {
    expect(voteOutcome(0, 1)).toBeNull();
    expect(voteOutcome(1, 2)).toBe('abgelehnt');
  });
  it('„dreckig“ bestätigt Schmutz, aber nicht fehlendes Papier', () => {
    expect(DIRTY_RATING_CONFIRMS).toContain('verschmutzt');
    expect(DIRTY_RATING_CONFIRMS).not.toContain('kein_papier');
  });
});

describe('Fotos vor der Freigabe', () => {
  it('sieht nur der Melder und ein Admin', () => {
    expect(photoVisible({ approved: false, mine: false, admin: false })).toBe(false);
    expect(photoVisible({ approved: false, mine: true, admin: false })).toBe(true);
    expect(photoVisible({ approved: false, mine: false, admin: true })).toBe(true);
    expect(photoVisible({ approved: true, mine: false, admin: false })).toBe(true);
  });
});

describe('Zustand mit unbestätigten Meldungen', () => {
  it('färbt eine Toilette nie rot, solange niemand bestätigt hat', () => {
    expect(deriveCondition({ isOpen: true, openReportKinds: [], unconfirmedKinds: ['verstopft'], recentRatings: none })).toBe('gemeldet');
    expect(deriveCondition({ isOpen: true, openReportKinds: ['verstopft'], unconfirmedKinds: [], recentRatings: none })).toBe('kritisch');
  });
});

import { reportLive } from '../src/worker/domain/review';

describe('Erst Foto, dann Meldung', () => {
  it('Meldung ohne Foto ist sofort sichtbar', () => {
    expect(reportLive({ hasPhoto: false, photoApproved: false, photoDeleted: false })).toBe(true);
  });
  it('Meldung mit Foto erst nach Freigabe (oder wenn das Foto gelöscht wurde)', () => {
    expect(reportLive({ hasPhoto: true, photoApproved: false, photoDeleted: false })).toBe(false);
    expect(reportLive({ hasPhoto: true, photoApproved: true, photoDeleted: false })).toBe(true);
    expect(reportLive({ hasPhoto: true, photoApproved: false, photoDeleted: true })).toBe(true);
  });
});
