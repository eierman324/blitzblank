/** Datentypen der API, gemeinsam für Worker und Frontend. */
import type { ReportKind, VisitRating } from './rules';

export type ApiErrorCode =
  | 'bad_origin'
  | 'invalid_body'
  | 'not_found'
  | 'method_not_allowed'
  | 'unauthenticated'
  | 'forbidden'
  | 'banned'
  | 'rate_limited'
  | 'no_flow'
  | 'whatsapp_unavailable'
  | 'whatsapp_required'
  | 'nextcloud_not_started'
  | 'nextcloud_error'
  | 'nextcloud_revoke_failed'
  | 'phone_in_use'
  | 'nickname_invalid'
  | 'nickname_blocked'
  | 'nickname_taken'
  | 'photo_invalid'
  | 'photo_too_large'
  | 'photo_duplicate'
  | 'photo_not_yours'
  | 'photo_required'
  | 'duplicate_report'
  | 'own_report'
  | 'already_confirmed'
  | 'report_closed'
  | 'toilet_not_found'
  | 'already_in_state'
  | 'qr_required'
  | 'cooldown'
  | 'daily_limit'
  | 'cleaning_timing'
  | 'feature_disabled'
  | 'internal';

export interface ApiError {
  error: ApiErrorCode;
  [key: string]: unknown;
}

export interface PublicConfig {
  whatsappEnabled: boolean;
  requireWhatsapp: boolean;
  requireQr: boolean;
  aiEnabled: boolean;
  cleaningEnabled: boolean;
  nextcloudHost: string;
}

export type ToiletCondition = 'gut' | 'gemeldet' | 'kritisch' | 'geschlossen';

export interface ToiletSummary {
  slug: string;
  name: string;
  area: string;
  gender: 'jungs' | 'maedchen' | 'alle';
  isOpen: boolean;
  statusNote: string | null;
  statusChangedAt: string | null;
  condition: ToiletCondition;
  openReports: number;
  openReportKinds: ReportKind[];
  /** Davon noch nicht von Mitschülern vor Ort bestätigt */
  unconfirmedReports: number;
  lastCleanedAt: string | null;
  recentRatings: { sauber: number; ok: number; dreckig: number };
}

export interface ReportView {
  id: number;
  kind: ReportKind;
  note: string | null;
  status: 'pruefung' | 'offen' | 'erledigt' | 'abgelehnt';
  photoUrl: string | null;
  /** Es gibt ein Foto, es ist aber noch nicht freigegeben (für andere unsichtbar) */
  photoPending: boolean;
  votes: { yes: number; no: number };
  myVote: 'stimmt' | 'stimmt_nicht' | null;
  /** Foto noch nicht freigegeben: Meldung ist für andere noch unsichtbar (sehen nur Melder und Admins) */
  waitingForPhoto: boolean;
  mine: boolean;
  createdAt: string;
  resolvedAt: string | null;
}

export interface CleaningView {
  id: number;
  status: 'pruefung' | 'bestaetigt' | 'abgelehnt';
  points: number;
  beforeUrl: string | null;
  afterUrl: string | null;
  by: string | null;
  createdAt: string;
}

export interface StatusEventView {
  isOpen: boolean;
  note: string | null;
  photoUrl: string | null;
  photoPending: boolean;
  source: 'nutzer' | 'admin';
  createdAt: string;
}

export interface ToiletDetail extends ToiletSummary {
  reports: ReportView[];
  cleanings: CleaningView[];
  statusHistory: StatusEventView[];
}

export interface Me {
  id: number;
  nickname: string | null;
  leaderboardOptIn: boolean;
  role: 'user' | 'admin';
  hasPhone: boolean;
  points: { total: number; week: number };
  rank: number | null;
  counts: { reports: number; cleanings: number; visits: number; confirmations: number };
}

export interface PointsEntry {
  delta: number;
  reason: 'meldung' | 'bestaetigung' | 'schliessung' | 'oeffnung' | 'reinigung' | 'besuch' | 'korrektur';
  createdAt: string;
  toilet: string | null;
}

export type LeaderboardPeriod = 'woche' | 'monat' | 'gesamt';

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  points: number;
  isMe: boolean;
}

export interface Leaderboard {
  period: LeaderboardPeriod;
  entries: LeaderboardEntry[];
  me: { points: number; rank: number | null; optedIn: boolean } | null;
}

export interface ActionResult {
  status: string;
  points: number;
  message: string;
  id?: number;
}

export type AuthStep = 'whatsapp' | 'nextcloud' | 'done';
export type AuthMethod = 'whatsapp' | 'nextcloud';

export interface AuthDone {
  step: 'done';
  /** angemeldet = bestehendes Konto, registriert = neues Konto, nummer_verknuepft = WhatsApp jetzt mit Konto verbunden */
  outcome: 'angemeldet' | 'registriert' | 'nummer_verknuepft';
}

export interface AuthStart {
  step: AuthStep;
  code: string;
  whatsappUrl: string | null;
  expiresAt: string;
}

export interface PhotoUpload {
  id: string;
}

// --- Admin ---

export interface AiVerdict {
  decision: 'akzeptiert' | 'abgelehnt' | 'unklar';
  reason: string;
  [key: string]: unknown;
}

export interface AdminQueueReport {
  id: number;
  toilet: string;
  kind: ReportKind;
  note: string | null;
  photoUrl: string | null;
  photoApproved: boolean;
  ai: AiVerdict | null;
  votes: { yes: number; no: number };
  by: string | null;
  createdAt: string;
}

export type ReportStatus = 'pruefung' | 'offen' | 'erledigt' | 'abgelehnt';

/** Meldung im Admin-Bereich (alle Status, Foto immer sichtbar) */
export interface AdminReport {
  id: number;
  toilet: string;
  kind: ReportKind;
  note: string | null;
  status: ReportStatus;
  points: number;
  photoId: string | null;
  photoUrl: string | null;
  photoState: 'keins' | 'wartet' | 'freigegeben' | 'geloescht';
  ai: AiVerdict | null;
  votes: { yes: number; no: number };
  by: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

/** Foto, das noch freigegeben werden muss (Meldung schon entschieden oder Schließung) */
export interface AdminQueuePhoto {
  id: string;
  url: string;
  toilet: string;
  context: string;
  note: string | null;
  by: string | null;
  createdAt: string;
}

export interface AdminQueueCleaning {
  id: number;
  toilet: string;
  note: string | null;
  beforeUrl: string | null;
  afterUrl: string | null;
  ai: AiVerdict | null;
  suggestedPoints: number;
  by: string | null;
  createdAt: string;
}

export interface AdminQueue {
  reports: AdminQueueReport[];
  photos: AdminQueuePhoto[];
  cleanings: AdminQueueCleaning[];
}

export interface AdminToilet extends ToiletSummary {
  id: number;
  sort: number;
  active: boolean;
  qrUrl: string;
}

export interface AdminUser {
  id: number;
  nickname: string | null;
  role: 'user' | 'admin';
  banned: boolean;
  points: number;
  createdAt: string;
  lastSeenAt: string | null;
}

export interface AdminStats {
  users: number;
  reportsOpen: number;
  reportsToday: number;
  cleaningsWeek: number;
  visitsToday: number;
  queue: number;
}

export type VisitInput = { toilet: string; key?: string; rating?: VisitRating };
