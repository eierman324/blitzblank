import { describe, expect, it } from 'vitest';
import { cleaningPoints, POINTS, reportPoints, validateNickname } from '../src/shared/rules';
import { decideCleaning, decideReport, type CleaningJudgement, type ReportJudgement } from '../src/worker/domain/decisions';
import { deriveCondition } from '../src/worker/services/toilets';
import { startOfBerlinDay } from '../src/worker/lib/time';

describe('Punkte', () => {
  it('Reinigung: Grundpunkte plus Bonus, gedeckelt', () => {
    expect(cleaningPoints(0, 0)).toBe(POINTS.cleaningBase);
    expect(cleaningPoints(8, 2)).toBe(POINTS.cleaningBase + 9);
    expect(cleaningPoints(10, 0)).toBe(POINTS.cleaningBase + POINTS.cleaningBonusMax);
    expect(cleaningPoints(99, -5)).toBe(POINTS.cleaningBase + POINTS.cleaningBonusMax);
    expect(cleaningPoints(2, 6)).toBe(POINTS.cleaningBase);
  });

  it('Meldung mit Foto-Pflicht gibt mehr Punkte', () => {
    expect(reportPoints('verschmutzt')).toBe(POINTS.report);
    expect(reportPoints('kein_papier')).toBe(POINTS.reportSimple);
  });
});

describe('Spitznamen', () => {
  it('akzeptiert normale Namen und trimmt', () => {
    expect(validateNickname('  Klo Held_7 ')).toEqual({ ok: true, value: 'Klo Held_7' });
    expect(validateNickname('Ölmühle')).toEqual({ ok: true, value: 'Ölmühle' });
  });

  it('lehnt falsches Format ab', () => {
    expect(validateNickname('ab')).toEqual({ ok: false, reason: 'format' });
    expect(validateNickname('x'.repeat(21))).toEqual({ ok: false, reason: 'format' });
    expect(validateNickname('<script>')).toEqual({ ok: false, reason: 'format' });
  });

  it('lehnt gesperrte Wörter ab, auch versteckt', () => {
    expect(validateNickname('Super Admin')).toEqual({ ok: false, reason: 'blocked' });
    expect(validateNickname('N.a.z.i')).toEqual({ ok: false, reason: 'blocked' });
  });
});

const report = (over: Partial<ReportJudgement> = {}): ReportJudgement => ({
  is_restroom: true,
  shows_reported_problem: true,
  person_identifiable: false,
  inappropriate: false,
  confidence: 'hoch',
  reason: 'ok',
  ...over,
});

describe('KI-Entscheidung Meldung', () => {
  it('akzeptiert eindeutige Meldungen', () => {
    expect(decideReport(report())).toEqual({ decision: 'akzeptiert', deletePhoto: false });
  });
  it('löscht Fotos mit Personen sofort', () => {
    expect(decideReport(report({ person_identifiable: true }))).toEqual({ decision: 'abgelehnt', deletePhoto: true });
  });
  it('lehnt nur bei hoher Sicherheit ab, sonst Mensch', () => {
    expect(decideReport(report({ is_restroom: false })).decision).toBe('abgelehnt');
    expect(decideReport(report({ is_restroom: false, confidence: 'mittel' })).decision).toBe('unklar');
    expect(decideReport(report({ shows_reported_problem: true, confidence: 'niedrig' })).decision).toBe('unklar');
  });
});

const cleaning = (over: Partial<CleaningJudgement> = {}): CleaningJudgement => ({
  both_restroom: true,
  same_place: true,
  before_dirt: 7,
  after_dirt: 1,
  person_identifiable: false,
  inappropriate: false,
  looks_staged: false,
  confidence: 'hoch',
  reason: 'ok',
  ...over,
});

describe('KI-Entscheidung Reinigung', () => {
  it('akzeptiert deutliche Verbesserung mit passenden Punkten', () => {
    expect(decideCleaning(cleaning())).toEqual({ decision: 'akzeptiert', deletePhotos: false, points: cleaningPoints(7, 1) });
  });
  it('kein Unterschied bei hoher Sicherheit: abgelehnt ohne Punkte', () => {
    expect(decideCleaning(cleaning({ before_dirt: 3, after_dirt: 3 }))).toMatchObject({ decision: 'abgelehnt', points: 0 });
  });
  it('verdächtig inszeniert oder anderer Ort geht an Admins', () => {
    expect(decideCleaning(cleaning({ looks_staged: true })).decision).toBe('unklar');
    expect(decideCleaning(cleaning({ same_place: false, confidence: 'mittel' })).decision).toBe('unklar');
  });
  it('Personen auf Fotos: ablehnen und löschen', () => {
    expect(decideCleaning(cleaning({ person_identifiable: true }))).toMatchObject({ decision: 'abgelehnt', deletePhotos: true });
  });
  it('unsinnige Zahlen werden begrenzt', () => {
    expect(decideCleaning(cleaning({ before_dirt: Number.NaN, after_dirt: 50 })).decision).not.toBe('akzeptiert');
  });
});

describe('Toilettenzustand', () => {
  const none = { sauber: 0, ok: 0, dreckig: 0 };
  it('leitet den Zustand aus Meldungen und Bewertungen ab', () => {
    expect(deriveCondition({ isOpen: false, openReportKinds: [], recentRatings: none })).toBe('geschlossen');
    expect(deriveCondition({ isOpen: true, openReportKinds: [], recentRatings: none })).toBe('gut');
    expect(deriveCondition({ isOpen: true, openReportKinds: ['kein_papier'], recentRatings: none })).toBe('gemeldet');
    expect(deriveCondition({ isOpen: true, openReportKinds: ['verstopft'], recentRatings: none })).toBe('kritisch');
    expect(deriveCondition({ isOpen: true, openReportKinds: [], recentRatings: { sauber: 1, ok: 0, dreckig: 2 } })).toBe('gemeldet');
  });
});

describe('Tagesbeginn Europe/Berlin', () => {
  it('Winterzeit: Mitternacht = 23:00 UTC am Vortag', () => {
    expect(startOfBerlinDay(new Date('2026-11-19T10:30:00Z'))).toBe('2026-11-18T23:00:00.000Z');
  });
  it('Sommerzeit: Mitternacht = 22:00 UTC am Vortag', () => {
    expect(startOfBerlinDay(new Date('2026-07-01T05:00:00Z'))).toBe('2026-06-30T22:00:00.000Z');
  });
  it('kurz nach Mitternacht bleibt beim neuen Tag', () => {
    expect(startOfBerlinDay(new Date('2026-11-18T23:05:00Z'))).toBe('2026-11-18T23:00:00.000Z');
  });
});
