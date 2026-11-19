import type { z } from 'zod';
import type { ApiErrorCode } from '../../shared/api';

/** Fehler, der als JSON-Antwort mit Code beim Client ankommt. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export function json(data: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(err: HttpError, cookies: string[] = []): Response {
  return json({ error: err.code, ...err.details }, err.status, cookies);
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** HttpOnly-Cookie. Max-Age 0 löscht es. */
export function cookie(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/** CSRF-Schutz: schreibende Requests müssen von der eigenen Origin kommen. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (origin === null || origin !== new URL(request.url).origin) throw new HttpError(403, 'bad_origin');
}

/** JSON-Body lesen und mit Zod prüfen. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, 'invalid_body');
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, 'invalid_body', { issues: parsed.error.issues.map((i) => i.path.join('.') + ': ' + i.message) });
  }
  return parsed.data;
}

export async function clientIpHash(request: Request, pepper: string, hmac: (s: string, m: string) => Promise<string>): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  return hmac(pepper, `ip:${ip}`);
}
