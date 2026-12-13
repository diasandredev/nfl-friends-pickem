import { betterAuth } from 'better-auth';
import { D1Dialect } from 'kysely-d1';
import type { Env, SessionUser } from './types.ts';

export const DEV_SESSION_COOKIE = 'nfl_dev_session';

export function isGoogleConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function isDevAuthBypassEnabled(env: Env, request: Request): boolean {
  if (env.DEV_AUTH_BYPASS !== 'true') return false;
  const url = new URL(request.url);
  if (url.protocol !== 'http:') return false;
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function createAuth(env: Env, request: Request) {
  const reqUrl = new URL(request.url);
  const requestOrigin = reqUrl.origin;
  const isHttps = reqUrl.protocol === 'https:';
  const configuredUrl = env.BETTER_AUTH_URL?.replace(/\/+$/, '');
  const isPreviewHost = isHttps && reqUrl.hostname.includes('-nfl-friends-pickem.');
  const baseURL = isPreviewHost ? requestOrigin : configuredUrl || requestOrigin;
  const trustedOrigins = Array.from(
    new Set([requestOrigin, baseURL, ...(configuredUrl ? [configuredUrl] : [])]),
  );

  if (isHttps && (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)) {
    throw new Error('BETTER_AUTH_SECRET must be configured with at least 32 characters in production');
  }

  return betterAuth({
    database: {
      dialect: new D1Dialect({ database: env.DB }),
      type: 'sqlite',
    },
    secret: env.BETTER_AUTH_SECRET || 'dev-only-insecure-secret-change-in-production',
    baseURL,
    trustedOrigins,
    user: {
      modelName: 'users',
      fields: {
        image: 'avatar_url',
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
    },
    emailAndPassword: {
      enabled: false,
    },
    ...(isGoogleConfigured(env)
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID!,
              clientSecret: env.GOOGLE_CLIENT_SECRET!,
            },
          },
        }
      : {}),
    advanced: {
      useSecureCookies: isHttps,
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
  });
}

export async function getSessionUser(request: Request, env: Env): Promise<SessionUser | null> {
  const auth = createAuth(env, request);
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (session?.user) {
      return {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        avatar_url: session.user.image ?? null,
      };
    }
  } catch (err) {
    console.warn('Better Auth getSession warning:', err);
  }

  // Local-only dev bypass session lookup
  if (isDevAuthBypassEnabled(env, request)) {
    const cookies = parseCookies(request.headers.get('Cookie'));
    const token = cookies[DEV_SESSION_COOKIE];
    if (token) {
      const nowIso = new Date().toISOString();
      const row = await env.DB.prepare(
        `SELECT u.id, u.email, u.name, u.avatar_url
         FROM session s
         JOIN users u ON u.id = s.userId
         WHERE s.token = ? AND s.expiresAt > ?
         LIMIT 1`,
      )
        .bind(token, nowIso)
        .first<{ id: string; email: string; name: string; avatar_url: string | null }>();

      if (row) {
        return row;
      }
    }
  }

  return null;
}

export async function createDevSession(
  env: Env,
  email: string,
  name: string,
): Promise<{ user: SessionUser; cookieHeader: string }> {
  const nowIso = new Date().toISOString();
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim() || normalizedEmail.split('@')[0] || 'Player';

  let userRow = await env.DB.prepare(
    'SELECT id, email, name, avatar_url FROM users WHERE email = ? LIMIT 1',
  )
    .bind(normalizedEmail)
    .first<SessionUser>();

  if (!userRow) {
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO users (id, email, name, avatar_url, emailVerified, createdAt, updatedAt)
       VALUES (?, ?, ?, NULL, 1, ?, ?)`,
    )
      .bind(id, normalizedEmail, cleanName, nowIso, nowIso)
      .run();
    userRow = { id, email: normalizedEmail, name: cleanName, avatar_url: null };
  } else if (userRow.name !== cleanName) {
    await env.DB.prepare('UPDATE users SET name = ?, updatedAt = ? WHERE id = ?')
      .bind(cleanName, nowIso, userRow.id)
      .run();
    userRow = { ...userRow, name: cleanName };
  }

  const tokenBytes = crypto.getRandomValues(new Uint8Array(24));
  const token = [...tokenBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, ipAddress, userAgent, userId)
     VALUES (?, ?, ?, ?, ?, '127.0.0.1', 'dev-bypass', ?)`,
  )
    .bind(crypto.randomUUID(), expiresAt, token, nowIso, nowIso, userRow.id)
    .run();

  const cookieHeader = `${DEV_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`;
  return { user: userRow, cookieHeader };
}

export async function clearDevSession(request: Request, env: Env): Promise<string> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[DEV_SESSION_COOKIE];
  if (token) {
    await env.DB.prepare('DELETE FROM session WHERE token = ?').bind(token).run();
  }
  return `${DEV_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function cleanupExpiredAuth(db: D1Database): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM session WHERE expiresAt <= ?').bind(nowIso),
    db.prepare('DELETE FROM verification WHERE expiresAt <= ?').bind(nowIso),
  ]);
}
