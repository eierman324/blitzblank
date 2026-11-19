import type { Env } from './env';
import { runDailyCleanup } from './cron';
import { errorResponse, HttpError, json } from './lib/http';
import { Router } from './router';
import { registerAdminRoutes } from './routes/admin';
import { registerAuthRoutes } from './routes/auth';
import { registerCleaningRoutes } from './routes/cleanings';
import { registerMeRoutes } from './routes/me';
import { registerPhotoRoutes } from './routes/photos';
import { registerReportRoutes } from './routes/reports';
import { registerToiletRoutes } from './routes/toilets';
import { registerVisitRoutes } from './routes/visits';

const router = new Router();
registerAuthRoutes(router);
registerMeRoutes(router);
registerToiletRoutes(router);
registerReportRoutes(router);
registerCleaningRoutes(router);
registerVisitRoutes(router);
registerPhotoRoutes(router);
registerAdminRoutes(router);
router.get('/api/health', 'public', async () => json({ ok: true, app: 'blitzblank' }));

export default {
  async fetch(request, env, exec): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    try {
      const res = await router.handle(request, env, exec, url);
      return res ?? json({ error: 'not_found' }, 404);
    } catch (e) {
      if (e instanceof HttpError) return errorResponse(e);
      console.error('unhandled', e instanceof Error ? `${e.name}: ${e.message}` : 'unknown');
      return json({ error: 'internal' }, 500);
    }
  },

  async scheduled(_controller, env, exec): Promise<void> {
    exec.waitUntil(runDailyCleanup(env));
  },
} satisfies ExportedHandler<Env>;
