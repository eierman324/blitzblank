/**
 * Nextcloud Login Flow v2, nur zur Namenspruefung.
 *
 * Ablauf: Flow starten -> Schueler gewaehrt Zugriff in der Nextcloud -> Poll liefert ein App-Passwort
 * -> damit genau einmal die Nutzer-ID abfragen -> App-Passwort sofort widerrufen.
 * Das App-Passwort wird nie gespeichert und nie geloggt.
 */
import { base64Utf8 } from '../lib/crypto';

// Wird auf der Nextcloud-Seite "Zugriff gewaehren" angezeigt.
const USER_AGENT = 'Blitzblank (nur Namenspruefung, Zugriff wird sofort widerrufen)';

export class NextcloudError extends Error {}

export interface NcFlow {
  loginUrl: string;
  pollToken: string;
  pollEndpoint: string;
}

/** Erlaubt nur URLs auf dem konfigurierten Nextcloud-Server (kein Umleiten auf fremde Hosts). */
function assertOwnServer(base: string, url: string): void {
  const b = new URL(base);
  const u = new URL(url);
  const basePath = b.pathname.replace(/\/+$/, '');
  if (u.protocol !== 'https:' || u.origin !== b.origin || !u.pathname.startsWith(basePath + '/')) {
    throw new NextcloudError('nc_foreign_url');
  }
}

export async function startFlow(base: string): Promise<NcFlow> {
  const res = await fetch(`${base}/index.php/login/v2`, {
    method: 'POST',
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
  });
  if (!res.ok) throw new NextcloudError(`nc_start_${res.status}`);
  const data = await res.json<{ poll?: { token?: string; endpoint?: string }; login?: string }>();
  const loginUrl = data.login ?? '';
  const pollEndpoint = data.poll?.endpoint ?? '';
  const pollToken = data.poll?.token ?? '';
  if (!loginUrl || !pollEndpoint || !pollToken) throw new NextcloudError('nc_start_invalid');
  assertOwnServer(base, loginUrl);
  assertOwnServer(base, pollEndpoint);
  return { loginUrl, pollToken, pollEndpoint };
}

/**
 * Fragt einmal nach, ob der Schueler den Zugriff gewaehrt hat.
 * @returns null, solange noch nicht bestaetigt; sonst die Nextcloud-Nutzer-ID.
 */
export async function pollFlow(base: string, endpoint: string, token: string): Promise<string | null> {
  assertOwnServer(base, endpoint);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'user-agent': USER_AGENT, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
  });
  if (res.status === 404) return null; // noch nicht bestaetigt
  if (!res.ok) throw new NextcloudError(`nc_poll_${res.status}`);

  const creds = await res.json<{ loginName?: string; appPassword?: string }>();
  if (!creds.loginName || !creds.appPassword) throw new NextcloudError('nc_poll_invalid');

  // Bewusst die eigene Basis-URL statt des "server"-Felds aus der Antwort verwenden.
  const headers = {
    authorization: 'Basic ' + base64Utf8(`${creds.loginName}:${creds.appPassword}`),
    'ocs-apirequest': 'true',
    accept: 'application/json',
    'user-agent': USER_AGENT,
  };

  let userId: string | null = null;
  let lookupError: NextcloudError | null = null;
  try {
    const u = await fetch(`${base}/ocs/v2.php/cloud/user?format=json`, { headers });
    if (!u.ok) throw new NextcloudError(`nc_user_${u.status}`);
    const body = await u.json<{ ocs?: { data?: { id?: unknown } } }>();
    const id = body.ocs?.data?.id;
    if (typeof id !== 'string' || id === '') throw new NextcloudError('nc_user_no_id');
    userId = id;
  } catch (e) {
    lookupError = e instanceof NextcloudError ? e : new NextcloudError('nc_user_failed');
  }

  // Immer widerrufen, auch wenn die Abfrage oben fehlgeschlagen ist.
  let revoked = false;
  try {
    const r = await fetch(`${base}/ocs/v2.php/core/apppassword?format=json`, { method: 'DELETE', headers });
    revoked = r.ok;
  } catch {
    revoked = false;
  }

  if (!revoked) throw new NextcloudError('nc_revoke_failed');
  if (lookupError) throw lookupError;
  return userId;
}
