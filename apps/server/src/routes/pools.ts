import { Hono } from 'hono';
import {
  DEFAULT_SCORING_CONFIG,
  createPoolInputSchema,
  joinPoolInputSchema,
  updateMemberRoleInputSchema,
  updatePoolSettingsInputSchema,
  type PoolMemberDTO,
  type PoolRole,
  type PoolSummary,
} from '@nfl-pickem/shared';
import { generateInviteCode, hashPassword, verifyPassword } from '../crypto.ts';
import { syncPoolGamesFromEspn } from '../espn.ts';
import type { AppEnv } from '../types.ts';
import {
  buildGameDTO,
  buildLeaderboard,
  formatActivityLogDTO,
  getPoolMembership,
  insertActivityLog,
  parseScoringConfig,
  recalculatePoolScores,
  type ActivityLogRow,
  type GameRow,
  type PoolRow,
  type PredictionRow,
} from './helpers.ts';

export const poolsRoutes = new Hono<AppEnv>();

// GET /api/pools — List pools the authenticated user participates in
poolsRoutes.get('/', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;

  const { results: poolRows } = await db
    .prepare(
      `SELECT p.*, pm.role AS my_role
       FROM pools p
       JOIN pool_members pm ON pm.pool_id = p.id
       WHERE pm.user_id = ?
       ORDER BY p.created_at DESC`,
    )
    .bind(user.id)
    .all<PoolRow & { my_role: PoolRole }>();

  if (poolRows.length === 0) {
    return c.json({ pools: [] });
  }

  const summaries: PoolSummary[] = await Promise.all(
    poolRows.map(async (p) => {
      const [countsRow, memberRows, scoredPredRows] = await Promise.all([
        db
          .prepare(
            `SELECT
               (SELECT COUNT(*) FROM pool_members WHERE pool_id = ?) AS member_count,
               (SELECT COUNT(*) FROM games WHERE pool_id = ? AND status = 'OPEN') AS open_games_count,
               (SELECT COUNT(*) FROM games WHERE pool_id = ? AND status = 'FINISHED') AS finished_games_count`,
          )
          .bind(p.id, p.id, p.id)
          .first<{ member_count: number; open_games_count: number; finished_games_count: number }>(),
        db
          .prepare(
            `SELECT pm.user_id, u.name, u.email, u.avatar_url, pm.role, pm.joined_at
             FROM pool_members pm
             JOIN users u ON u.id = pm.user_id
             WHERE pm.pool_id = ?`,
          )
          .bind(p.id)
          .all<PoolMemberDTO>(),
        db
          .prepare('SELECT * FROM predictions WHERE pool_id = ? AND points_total IS NOT NULL')
          .bind(p.id)
          .all<PredictionRow>(),
      ]);

      const leaderboard = buildLeaderboard(memberRows.results, scoredPredRows.results);
      const myStanding = leaderboard.find((entry) => entry.user_id === user.id);

      return {
        id: p.id,
        name: p.name,
        description: p.description,
        season_year: p.season_year,
        competition_scope: p.competition_scope ?? 'PLAYOFFS',
        predictions_visibility_mode: p.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF',
        last_synced_at: p.last_synced_at ?? null,
        invite_code: p.invite_code,
        creator_id: p.creator_id,
        join_deadline: p.join_deadline,
        scoring_config: parseScoringConfig(p.scoring_config_json),
        role: p.my_role,
        member_count: countsRow?.member_count ?? memberRows.results.length,
        open_games_count: countsRow?.open_games_count ?? 0,
        finished_games_count: countsRow?.finished_games_count ?? 0,
        my_total_points: myStanding?.total_points ?? 0,
        my_rank: myStanding?.rank ?? null,
        created_at: p.created_at,
      };
    }),
  );

  return c.json({ pools: summaries });
});

// POST /api/pools — Create a new pool with password, deadline, scoring config, and seeded playoff games
poolsRoutes.post('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = createPoolInputSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos para criação do bolão.',
        code: 'INVALID_INPUT',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const input = parsed.data;
  const deadlineMs = Date.parse(input.join_deadline);
  if (Number.isNaN(deadlineMs)) {
    return c.json({ error: 'Data limite de entrada inválida.', code: 'INVALID_DEADLINE' }, 400);
  }

  const nowIso = new Date().toISOString();
  const joinDeadlineIso = new Date(deadlineMs).toISOString();
  const scoringConfig = { ...DEFAULT_SCORING_CONFIG, ...(input.scoring_config ?? {}) };
  const passwordHash = await hashPassword(input.join_password);
  const poolId = crypto.randomUUID();

  // Generate a collision-free invite code
  let inviteCode = generateInviteCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await c.env.DB.prepare('SELECT id FROM pools WHERE invite_code = ? LIMIT 1')
      .bind(inviteCode)
      .first();
    if (!existing) break;
    inviteCode = generateInviteCode();
  }

  const scoringConfigJson = JSON.stringify(scoringConfig);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO pools (
         id, name, description, season_year, competition_scope, predictions_visibility_mode,
         last_synced_at, invite_code, creator_id, join_password_hash, join_deadline,
         scoring_config_json, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      poolId,
      input.name,
      input.description ?? null,
      input.season_year,
      input.competition_scope,
      input.predictions_visibility_mode,
      inviteCode,
      user.id,
      passwordHash,
      joinDeadlineIso,
      scoringConfigJson,
      nowIso,
      nowIso,
    ),
    c.env.DB.prepare(
      `INSERT INTO pool_members (pool_id, user_id, role, joined_at)
       VALUES (?, ?, 'ADMIN', ?)`,
    ).bind(poolId, user.id, nowIso),
  ]);

  const createdPoolRow: PoolRow = {
    id: poolId,
    name: input.name,
    description: input.description ?? null,
    season_year: input.season_year,
    competition_scope: input.competition_scope,
    predictions_visibility_mode: input.predictions_visibility_mode,
    last_synced_at: null,
    invite_code: inviteCode,
    creator_id: user.id,
    join_password_hash: passwordHash,
    join_deadline: joinDeadlineIso,
    scoring_config_json: scoringConfigJson,
    created_at: nowIso,
    updated_at: nowIso,
  };

  let syncLastAt: string | null = null;
  try {
    const syncRes = await syncPoolGamesFromEspn(c.env.DB, createdPoolRow, { targeted: false });
    syncLastAt = syncRes.last_synced_at;
  } catch (err) {
    console.warn('Initial ESPN sync failed on pool creation:', err);
  }

  const counts = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM games WHERE pool_id = ? AND status = 'OPEN') AS open_games_count,
       (SELECT COUNT(*) FROM games WHERE pool_id = ? AND status = 'FINISHED') AS finished_games_count`,
  )
    .bind(poolId, poolId)
    .first<{ open_games_count: number; finished_games_count: number }>();

  return c.json(
    {
      pool: {
        id: poolId,
        name: input.name,
        description: input.description ?? null,
        season_year: input.season_year,
        competition_scope: input.competition_scope,
        predictions_visibility_mode: input.predictions_visibility_mode,
        last_synced_at: syncLastAt,
        invite_code: inviteCode,
        creator_id: user.id,
        join_deadline: joinDeadlineIso,
        scoring_config: scoringConfig,
        role: 'ADMIN' as PoolRole,
        member_count: 1,
        open_games_count: counts?.open_games_count ?? 0,
        finished_games_count: counts?.finished_games_count ?? 0,
        my_total_points: 0,
        my_rank: 1,
        created_at: nowIso,
      },
    },
    201,
  );
});

// POST /api/pools/join — Join an existing pool validating invite code, deadline, and password
poolsRoutes.post('/join', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = joinPoolInputSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Código de convite ou senha inválidos.',
        code: 'INVALID_INPUT',
      },
      400,
    );
  }

  const inviteCode = parsed.data.invite_code.trim().toUpperCase();
  const pool = await c.env.DB.prepare('SELECT * FROM pools WHERE invite_code = ? LIMIT 1')
    .bind(inviteCode)
    .first<PoolRow>();

  if (!pool) {
    return c.json({ error: 'Bolão não encontrado com esse código.', code: 'POOL_NOT_FOUND' }, 404);
  }

  const existingMember = await getPoolMembership(c.env.DB, pool.id, user.id);
  if (existingMember) {
    return c.json(
      {
        error: 'Você já participa deste bolão.',
        code: 'ALREADY_MEMBER',
        pool_id: pool.id,
      },
      409,
    );
  }

  const deadlineMs = Date.parse(pool.join_deadline);
  if (!Number.isNaN(deadlineMs) && Date.now() > deadlineMs) {
    return c.json(
      {
        error: 'O prazo limite para entrar neste bolão já encerrou.',
        code: 'JOIN_DEADLINE_PASSED',
      },
      403,
    );
  }

  const validPassword = await verifyPassword(parsed.data.join_password, pool.join_password_hash);
  if (!validPassword) {
    return c.json({ error: 'Senha do bolão incorreta.', code: 'INVALID_PASSWORD' }, 403);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO pool_members (pool_id, user_id, role, joined_at)
     VALUES (?, ?, 'MEMBER', ?)`,
  )
    .bind(pool.id, user.id, nowIso)
    .run();

  await insertActivityLog(c.env.DB, {
    pool_id: pool.id,
    actor_user_id: user.id,
    action: 'MEMBER_JOINED',
    created_at: nowIso,
  });

  return c.json(
    {
      pool_id: pool.id,
      name: pool.name,
      role: 'MEMBER' as PoolRole,
    },
    201,
  );
});

// GET /api/pools/:poolId — Full pool view with games, leaderboard, and anti-copy prediction privacy
poolsRoutes.get('/:poolId', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  let pool = await db.prepare('SELECT * FROM pools WHERE id = ? LIMIT 1').bind(poolId).first<PoolRow>();
  if (!pool) {
    return c.json({ error: 'Bolão não encontrado.', code: 'POOL_NOT_FOUND' }, 404);
  }

  // Auto-sync active/upcoming weeks if stale (> 6 hours)
  const syncAgeMs = pool.last_synced_at ? Date.now() - Date.parse(pool.last_synced_at) : Infinity;
  if (Number.isNaN(syncAgeMs) || syncAgeMs > 6 * 60 * 60 * 1000) {
    try {
      const syncRes = await syncPoolGamesFromEspn(db, pool, { targeted: true });
      pool = { ...pool, last_synced_at: syncRes.last_synced_at };
    } catch (err) {
      console.warn('Background ESPN sync warning:', err);
    }
  }

  const [membersRes, gamesRes, predsRes] = await Promise.all([
    db
      .prepare(
        `SELECT pm.user_id, u.name, u.email, u.avatar_url, pm.role, pm.joined_at
         FROM pool_members pm
         JOIN users u ON u.id = pm.user_id
         WHERE pm.pool_id = ?
         ORDER BY pm.joined_at ASC`,
      )
      .bind(poolId)
      .all<PoolMemberDTO>(),
    db
      .prepare('SELECT * FROM games WHERE pool_id = ? ORDER BY round_order ASC')
      .bind(poolId)
      .all<GameRow>(),
    db
      .prepare('SELECT * FROM predictions WHERE pool_id = ?')
      .bind(poolId)
      .all<PredictionRow>(),
  ]);

  const members = membersRes.results;
  const memberMap = new Map<string, PoolMemberDTO>(members.map((m) => [m.user_id, m]));
  const predsByGame = new Map<string, PredictionRow[]>();
  for (const pred of predsRes.results) {
    const list = predsByGame.get(pred.game_id) ?? [];
    list.push(pred);
    predsByGame.set(pred.game_id, list);
  }

  const nowMs = Date.now();
  const visibilityMode = pool.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF';
  const games = gamesRes.results.map((game) =>
    buildGameDTO(game, predsByGame.get(game.id) ?? [], user.id, memberMap, nowMs, visibilityMode),
  );

  const leaderboard = buildLeaderboard(members, predsRes.results);
  const myStanding = leaderboard.find((e) => e.user_id === user.id);

  const poolSummary: PoolSummary = {
    id: pool.id,
    name: pool.name,
    description: pool.description,
    season_year: pool.season_year,
    competition_scope: pool.competition_scope ?? 'PLAYOFFS',
    predictions_visibility_mode: visibilityMode,
    last_synced_at: pool.last_synced_at ?? null,
    invite_code: pool.invite_code,
    creator_id: pool.creator_id,
    join_deadline: pool.join_deadline,
    scoring_config: parseScoringConfig(pool.scoring_config_json),
    role: membership.role,
    member_count: members.length,
    open_games_count: games.filter((g) => g.status === 'OPEN').length,
    finished_games_count: games.filter((g) => g.status === 'FINISHED').length,
    my_total_points: myStanding?.total_points ?? 0,
    my_rank: myStanding?.rank ?? null,
    created_at: pool.created_at,
  };

  return c.json({
    pool: poolSummary,
    members,
    games,
    leaderboard,
  });
});

// GET /api/pools/:poolId/leaderboard — Standings for the pool (supports ?round= & ?week= filters)
poolsRoutes.get('/:poolId/leaderboard', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const roundParam = c.req.query('round');
  const weekParam = c.req.query('week');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  let predQuery =
    'SELECT p.* FROM predictions p JOIN games g ON g.id = p.game_id WHERE p.pool_id = ? AND p.points_total IS NOT NULL';
  const bindings: unknown[] = [poolId];

  if (roundParam) {
    predQuery += ' AND g.round = ?';
    bindings.push(roundParam);
  }
  if (weekParam !== undefined && weekParam !== '') {
    const weekNum = Number.parseInt(weekParam, 10);
    if (!Number.isNaN(weekNum)) {
      predQuery += ' AND g.week_number = ?';
      bindings.push(weekNum);
    }
  }

  const [membersRes, predsRes] = await Promise.all([
    db
      .prepare(
        `SELECT pm.user_id, u.name, u.email, u.avatar_url, pm.role, pm.joined_at
         FROM pool_members pm
         JOIN users u ON u.id = pm.user_id
         WHERE pm.pool_id = ?`,
      )
      .bind(poolId)
      .all<PoolMemberDTO>(),
    db
      .prepare(predQuery)
      .bind(...bindings)
      .all<PredictionRow>(),
  ]);

  return c.json({
    leaderboard: buildLeaderboard(membersRes.results, predsRes.results),
  });
});

// POST /api/pools/:poolId/sync — Commissioner triggers manual NFL schedule & score sync from ESPN
poolsRoutes.post('/:poolId/sync', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership || membership.role !== 'ADMIN') {
    return c.json(
      {
        error: 'Apenas o comissário do bolão pode sincronizar manualmente com a ESPN.',
        code: 'FORBIDDEN',
      },
      403,
    );
  }

  const pool = await db.prepare('SELECT * FROM pools WHERE id = ? LIMIT 1').bind(poolId).first<PoolRow>();
  if (!pool) {
    return c.json({ error: 'Bolão não encontrado.', code: 'POOL_NOT_FOUND' }, 404);
  }

  try {
    const res = await syncPoolGamesFromEspn(db, pool, { targeted: false });
    return c.json(res);
  } catch (err) {
    console.error('Manual ESPN sync error:', err);
    return c.json(
      { error: 'Não foi possível sincronizar com a ESPN no momento.', code: 'ESPN_SYNC_FAILED' },
      502,
    );
  }
});

// PATCH /api/pools/:poolId — Admin updates pool settings, deadline, password, visibility, or scoring config
poolsRoutes.patch('/:poolId', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership || membership.role !== 'ADMIN') {
    return c.json(
      { error: 'Apenas o comissário do bolão pode alterar as configurações.', code: 'FORBIDDEN' },
      403,
    );
  }

  const pool = await db.prepare('SELECT * FROM pools WHERE id = ? LIMIT 1').bind(poolId).first<PoolRow>();
  if (!pool) {
    return c.json({ error: 'Bolão não encontrado.', code: 'POOL_NOT_FOUND' }, 404);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = updatePoolSettingsInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Configuração inválida.',
        code: 'INVALID_INPUT',
      },
      400,
    );
  }

  const input = parsed.data;
  const nextName = input.name ?? pool.name;
  const nextDescription =
    input.description !== undefined ? input.description : pool.description;
  const nextVisibility =
    input.predictions_visibility_mode ?? pool.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF';

  let nextDeadline = pool.join_deadline;
  if (input.join_deadline !== undefined) {
    const ms = Date.parse(input.join_deadline);
    if (Number.isNaN(ms)) {
      return c.json({ error: 'Data limite de entrada inválida.', code: 'INVALID_DEADLINE' }, 400);
    }
    nextDeadline = new Date(ms).toISOString();
  }

  let nextPasswordHash = pool.join_password_hash;
  if (input.join_password !== undefined) {
    nextPasswordHash = await hashPassword(input.join_password);
  }

  const currentConfig = parseScoringConfig(pool.scoring_config_json);
  const nextConfig = input.scoring_config ?? currentConfig;
  const scoringChanged =
    input.scoring_config !== undefined &&
    JSON.stringify(nextConfig) !== JSON.stringify(currentConfig);

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `UPDATE pools
       SET name = ?,
           description = ?,
           join_deadline = ?,
           join_password_hash = ?,
           predictions_visibility_mode = ?,
           scoring_config_json = ?,
           updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      nextName,
      nextDescription,
      nextDeadline,
      nextPasswordHash,
      nextVisibility,
      JSON.stringify(nextConfig),
      nowIso,
      poolId,
    )
    .run();

  let recalculatedGames = 0;
  if (scoringChanged) {
    recalculatedGames = await recalculatePoolScores(db, poolId, nextConfig);
  }

  await insertActivityLog(db, {
    pool_id: poolId,
    actor_user_id: user.id,
    action: 'POOL_SETTINGS_UPDATED',
    metadata: { scoring_changed: scoringChanged },
    created_at: nowIso,
  });

  return c.json({
    name: nextName,
    description: nextDescription,
    join_deadline: nextDeadline,
    predictions_visibility_mode: nextVisibility,
    scoring_config: nextConfig,
    recalculated_games: recalculatedGames,
  });
});

// DELETE /api/pools/:poolId — Admin permanently deletes the pool
poolsRoutes.delete('/:poolId', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership || membership.role !== 'ADMIN') {
    return c.json(
      { error: 'Apenas o comissário do bolão pode excluir o bolão.', code: 'FORBIDDEN' },
      403,
    );
  }

  await db.prepare('DELETE FROM pools WHERE id = ?').bind(poolId).run();
  return c.json({ deleted: true, pool_id: poolId });
});

// PATCH /api/pools/:poolId/members/:userId — Admin promotes/demotes a member
poolsRoutes.patch('/:poolId/members/:userId', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const targetUserId = c.req.param('userId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership || membership.role !== 'ADMIN') {
    return c.json(
      { error: 'Apenas o comissário pode alterar papéis de membros.', code: 'FORBIDDEN' },
      403,
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = updateMemberRoleInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Papel inválido.', code: 'INVALID_INPUT' }, 400);
  }

  const target = await getPoolMembership(db, poolId, targetUserId);
  if (!target) {
    return c.json({ error: 'Participante não encontrado no bolão.', code: 'NOT_FOUND' }, 404);
  }

  if (target.role === 'ADMIN' && parsed.data.role === 'MEMBER') {
    const adminsRow = await db
      .prepare("SELECT COUNT(*) AS cnt FROM pool_members WHERE pool_id = ? AND role = 'ADMIN'")
      .bind(poolId)
      .first<{ cnt: number }>();
    if ((adminsRow?.cnt ?? 0) <= 1) {
      return c.json(
        {
          error: 'O bolão precisa ter pelo menos um Comissário (Admin).',
          code: 'LAST_ADMIN',
        },
        409,
      );
    }
  }

  const targetUser = await db
    .prepare('SELECT name FROM users WHERE id = ? LIMIT 1')
    .bind(targetUserId)
    .first<{ name: string }>();

  await db
    .prepare('UPDATE pool_members SET role = ? WHERE pool_id = ? AND user_id = ?')
    .bind(parsed.data.role, poolId, targetUserId)
    .run();

  await insertActivityLog(db, {
    pool_id: poolId,
    actor_user_id: user.id,
    action: 'MEMBER_ROLE_UPDATED',
    metadata: { role: parsed.data.role, target_name: targetUser?.name ?? 'Membro' },
  });

  return c.json({ user_id: targetUserId, role: parsed.data.role });
});

// DELETE /api/pools/:poolId/members/:userId — Leave pool ('me' or self) or Admin removes member
poolsRoutes.delete('/:poolId/members/:userId', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const rawTarget = c.req.param('userId');
  const targetUserId = rawTarget === 'me' ? user.id : rawTarget;
  const db = c.env.DB;

  const actor = await getPoolMembership(db, poolId, user.id);
  if (!actor) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  const isSelf = targetUserId === user.id;
  if (!isSelf && actor.role !== 'ADMIN') {
    return c.json(
      { error: 'Apenas o comissário pode remover outros participantes.', code: 'FORBIDDEN' },
      403,
    );
  }

  const target = isSelf ? actor : await getPoolMembership(db, poolId, targetUserId);
  if (!target) {
    return c.json({ error: 'Participante não encontrado.', code: 'NOT_FOUND' }, 404);
  }

  if (target.role === 'ADMIN') {
    const adminsRow = await db
      .prepare("SELECT COUNT(*) AS cnt FROM pool_members WHERE pool_id = ? AND role = 'ADMIN'")
      .bind(poolId)
      .first<{ cnt: number }>();
    if ((adminsRow?.cnt ?? 0) <= 1) {
      return c.json(
        {
          error:
            'Você é o único Comissário do bolão. Promova outro membro ou exclua o bolão nas configurações.',
          code: 'LAST_ADMIN',
        },
        409,
      );
    }
  }

  const targetUser = isSelf
    ? null
    : await db
        .prepare('SELECT name FROM users WHERE id = ? LIMIT 1')
        .bind(targetUserId)
        .first<{ name: string }>();

  await db.batch([
    db
      .prepare('DELETE FROM predictions WHERE pool_id = ? AND user_id = ?')
      .bind(poolId, targetUserId),
    db
      .prepare('DELETE FROM pool_members WHERE pool_id = ? AND user_id = ?')
      .bind(poolId, targetUserId),
  ]);

  await insertActivityLog(db, {
    pool_id: poolId,
    actor_user_id: user.id,
    action: isSelf ? 'MEMBER_LEFT' : 'MEMBER_REMOVED',
    metadata: isSelf ? undefined : { target_name: targetUser?.name ?? 'Participante' },
  });

  return c.json({ removed: true, user_id: targetUserId });
});

// GET /api/pools/:poolId/logs — Transparent activity log (prediction scores masked until revealed)
poolsRoutes.get('/:poolId/logs', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const rawLimit = Number.parseInt(c.req.query('limit') ?? '60', 10);
  const limit = Number.isNaN(rawLimit) ? 60 : Math.max(1, Math.min(100, rawLimit));
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  const [poolRow, gamesRes, logsRes] = await Promise.all([
    db
      .prepare('SELECT predictions_visibility_mode FROM pools WHERE id = ? LIMIT 1')
      .bind(poolId)
      .first<Pick<PoolRow, 'predictions_visibility_mode'>>(),
    db
      .prepare(
        `SELECT id, status, kickoff_at, predictions_revealed, away_team, home_team, label
         FROM games
         WHERE pool_id = ?`,
      )
      .bind(poolId)
      .all<
        Pick<
          GameRow,
          'id' | 'status' | 'kickoff_at' | 'predictions_revealed' | 'away_team' | 'home_team' | 'label'
        >
      >(),
    db
      .prepare(
        `SELECT l.id, l.pool_id, l.actor_user_id, u.name AS actor_name, u.avatar_url AS actor_avatar_url,
                l.game_id, l.action, l.metadata_json, l.created_at
         FROM pool_activity_logs l
         JOIN users u ON u.id = l.actor_user_id
         WHERE l.pool_id = ?
         ORDER BY l.created_at DESC
         LIMIT ?`,
      )
      .bind(poolId, limit)
      .all<ActivityLogRow>(),
  ]);

  const gamesMap = new Map(gamesRes.results.map((g) => [g.id, g]));
  const visibilityMode = poolRow?.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF';
  const nowMs = Date.now();

  const logs = logsRes.results.map((row) =>
    formatActivityLogDTO(row, user.id, gamesMap, visibilityMode, nowMs),
  );

  return c.json({ logs });
});
