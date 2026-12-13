import { Hono } from 'hono';
import {
  cleanupExpiredAuth,
  clearDevSession,
  createAuth,
  createDevSession,
  getSessionUser,
  isDevAuthBypassEnabled,
  isGoogleConfigured,
} from './auth.ts';
import { isAllowedOrigin } from './http.ts';
import { syncPoolsBatchFromEspn } from './espn.ts';
import type { PoolRow } from './routes/helpers.ts';
import { gamesRoutes } from './routes/games.ts';
import { poolsRoutes } from './routes/pools.ts';
import type { AppEnv, Env } from './types.ts';

export function createApp() {
  const app = new Hono<AppEnv>();

  // Security headers on all responses
  app.use('*', async (c, next) => {
    await next();
    const isHttps = new URL(c.req.url).protocol === 'https:';
    c.res.headers.set('X-Content-Type-Options', 'nosniff');
    c.res.headers.set('X-Frame-Options', 'DENY');
    c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isHttps) {
      c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  });

  // Health check
  app.get('/api/health', (c) => c.json({ ok: true }));

  // Auth provider capabilities
  app.get('/api/auth/providers', (c) => {
    return c.json({
      google: isGoogleConfigured(c.env),
      devBypass: isDevAuthBypassEnabled(c.env, c.req.raw),
    });
  });

  // Local-only dev bypass login (strictly disabled on HTTPS / non-localhost)
  app.post('/api/auth/dev-login', async (c) => {
    if (!isDevAuthBypassEnabled(c.env, c.req.raw)) {
      return c.json({ error: 'Dev auth bypass is disabled', code: 'FORBIDDEN' }, 403);
    }
    const body = (await c.req.json().catch(() => ({}))) as {
      email?: string;
      name?: string;
    };
    const email = body.email?.trim() || 'andre@dev.local';
    const name = body.name?.trim() || 'André (Dev)';
    const { user, cookieHeader } = await createDevSession(c.env, email, name);
    return c.json({ user }, 200, { 'Set-Cookie': cookieHeader });
  });

  app.post('/api/auth/dev-logout', async (c) => {
    const expiredCookie = await clearDevSession(c.req.raw, c.env);
    return c.json({ ok: true }, 200, { 'Set-Cookie': expiredCookie });
  });

  // Better Auth routes (/api/auth/*)
  app.all('/api/auth/*', async (c) => {
    const auth = createAuth(c.env, c.req.raw);
    const response = await auth.handler(c.req.raw);
    if (c.req.path === '/api/auth/sign-out') {
      const expiredCookie = await clearDevSession(c.req.raw, c.env);
      const headers = new Headers(response.headers);
      headers.append('Set-Cookie', expiredCookie);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
    return response;
  });

  // CSRF origin protection for mutating API routes
  app.use('/api/*', async (c, next) => {
    if (!isAllowedOrigin(c.req.raw, c.env.BETTER_AUTH_URL)) {
      return c.json({ error: 'Origin not allowed', code: 'FORBIDDEN_ORIGIN' }, 403);
    }
    await next();
  });

  // Authenticated app routes middleware
  app.use('/api/me', async (c, next) => {
    const user = await getSessionUser(c.req.raw, c.env);
    if (!user) {
      return c.json({ error: 'Unauthorized', code: 'auth/unauthorized' }, 401);
    }
    c.set('user', user);
    await next();
  });

  app.use('/api/pools/*', async (c, next) => {
    const user = await getSessionUser(c.req.raw, c.env);
    if (!user) {
      return c.json({ error: 'Unauthorized', code: 'auth/unauthorized' }, 401);
    }
    c.set('user', user);
    await next();
  });

  app.use('/api/pools', async (c, next) => {
    const user = await getSessionUser(c.req.raw, c.env);
    if (!user) {
      return c.json({ error: 'Unauthorized', code: 'auth/unauthorized' }, 401);
    }
    c.set('user', user);
    await next();
  });

  app.get('/api/me', (c) => {
    return c.json({ user: c.get('user') });
  });

  app.route('/api/pools', poolsRoutes);
  app.route('/api/pools', gamesRoutes);

  app.all('/api/*', (c) => {
    return c.json({ error: 'Not found' }, 404);
  });

  // Static frontend assets (Vite SPA) when deployed with Workers Assets
  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.json({ error: 'Not found' }, 404);
  });

  app.onError((err, c) => {
    console.error('Unhandled API error:', err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        await cleanupExpiredAuth(env.DB);
        const { results: pools } = await env.DB.prepare('SELECT * FROM pools LIMIT 100').all<PoolRow>();
        await syncPoolsBatchFromEspn(env.DB, pools);
      })(),
    );
  },
};
