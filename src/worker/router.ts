import type { Env } from './env';
import { currentUser, type SessionUser } from './auth/session';
import { assertSameOrigin, HttpError } from './lib/http';

export interface Ctx {
  request: Request;
  env: Env;
  exec: ExecutionContext;
  url: URL;
  params: Record<string, string>;
  /** Gesetzt bei auth: 'user' | 'admin', bei 'optional' evtl. null. */
  user: SessionUser | null;
}

export interface AuthedCtx extends Ctx {
  user: SessionUser;
}

type Access = 'public' | 'optional' | 'user' | 'admin';

interface Route {
  method: string;
  parts: string[];
  access: Access;
  /** CSRF-Prüfung; aus nur für Webhooks von außen. */
  csrf: boolean;
  handler: (ctx: Ctx) => Promise<Response>;
}

export class Router {
  private routes: Route[] = [];

  private add(method: string, pattern: string, access: Access, handler: (ctx: never) => Promise<Response>, csrf = method !== 'GET'): void {
    this.routes.push({ method, parts: pattern.split('/').filter(Boolean), access, csrf, handler: handler as (ctx: Ctx) => Promise<Response> });
  }

  get(pattern: string, access: 'public' | 'optional', handler: (ctx: Ctx) => Promise<Response>): void;
  get(pattern: string, access: 'user' | 'admin', handler: (ctx: AuthedCtx) => Promise<Response>): void;
  get(pattern: string, access: Access, handler: (ctx: never) => Promise<Response>): void {
    this.add('GET', pattern, access, handler);
  }

  post(pattern: string, access: 'public' | 'optional', handler: (ctx: Ctx) => Promise<Response>): void;
  post(pattern: string, access: 'user' | 'admin', handler: (ctx: AuthedCtx) => Promise<Response>): void;
  post(pattern: string, access: Access, handler: (ctx: never) => Promise<Response>): void {
    this.add('POST', pattern, access, handler);
  }

  patch(pattern: string, access: 'user' | 'admin', handler: (ctx: AuthedCtx) => Promise<Response>): void {
    this.add('PATCH', pattern, access, handler);
  }

  put(pattern: string, access: 'user' | 'admin', handler: (ctx: AuthedCtx) => Promise<Response>): void {
    this.add('PUT', pattern, access, handler);
  }

  delete(pattern: string, access: 'user' | 'admin', handler: (ctx: AuthedCtx) => Promise<Response>): void {
    this.add('DELETE', pattern, access, handler);
  }

  /** Webhook von außen: POST ohne Origin-Prüfung (Signatur prüft der Handler). */
  webhook(method: 'GET' | 'POST', pattern: string, handler: (ctx: Ctx) => Promise<Response>): void {
    this.add(method, pattern, 'public', handler, false);
  }

  async handle(request: Request, env: Env, exec: ExecutionContext, url: URL): Promise<Response | null> {
    const parts = url.pathname.split('/').filter(Boolean);
    let pathMatched = false;

    for (const route of this.routes) {
      const params = match(route.parts, parts);
      if (!params) continue;
      pathMatched = true;
      if (route.method !== request.method) continue;

      if (route.csrf) assertSameOrigin(request);

      let user: SessionUser | null = null;
      if (route.access !== 'public') {
        user = await currentUser(env, request);
        if (route.access !== 'optional') {
          if (!user) throw new HttpError(401, 'unauthenticated');
          if (route.access === 'admin' && user.role !== 'admin') throw new HttpError(403, 'forbidden');
        }
      }
      return route.handler({ request, env, exec, url, params, user });
    }

    if (pathMatched) throw new HttpError(405, 'method_not_allowed');
    return null;
  }
}

function match(pattern: string[], parts: string[]): Record<string, string> | null {
  if (pattern.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const p = pattern[i]!;
    const v = parts[i]!;
    if (p.startsWith(':')) {
      try {
        params[p.slice(1)] = decodeURIComponent(v);
      } catch {
        return null;
      }
    } else if (p !== v) {
      return null;
    }
  }
  return params;
}
