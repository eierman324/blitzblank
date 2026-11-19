export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  HASH_PEPPER: string;
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return json({ ok: true, app: 'blitzblank' });
    }

    if (url.pathname === '/api/toilets' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT t.slug, t.name, t.location, t.gender, t.status,
                (SELECT COUNT(*) FROM reports r WHERE r.toilet_id = t.id AND r.status = 'open') AS open_reports
         FROM toilets t
         ORDER BY t.location, t.gender`,
      ).all();
      return json({ toilets: results });
    }

    if (url.pathname.startsWith('/api/')) {
      return json({ error: 'not_found' }, 404);
    }

    // Alles andere liefern die Static Assets (web/)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
