import { describe, expect, it } from 'vitest';
import { generateInviteCode, hashPassword, verifyPassword } from '../crypto.ts';
import { isAllowedOrigin } from '../http.ts';
import { createApp } from '../index.ts';
import type { Env } from '../types.ts';
import { buildGameDTO, formatActivityLogDTO } from './helpers.ts';

describe('crypto helpers', () => {
  it('hashes and verifies passwords with PBKDF2-SHA256', async () => {
    const hash = await hashPassword('superbowl-2026');
    expect(hash.startsWith('pbkdf2:')).toBe(true);
    expect(await verifyPassword('superbowl-2026', hash)).toBe(true);
    expect(await verifyPassword('wrong-pass', hash)).toBe(false);
    expect(await verifyPassword('superbowl-2026', 'invalid-format')).toBe(false);
  });

  it('generates readable NFL-XXXX invite codes', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^NFL-[A-Z2-9]{4}$/);
  });
});

describe('CSRF origin helper', () => {
  it('allows GET requests and same-origin POSTs, rejects cross-origin POSTs', () => {
    const getReq = new Request('http://localhost:8787/api/pools', { method: 'GET' });
    expect(isAllowedOrigin(getReq)).toBe(true);

    const sameOriginPost = new Request('http://localhost:8787/api/pools', {
      method: 'POST',
      headers: { Origin: 'http://localhost:8787' },
    });
    expect(isAllowedOrigin(sameOriginPost)).toBe(true);

    const allowedSitePost = new Request('http://127.0.0.1:8787/api/pools', {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(isAllowedOrigin(allowedSitePost, 'http://localhost:5173')).toBe(true);

    const evilPost = new Request('http://localhost:8787/api/pools', {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(isAllowedOrigin(evilPost, 'http://localhost:5173')).toBe(false);
  });
});

describe('anti-copy prediction visibility', () => {
  const members = new Map([
    ['u1', { user_id: 'u1', name: 'André', email: 'a@test.com', avatar_url: null, role: 'ADMIN' as const, joined_at: '2026-01-01T00:00:00.000Z' }],
    ['u2', { user_id: 'u2', name: 'Maria', email: 'm@test.com', avatar_url: null, role: 'MEMBER' as const, joined_at: '2026-01-01T00:00:00.000Z' }],
  ]);

  const futureKickoff = '2026-12-20T18:00:00.000Z';
  const beforeKickoffMs = Date.parse('2026-12-15T12:00:00.000Z');
  const afterKickoffMs = Date.parse('2026-12-20T18:05:00.000Z');

  const gameRow = {
    id: 'g1',
    pool_id: 'p1',
    external_game_id: null,
    round: 'WILD_CARD' as const,
    round_order: 1,
    season_type: 3 as const,
    week_number: 1,
    conference: 'AFC' as const,
    label: 'AFC Wild Card #1',
    home_team: 'BUF',
    away_team: 'DEN',
    home_seed: 2,
    away_seed: 7,
    kickoff_at: futureKickoff,
    status: 'OPEN' as const,
    actual_home_score: null,
    actual_away_score: null,
    predictions_revealed: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const preds = [
    {
      id: 'pr1',
      pool_id: 'p1',
      game_id: 'g1',
      user_id: 'u1',
      predicted_home_score: 27,
      predicted_away_score: 20,
      points_winner: null,
      points_score_bonus: null,
      points_total: null,
      score_tier: null,
      score_breakdown_json: null,
      scored_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'pr2',
      pool_id: 'p1',
      game_id: 'g1',
      user_id: 'u2',
      predicted_home_score: 31,
      predicted_away_score: 17,
      points_winner: null,
      points_score_bonus: null,
      points_total: null,
      score_tier: null,
      score_breakdown_json: null,
      scored_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('hides other users predictions before kickoff while keeping own prediction and count', () => {
    const dto = buildGameDTO(gameRow, preds, 'u1', members, beforeKickoffMs);
    expect(dto.is_revealed).toBe(false);
    expect(dto.can_predict).toBe(true);
    expect(dto.my_prediction?.predicted_home_score).toBe(27);
    expect(dto.submitted_count).toBe(2);
    expect(dto.revealed_predictions).toEqual([]);
  });

  it('reveals all predictions once kickoff has passed in AUTO_ON_KICKOFF mode', () => {
    const dto = buildGameDTO(gameRow, preds, 'u1', members, afterKickoffMs, 'AUTO_ON_KICKOFF');
    expect(dto.has_started).toBe(true);
    expect(dto.is_revealed).toBe(true);
    expect(dto.can_predict).toBe(false);
    expect(dto.revealed_predictions).toHaveLength(2);
  });

  it('respects MANUAL_BY_ADMIN and per-game predictions_revealed overrides', () => {
    // After kickoff in MANUAL_BY_ADMIN with predictions_revealed=null -> still hidden
    const hiddenManual = buildGameDTO(gameRow, preds, 'u1', members, afterKickoffMs, 'MANUAL_BY_ADMIN');
    expect(hiddenManual.has_started).toBe(true);
    expect(hiddenManual.is_revealed).toBe(false);
    expect(hiddenManual.revealed_predictions).toEqual([]);
    expect(hiddenManual.my_prediction?.predicted_home_score).toBe(27);

    // Admin reveals that specific game after kickoff -> now visible
    const revealedManual = buildGameDTO(
      { ...gameRow, predictions_revealed: 1 },
      preds,
      'u1',
      members,
      afterKickoffMs,
      'MANUAL_BY_ADMIN',
    );
    expect(revealedManual.is_revealed).toBe(true);
    expect(revealedManual.revealed_predictions).toHaveLength(2);

    // Even if predictions_revealed=1, never reveal before kickoff!
    const preKickoffOverride = buildGameDTO(
      { ...gameRow, predictions_revealed: 1 },
      preds,
      'u1',
      members,
      beforeKickoffMs,
      'AUTO_ON_KICKOFF',
    );
    expect(preKickoffOverride.has_started).toBe(false);
    expect(preKickoffOverride.is_revealed).toBe(false);
    expect(preKickoffOverride.revealed_predictions).toEqual([]);

    // In AUTO_ON_KICKOFF, admin can explicitly hide a specific game (predictions_revealed=0)
    const hiddenOverride = buildGameDTO(
      { ...gameRow, predictions_revealed: 0 },
      preds,
      'u1',
      members,
      afterKickoffMs,
      'AUTO_ON_KICKOFF',
    );
    expect(hiddenOverride.has_started).toBe(true);
    expect(hiddenOverride.is_revealed).toBe(false);
  });

  it('masks predicted scores in activity logs until revealed while allowing own score', () => {
    const gamesMap = new Map([[gameRow.id, gameRow]]);
    const logRow = {
      id: 'log-1',
      pool_id: 'p1',
      actor_user_id: 'u2',
      actor_name: 'Maria',
      actor_avatar_url: null,
      game_id: 'g1',
      action: 'PREDICTION_SAVED' as const,
      metadata_json: JSON.stringify({
        matchup: 'DEN @ BUF',
        away_team: 'DEN',
        home_team: 'BUF',
        predicted_away_score: 17,
        predicted_home_score: 31,
      }),
      created_at: '2026-12-15T12:00:00.000Z',
    };

    // Commissioner (u1) before kickoff cannot see Maria's predicted score
    const before = formatActivityLogDTO(logRow, 'u1', gamesMap, 'AUTO_ON_KICKOFF', beforeKickoffMs);
    expect(before.score_hidden).toBe(true);
    expect(before.summary).not.toContain('17');
    expect(before.summary).not.toContain('31');

    // Maria (u2) can always see her own log score
    const own = formatActivityLogDTO(logRow, 'u2', gamesMap, 'AUTO_ON_KICKOFF', beforeKickoffMs);
    expect(own.score_hidden).toBe(false);
    expect(own.summary).toContain('17 × 31');

    // After kickoff in AUTO_ON_KICKOFF, everyone sees Maria's score
    const after = formatActivityLogDTO(logRow, 'u1', gamesMap, 'AUTO_ON_KICKOFF', afterKickoffMs);
    expect(after.score_hidden).toBe(false);
    expect(after.summary).toContain('17 × 31');
  });
});

describe('Hono API routing & auth guards', () => {
  const mockEnv: Env = {
    DB: {} as D1Database,
    BETTER_AUTH_SECRET: 'test-secret-with-at-least-32-characters-1234',
    BETTER_AUTH_URL: 'http://localhost:5173',
    DEV_AUTH_BYPASS: 'true',
  };

  it('serves /api/health and /api/auth/providers', async () => {
    const app = createApp();
    const healthRes = await app.request('http://localhost:8787/api/health', {}, mockEnv);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true });

    const providersRes = await app.request('http://localhost:8787/api/auth/providers', {}, mockEnv);
    expect(providersRes.status).toBe(200);
    expect(await providersRes.json()).toEqual({ google: false, devBypass: true });
  });

  it('blocks /api/auth/dev-login on HTTPS', async () => {
    const app = createApp();
    const res = await app.request(
      'https://nfl-friends-pickem.workers.dev/api/auth/dev-login',
      { method: 'POST' },
      mockEnv,
    );
    expect(res.status).toBe(403);
  });

  it('rejects unauthenticated requests to /api/pools', async () => {
    const app = createApp();
    const res = await app.request('http://localhost:8787/api/pools', {}, mockEnv);
    expect(res.status).toBe(401);
  });
});
