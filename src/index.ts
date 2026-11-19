import type { Env } from './env';
import { handleAuth } from './auth/routes';
import { json } from './lib/http';

export type { Env };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/health') {
      return json({ ok: true, app: 'blitzblank' });
    }

    if (path === '/api/toilets' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT t.slug, t.name, t.location, t.gender, t.status,
                (SELECT COUNT(*) FROM reports r WHERE r.toilet_id = t.id AND r.status = 'open') AS open_reports
         FROM toilets t
         ORDER BY t.location, t.gender`,
      ).all();
      return json({ toilets: results });
    }

    if (path === '/api/me' || path.startsWith('/api/auth/')) {
      const res = await handleAuth(request, env, path);
      if (res) return res;
    }

    if (path.startsWith('/api/')) {
      return json({ error: 'not_found' }, 404);
    }

    // Alles andere liefern die Static Assets (web/)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
