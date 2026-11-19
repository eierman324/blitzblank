/**
 * Nextcloud Login Flow v2 – nur zur Prüfung, dass jemand an der Schule ist.
 *
 * 1. Flow starten → Login-Link + Poll-Token
 * 2. Schüler gewährt in der Nextcloud Zugriff
 * 3. Poll liefert ein App-Passwort → damit genau einmal die Nutzer-ID abfragen
 * 4. App-Passwort sofort widerrufen – immer, auch nach Fehlern
 *
 * Das App-Passwort verlässt diese Datei nicht: kein Speichern, kein Loggen.
 */
import { base64Utf8 } from '../lib/crypto';

/** Steht auf der Nextcloud-Seite "Zugriff gewähren". HTTP-Header erlauben nur ASCII, daher ohne Umlaute. */
export const NEXTCLOUD_USER_AGENT = 'Blitzblank (nur Namenspruefung, Zugriff wird sofort zurueckgegeben)';

export class NextcloudError extends Error {
  constructor(
    message: string,
    /** true, wenn der Zugriff nicht widerrufen werden konnte. */
    readonly revokeFailed = false,
  ) {
    super(message);
  }
}

export interface NcFlow {
  loginUrl: string;
  pollToken: string;
  pollEndpoint: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Erlaubt nur HTTPS-URLs auf dem konfigurierten Server (unterhalb des Basis-Pfads). */
export function isOwnServerUrl(base: string, url: string): boolean {
  try {
    const b = new URL(base);
    const u = new URL(url);
    const basePath = b.pathname.replace(/\/+$/, '');
    return u.protocol === 'https:' && u.origin === b.origin && u.pathname.startsWith(basePath + '/');
  } catch {
    return false;
  }
}

export async function startFlow(base: string, doFetch: FetchLike = fetch): Promise<NcFlow> {
  const res = await doFetch(`${base}/index.php/login/v2`, {
    method: 'POST',
    headers: { 'user-agent': NEXTCLOUD_USER_AGENT, accept: 'application/json' },
  });
  if (!res.ok) throw new NextcloudError(`start_${res.status}`);
  const data = (await res.json()) as { poll?: { token?: unknown; endpoint?: unknown }; login?: unknown };
  const loginUrl = typeof data.login === 'string' ? data.login : '';
  const pollEndpoint = typeof data.poll?.endpoint === 'string' ? data.poll.endpoint : '';
  const pollToken = typeof data.poll?.token === 'string' ? data.poll.token : '';
  if (!loginUrl || !pollEndpoint || !pollToken) throw new NextcloudError('start_invalid');
  if (!isOwnServerUrl(base, loginUrl) || !isOwnServerUrl(base, pollEndpoint)) throw new NextcloudError('foreign_url');
  return { loginUrl, pollToken, pollEndpoint };
}

/**
 * Einmal nachfragen, ob Zugriff gewährt wurde.
 * @returns null solange nicht bestätigt, sonst die Nextcloud-Nutzer-ID.
 */
export async function pollFlow(base: string, endpoint: string, token: string, doFetch: FetchLike = fetch): Promise<string | null> {
  if (!isOwnServerUrl(base, endpoint)) throw new NextcloudError('foreign_url');

  const res = await doFetch(endpoint, {
    method: 'POST',
    headers: { 'user-agent': NEXTCLOUD_USER_AGENT, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }).toString(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new NextcloudError(`poll_${res.status}`);

  const creds = (await res.json()) as { loginName?: unknown; appPassword?: unknown };
  if (typeof creds.loginName !== 'string' || typeof creds.appPassword !== 'string') throw new NextcloudError('poll_invalid');

  // Bewusst die eigene Basis-URL statt des "server"-Felds aus der Antwort.
  const headers = {
    authorization: 'Basic ' + base64Utf8(`${creds.loginName}:${creds.appPassword}`),
    'ocs-apirequest': 'true',
    accept: 'application/json',
    'user-agent': NEXTCLOUD_USER_AGENT,
  };

  let userId: string | null = null;
  let lookupError: NextcloudError | null = null;
  try {
    const u = await doFetch(`${base}/ocs/v2.php/cloud/user?format=json`, { headers });
    if (!u.ok) throw new NextcloudError(`user_${u.status}`);
    const body = (await u.json()) as { ocs?: { data?: { id?: unknown } } };
    const id = body.ocs?.data?.id;
    if (typeof id !== 'string' || id.trim() === '') throw new NextcloudError('user_no_id');
    userId = id.trim();
  } catch (e) {
    lookupError = e instanceof NextcloudError ? e : new NextcloudError('user_failed');
  }

  let revoked = false;
  try {
    const r = await doFetch(`${base}/ocs/v2.php/core/apppassword?format=json`, { method: 'DELETE', headers });
    revoked = r.ok;
  } catch {
    revoked = false;
  }

  if (!revoked) throw new NextcloudError('revoke_failed', true);
  if (lookupError) throw lookupError;
  return userId;
}
