import { Hono } from 'hono';
import {
  batchSavePredictionsInputSchema,
  calculateGamePoints,
  finishGameInputSchema,
  savePredictionInputSchema,
  updateGameInputSchema,
  type PoolMemberDTO,
} from '@nfl-pickem/shared';
import type { AppEnv } from '../types.ts';
import {
  buildGameDTO,
  getPoolMembership,
  insertActivityLog,
  parseScoringConfig,
  prepareActivityLogStatement,
  type GameRow,
  type PoolRow,
  type PredictionRow,
} from './helpers.ts';

export const gamesRoutes = new Hono<AppEnv>();

// PUT /api/pools/:poolId/games/:gameId/prediction — Create or update prediction before kickoff
gamesRoutes.put('/:poolId/games/:gameId/prediction', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const gameId = c.req.param('gameId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  const game = await db
    .prepare('SELECT * FROM games WHERE id = ? AND pool_id = ? LIMIT 1')
    .bind(gameId, poolId)
    .first<GameRow>();

  if (!game) {
    return c.json({ error: 'Jogo não encontrado neste bolão.', code: 'GAME_NOT_FOUND' }, 404);
  }

  if (game.status !== 'OPEN') {
    return c.json(
      {
        error: 'Este jogo não está aberto para palpites no momento.',
        code: 'GAME_NOT_OPEN',
      },
      409,
    );
  }

  const kickoffMs = game.kickoff_at ? Date.parse(game.kickoff_at) : NaN;
  if (Number.isNaN(kickoffMs) || Date.now() >= kickoffMs) {
    return c.json(
      {
        error: 'O horário de kickoff já começou. Palpites estão travados.',
        code: 'KICKOFF_PASSED',
      },
      409,
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = savePredictionInputSchema.safeParse(body);
  if (!parsed.success) {
    const isTie = parsed.error.issues.some((i) => i.message.includes('empate'));
    return c.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Placar inválido.',
        code: isTie ? 'TIE_NOT_ALLOWED' : 'INVALID_INPUT',
      },
      400,
    );
  }

  const existingPred = await db
    .prepare('SELECT id FROM predictions WHERE pool_id = ? AND game_id = ? AND user_id = ? LIMIT 1')
    .bind(poolId, gameId, user.id)
    .first<{ id: string }>();

  const nowIso = new Date().toISOString();
  const predictionId = crypto.randomUUID();
  const matchup =
    game.away_team && game.home_team ? `${game.away_team} @ ${game.home_team}` : game.label;

  await db.batch([
    db
      .prepare(
        `INSERT INTO predictions (
           id, pool_id, game_id, user_id,
           predicted_home_score, predicted_away_score,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(pool_id, game_id, user_id) DO UPDATE SET
           predicted_home_score = excluded.predicted_home_score,
           predicted_away_score = excluded.predicted_away_score,
           updated_at = excluded.updated_at`,
      )
      .bind(
        predictionId,
        poolId,
        gameId,
        user.id,
        parsed.data.predicted_home_score,
        parsed.data.predicted_away_score,
        nowIso,
        nowIso,
      ),
    prepareActivityLogStatement(db, {
      pool_id: poolId,
      actor_user_id: user.id,
      game_id: gameId,
      action: existingPred ? 'PREDICTION_UPDATED' : 'PREDICTION_SAVED',
      metadata: {
        matchup,
        away_team: game.away_team,
        home_team: game.home_team,
        predicted_away_score: parsed.data.predicted_away_score,
        predicted_home_score: parsed.data.predicted_home_score,
      },
      created_at: nowIso,
    }),
  ]);

  const saved = await db
    .prepare('SELECT * FROM predictions WHERE pool_id = ? AND game_id = ? AND user_id = ? LIMIT 1')
    .bind(poolId, gameId, user.id)
    .first<PredictionRow>();

  return c.json({ prediction: saved });
});

// PUT /api/pools/:poolId/predictions/batch — Save multiple open predictions atomically
gamesRoutes.put('/:poolId/predictions/batch', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = batchSavePredictionsInputSchema.safeParse(body);
  if (!parsed.success) {
    const isTie = parsed.error.issues.some((i) => i.message.includes('Empates'));
    return c.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos no lote de palpites.',
        code: isTie ? 'TIE_NOT_ALLOWED' : 'INVALID_INPUT',
      },
      400,
    );
  }

  const [poolGamesRes, existingPredsRes] = await Promise.all([
    db
      .prepare('SELECT id, label, away_team, home_team, status, kickoff_at FROM games WHERE pool_id = ?')
      .bind(poolId)
      .all<Pick<GameRow, 'id' | 'label' | 'away_team' | 'home_team' | 'status' | 'kickoff_at'>>(),
    db
      .prepare('SELECT game_id FROM predictions WHERE pool_id = ? AND user_id = ?')
      .bind(poolId, user.id)
      .all<{ game_id: string }>(),
  ]);

  const gameMap = new Map(poolGamesRes.results.map((g) => [g.id, g]));
  const existingGameIds = new Set(existingPredsRes.results.map((p) => p.game_id));
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const statements: D1PreparedStatement[] = [];

  for (const item of parsed.data.predictions) {
    const game = gameMap.get(item.game_id);
    if (!game) {
      return c.json(
        { error: `Jogo ${item.game_id} não encontrado neste bolão.`, code: 'GAME_NOT_FOUND' },
        404,
      );
    }
    const kickoffMs = game.kickoff_at ? Date.parse(game.kickoff_at) : NaN;
    if (game.status !== 'OPEN' || Number.isNaN(kickoffMs) || nowMs >= kickoffMs) {
      return c.json(
        {
          error: `O jogo "${game.label}" já iniciou ou está travado para palpites.`,
          code: 'KICKOFF_PASSED',
        },
        409,
      );
    }

    const matchup =
      game.away_team && game.home_team ? `${game.away_team} @ ${game.home_team}` : game.label;

    statements.push(
      db
        .prepare(
          `INSERT INTO predictions (
             id, pool_id, game_id, user_id,
             predicted_home_score, predicted_away_score,
             created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(pool_id, game_id, user_id) DO UPDATE SET
             predicted_home_score = excluded.predicted_home_score,
             predicted_away_score = excluded.predicted_away_score,
             updated_at = excluded.updated_at`,
        )
        .bind(
          crypto.randomUUID(),
          poolId,
          item.game_id,
          user.id,
          item.predicted_home_score,
          item.predicted_away_score,
          nowIso,
          nowIso,
        ),
      prepareActivityLogStatement(db, {
        pool_id: poolId,
        actor_user_id: user.id,
        game_id: item.game_id,
        action: existingGameIds.has(item.game_id) ? 'PREDICTION_UPDATED' : 'PREDICTION_SAVED',
        metadata: {
          matchup,
          away_team: game.away_team,
          home_team: game.home_team,
          predicted_away_score: item.predicted_away_score,
          predicted_home_score: item.predicted_home_score,
        },
        created_at: nowIso,
      }),
    );
  }

  await db.batch(statements);
  return c.json({ saved_count: parsed.data.predictions.length });
});

// GET /api/pools/:poolId/games/:gameId/predictions — Anti-copy prediction visibility
gamesRoutes.get('/:poolId/games/:gameId/predictions', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const gameId = c.req.param('gameId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership) {
    return c.json({ error: 'Você não é membro deste bolão.', code: 'FORBIDDEN' }, 403);
  }

  const game = await db
    .prepare('SELECT * FROM games WHERE id = ? AND pool_id = ? LIMIT 1')
    .bind(gameId, poolId)
    .first<GameRow>();

  if (!game) {
    return c.json({ error: 'Jogo não encontrado.', code: 'GAME_NOT_FOUND' }, 404);
  }

  const [poolRow, membersRes, predsRes] = await Promise.all([
    db
      .prepare('SELECT predictions_visibility_mode FROM pools WHERE id = ? LIMIT 1')
      .bind(poolId)
      .first<Pick<PoolRow, 'predictions_visibility_mode'>>(),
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
      .prepare('SELECT * FROM predictions WHERE pool_id = ? AND game_id = ?')
      .bind(poolId, gameId)
      .all<PredictionRow>(),
  ]);

  const memberMap = new Map<string, PoolMemberDTO>(membersRes.results.map((m) => [m.user_id, m]));
  const visibilityMode = poolRow?.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF';
  const gameDto = buildGameDTO(game, predsRes.results, user.id, memberMap, Date.now(), visibilityMode);

  return c.json({
    has_started: gameDto.has_started,
    is_revealed: gameDto.is_revealed,
    predictions_revealed: gameDto.predictions_revealed,
    can_predict: gameDto.can_predict,
    my_prediction: gameDto.my_prediction,
    submitted_count: gameDto.submitted_count,
    submitted_user_ids: gameDto.submitted_user_ids,
    predictions: gameDto.revealed_predictions,
  });
});

// PATCH /api/pools/:poolId/games/:gameId — Admin updates matchup teams, kickoff time, or status
gamesRoutes.patch('/:poolId/games/:gameId', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const gameId = c.req.param('gameId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership || membership.role !== 'ADMIN') {
    return c.json({ error: 'Apenas o criador/admin do bolão pode editar jogos.', code: 'FORBIDDEN' }, 403);
  }

  const game = await db
    .prepare('SELECT * FROM games WHERE id = ? AND pool_id = ? LIMIT 1')
    .bind(gameId, poolId)
    .first<GameRow>();

  if (!game) {
    return c.json({ error: 'Jogo não encontrado.', code: 'GAME_NOT_FOUND' }, 404);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = updateGameInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        code: 'INVALID_INPUT',
      },
      400,
    );
  }

  const input = parsed.data;
  const nextLabel = input.label ?? game.label;
  const nextHomeTeam =
    input.home_team !== undefined ? (input.home_team ? input.home_team.toUpperCase() : null) : game.home_team;
  const nextAwayTeam =
    input.away_team !== undefined ? (input.away_team ? input.away_team.toUpperCase() : null) : game.away_team;
  const nextHomeSeed = input.home_seed !== undefined ? input.home_seed : game.home_seed;
  const nextAwaySeed = input.away_seed !== undefined ? input.away_seed : game.away_seed;

  let nextKickoff = game.kickoff_at;
  if (input.kickoff_at !== undefined) {
    if (input.kickoff_at === null || input.kickoff_at === '') {
      nextKickoff = null;
    } else {
      const ms = Date.parse(input.kickoff_at);
      if (Number.isNaN(ms)) {
        return c.json({ error: 'Data/hora de kickoff inválida.', code: 'INVALID_KICKOFF' }, 400);
      }
      nextKickoff = new Date(ms).toISOString();
    }
  }

  const nextStatus = input.status ?? game.status;
  if (nextStatus === 'OPEN') {
    if (!nextHomeTeam || !nextAwayTeam || nextHomeTeam === nextAwayTeam || !nextKickoff) {
      return c.json(
        {
          error: 'Para liberar o jogo (OPEN), defina dois times distintos e o horário de kickoff.',
          code: 'INVALID_OPEN_GAME',
        },
        400,
      );
    }
  }

  const nextPredictionsRevealed =
    input.predictions_revealed === undefined
      ? game.predictions_revealed
      : input.predictions_revealed === null
        ? null
        : input.predictions_revealed
          ? 1
          : 0;

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `UPDATE games
       SET label = ?, home_team = ?, away_team = ?, home_seed = ?, away_seed = ?,
           kickoff_at = ?, status = ?, predictions_revealed = ?, updated_at = ?,
           actual_home_score = CASE WHEN ? != 'FINISHED' THEN NULL ELSE actual_home_score END,
           actual_away_score = CASE WHEN ? != 'FINISHED' THEN NULL ELSE actual_away_score END
       WHERE id = ? AND pool_id = ?`,
    )
    .bind(
      nextLabel,
      nextHomeTeam,
      nextAwayTeam,
      nextHomeSeed,
      nextAwaySeed,
      nextKickoff,
      nextStatus,
      nextPredictionsRevealed,
      nowIso,
      nextStatus,
      nextStatus,
      gameId,
      poolId,
    )
    .run();

  const updated = await db
    .prepare('SELECT * FROM games WHERE id = ? AND pool_id = ? LIMIT 1')
    .bind(gameId, poolId)
    .first<GameRow>();

  const matchup =
    nextAwayTeam && nextHomeTeam ? `${nextAwayTeam} @ ${nextHomeTeam}` : nextLabel;
  const logAction =
    input.predictions_revealed === true
      ? 'GAME_REVEALED'
      : input.predictions_revealed === false
        ? 'GAME_HIDDEN'
        : 'GAME_UPDATED';

  await insertActivityLog(db, {
    pool_id: poolId,
    actor_user_id: user.id,
    game_id: gameId,
    action: logAction,
    metadata: { matchup },
    created_at: nowIso,
  });

  return c.json({ game: updated });
});

// POST /api/pools/:poolId/games/:gameId/finish — Admin closes game and calculates scores atomically
gamesRoutes.post('/:poolId/games/:gameId/finish', async (c) => {
  const user = c.get('user');
  const poolId = c.req.param('poolId');
  const gameId = c.req.param('gameId');
  const db = c.env.DB;

  const membership = await getPoolMembership(db, poolId, user.id);
  if (!membership || membership.role !== 'ADMIN') {
    return c.json({ error: 'Apenas o criador/admin do bolão pode encerrar jogos.', code: 'FORBIDDEN' }, 403);
  }

  const [pool, game] = await Promise.all([
    db.prepare('SELECT * FROM pools WHERE id = ? LIMIT 1').bind(poolId).first<PoolRow>(),
    db.prepare('SELECT * FROM games WHERE id = ? AND pool_id = ? LIMIT 1').bind(gameId, poolId).first<GameRow>(),
  ]);

  if (!pool || !game) {
    return c.json({ error: 'Jogo ou bolão não encontrado.', code: 'NOT_FOUND' }, 404);
  }

  if (!game.home_team || !game.away_team) {
    return c.json(
      { error: 'Defina os times do confronto antes de encerrar o jogo.', code: 'TEAMS_REQUIRED' },
      400,
    );
  }

  const body = await c.req.json().catch(() => null);
  const rawHome = Number((body as Record<string, unknown> | null)?.actual_home_score);
  const rawAway = Number((body as Record<string, unknown> | null)?.actual_away_score);

  let actual_home_score: number;
  let actual_away_score: number;

  if (
    game.round === 'REGULAR_SEASON' &&
    Number.isInteger(rawHome) &&
    Number.isInteger(rawAway) &&
    rawHome >= 0 &&
    rawHome <= 150 &&
    rawAway >= 0 &&
    rawAway <= 150
  ) {
    actual_home_score = rawHome;
    actual_away_score = rawAway;
  } else {
    const parsed = finishGameInputSchema.safeParse(body);
    if (!parsed.success) {
      const isTie = parsed.error.issues.some((i) => i.message.includes('empatado'));
      return c.json(
        {
          error: parsed.error.issues[0]?.message ?? 'Placar final inválido.',
          code: isTie ? 'TIE_NOT_ALLOWED' : 'INVALID_INPUT',
        },
        400,
      );
    }
    actual_home_score = parsed.data.actual_home_score;
    actual_away_score = parsed.data.actual_away_score;
  }

  const scoringConfig = parseScoringConfig(pool.scoring_config_json);

  const { results: predictionRows } = await db
    .prepare('SELECT * FROM predictions WHERE pool_id = ? AND game_id = ?')
    .bind(poolId, gameId)
    .all<PredictionRow>();

  const scoringResults = calculateGamePoints(
    { actual_home_score, actual_away_score },
    predictionRows.map((p) => ({
      user_id: p.user_id,
      predicted_home_score: p.predicted_home_score,
      predicted_away_score: p.predicted_away_score,
    })),
    scoringConfig,
    { allowActualTie: game.round === 'REGULAR_SEASON', round: game.round },
  );

  const nowIso = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE games
         SET status = 'FINISHED',
             actual_home_score = ?,
             actual_away_score = ?,
             updated_at = ?
         WHERE id = ? AND pool_id = ?`,
      )
      .bind(actual_home_score, actual_away_score, nowIso, gameId, poolId),
  ];

  for (const res of scoringResults) {
    statements.push(
      db
        .prepare(
          `UPDATE predictions
           SET points_winner = ?,
               points_score_bonus = ?,
               points_total = ?,
               score_tier = ?,
               score_breakdown_json = ?,
               scored_at = ?,
               updated_at = ?
           WHERE pool_id = ? AND game_id = ? AND user_id = ?`,
        )
        .bind(
          res.points_winner,
          res.points_score_bonus,
          res.points_total,
          res.score_tier,
          JSON.stringify(res.reasons),
          nowIso,
          nowIso,
          poolId,
          gameId,
          res.user_id,
        ),
    );
  }

  statements.push(
    prepareActivityLogStatement(db, {
      pool_id: poolId,
      actor_user_id: user.id,
      game_id: gameId,
      action: 'GAME_FINISHED',
      metadata: {
        matchup: `${game.away_team} @ ${game.home_team}`,
        actual_away_score,
        actual_home_score,
      },
      created_at: nowIso,
    }),
  );

  await db.batch(statements);

  const updatedGame = await db
    .prepare('SELECT * FROM games WHERE id = ? AND pool_id = ? LIMIT 1')
    .bind(gameId, poolId)
    .first<GameRow>();

  return c.json({
    game: updatedGame,
    scoring_results: scoringResults,
  });
});
