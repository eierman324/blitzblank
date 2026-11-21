import type { ActionResult, AdminQueue, AdminReport, AdminStats, AdminToilet, AdminUser, AuthDone, AuthMethod, AuthStart, AuthStep, Leaderboard, LeaderboardPeriod, Me, PhotoUpload, PointsEntry, PublicConfig, ReportStatus, ToiletDetail, ToiletSummary, VisitInput } from '../../shared/api';
import type { ReportKind } from '../../shared/rules';
import { ApiFailure } from './errors';

async function request<T>(method: string, path: string, body?: unknown, raw?: { data: Blob; type: string }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: raw ? { 'content-type': raw.type } : body !== undefined ? { 'content-type': 'application/json' } : {},
      body: raw ? raw.data : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiFailure('network', 0);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const { error, ...details } = data;
    throw new ApiFailure((error as ApiFailure['code']) ?? 'internal', res.status, details);
  }
  return data as T;
}

const get = <T>(path: string) => request<T>('GET', path);
const post = <T>(path: string, body: unknown = {}) => request<T>('POST', path, body);
const patch = <T>(path: string, body: unknown) => request<T>('PATCH', path, body);

export const api = {
  config: () => get<PublicConfig>('/api/config'),

  // Anmeldung
  authStart: (method: AuthMethod) => post<AuthStart>('/api/auth/start', { method }),
  authStatus: () => get<{ step: Exclude<AuthStep, 'done'> } | AuthDone>('/api/auth/status'),
  nextcloudStart: () => post<{ loginUrl: string }>('/api/auth/nextcloud'),
  nextcloudPoll: () => post<{ step: 'nextcloud'; waiting: true } | AuthDone>('/api/auth/nextcloud/poll'),
  logout: () => post<{ ok: true }>('/api/auth/logout'),

  // Profil
  me: () => get<Me>('/api/me'),
  updateMe: (body: { nickname?: string | null; leaderboardOptIn?: boolean }) => patch<Me>('/api/me', body),
  myPoints: () => get<{ entries: PointsEntry[] }>('/api/me/points'),
  logoutAll: () => post<{ ok: true }>('/api/me/logout-all'),
  deleteMe: () => request<{ ok: true }>('DELETE', '/api/me', { confirm: 'LÖSCHEN' }),
  leaderboard: (period: LeaderboardPeriod) => get<Leaderboard>(`/api/leaderboard?period=${period}`),

  // Toiletten
  toilets: () => get<{ toilets: ToiletSummary[] }>('/api/toilets'),
  toilet: (slug: string) => get<ToiletDetail>(`/api/toilets/${encodeURIComponent(slug)}`),
  setStatus: (slug: string, body: { isOpen: boolean; note?: string; photoId?: string }) =>
    post<ActionResult>(`/api/toilets/${encodeURIComponent(slug)}/status`, body),

  // Aktionen
  uploadPhoto: (blob: Blob) => request<PhotoUpload>('POST', '/api/photos', undefined, { data: blob, type: blob.type || 'image/jpeg' }),
  report: (body: { toilet: string; kind: ReportKind; key?: string; note?: string; photoId?: string }) => post<ActionResult>('/api/reports', body),
  voteReport: (id: number, body: { vote: 'stimmt' | 'stimmt_nicht'; key?: string }) => post<ActionResult>(`/api/reports/${id}/vote`, body),
  withdrawReport: (id: number) => post<ActionResult>(`/api/reports/${id}/withdraw`),
  cleaning: (body: { toilet: string; beforePhotoId: string; afterPhotoId: string; note?: string; reportIds: number[] }) =>
    post<ActionResult>('/api/cleanings', body),
  visit: (body: VisitInput) => post<ActionResult>('/api/visits', body),

  // Admin
  admin: {
    stats: () => get<AdminStats>('/api/admin/stats'),
    queue: () => get<AdminQueue>('/api/admin/queue'),
    reports: (status: ReportStatus | 'foto' | 'alle', toilet?: string) =>
      get<{ reports: AdminReport[] }>(`/api/admin/reports?status=${status}${toilet ? `&toilet=${encodeURIComponent(toilet)}` : ''}`),
    editReport: (id: number, body: { kind?: ReportKind; note?: string | null }) => patch<{ ok: true }>(`/api/admin/reports/${id}`, body),
    setReportStatus: (id: number, status: ReportStatus) => post<{ ok: true }>(`/api/admin/reports/${id}/status`, { status }),
    reviewReport: (id: number, action: 'akzeptieren' | 'ablehnen' | 'erledigt', deletePhoto = false) =>
      post<{ ok: true }>(`/api/admin/reports/${id}`, { action, deletePhoto }),
    reviewCleaning: (id: number, action: 'akzeptieren' | 'ablehnen', opts: { points?: number; deletePhotos?: boolean } = {}) =>
      post<{ ok: true }>(`/api/admin/cleanings/${id}`, { action, ...opts }),
    toilets: () => get<{ toilets: AdminToilet[] }>('/api/admin/toilets'),
    createToilet: (body: { slug: string; name: string; area: string; gender: 'jungs' | 'maedchen' | 'alle'; sort?: number }) =>
      post<{ toilets: AdminToilet[] }>('/api/admin/toilets', body),
    updateToilet: (slug: string, body: Partial<{ name: string; area: string; gender: string; sort: number; active: boolean; isOpen: boolean; statusNote: string | null }>) =>
      patch<{ toilets: AdminToilet[] }>(`/api/admin/toilets/${encodeURIComponent(slug)}`, body),
    rotateQr: (slug: string) => post<{ toilets: AdminToilet[] }>(`/api/admin/toilets/${encodeURIComponent(slug)}/qr-neu`),
    qrSvgUrl: (slug: string) => `/api/admin/toilets/${encodeURIComponent(slug)}/qr`,
    users: (q = '') => get<{ users: AdminUser[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`),
    updateUser: (id: number, body: { banned?: boolean; role?: 'user' | 'admin'; resetNickname?: boolean }) =>
      patch<{ users: AdminUser[] }>(`/api/admin/users/${id}`, body),
    correctPoints: (id: number, delta: number) => post<{ users: AdminUser[] }>(`/api/admin/users/${id}/points`, { delta }),
    deletePhoto: (id: string) => request<{ ok: true }>('DELETE', `/api/admin/photos/${encodeURIComponent(id)}`),
    releasePhoto: (id: string) => post<{ ok: true }>(`/api/admin/photos/${encodeURIComponent(id)}/freigeben`),
  },
};
