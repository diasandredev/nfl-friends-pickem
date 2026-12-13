import {
  DEFAULT_SCORING_CONFIG,
  calculateGamePoints,
  scoringConfigSchema,
  type CompetitionScope,
  type GameDTO,
  type GameStatus,
  type LeaderboardEntryDTO,
  type PlayoffRound,
  type PoolActivityAction,
  type PoolActivityLogDTO,
  type PoolMemberDTO,
  type PoolRole,
  type PredictionDTO,
  type PredictionsVisibilityMode,
  type PublicPredictionDTO,
  type ScoreReason,
  type ScoreTier,
  type ScoringConfig,
} from '@nfl-pickem/shared';

export interface PoolRow {
  id: string;
  name: string;
  description: string | null;
  season_year: number;
  competition_scope: CompetitionScope;
  predictions_visibility_mode: PredictionsVisibilityMode;
  last_synced_at: string | null;
  invite_code: string;
  creator_id: string;
  join_password_hash: string;
  join_deadline: string;
  scoring_config_json: string;
  created_at: string;
  updated_at: string;
}

export interface GameRow {
  id: string;
  pool_id: string;
  external_game_id: string | null;
  round: PlayoffRound;
  round_order: number;
  season_type: 2 | 3;
  week_number: number;
  conference: 'AFC' | 'NFC' | 'NFL';
  label: string;
  home_team: string | null;
  away_team: string | null;
  home_seed: number | null;
  away_seed: number | null;
  kickoff_at: string | null;
  status: GameStatus;
  actual_home_score: number | null;
  actual_away_score: number | null;
  predictions_revealed: number | null;
  created_at: string;
  updated_at: string;
}

export interface PredictionRow {
  id: string;
  pool_id: string;
  game_id: string;
  user_id: string;
  predicted_home_score: number;
  predicted_away_score: number;
  points_winner: number | null;
  points_score_bonus: number | null;
  points_total: number | null;
  score_tier: ScoreTier | null;
  score_breakdown_json: string | null;
  scored_at: string | null;
  created_at: string;
  updated_at: string;
}

export function parseScoringConfig(jsonStr: string): ScoringConfig {
  try {
    const parsed = JSON.parse(jsonStr);
    return scoringConfigSchema.parse({ ...DEFAULT_SCORING_CONFIG, ...parsed });
  } catch {
    return { ...DEFAULT_SCORING_CONFIG };
  }
}

export function parseReasons(jsonStr: string | null): ScoreReason[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? (parsed as ScoreReason[]) : [];
  } catch {
    return [];
  }
}

export function hasGameStarted(
  game: Pick<GameRow, 'status' | 'kickoff_at'>,
  nowMs: number,
): boolean {
  if (game.status === 'IN_PROGRESS' || game.status === 'FINISHED') {
    return true;
  }
  if (game.kickoff_at) {
    const kickoffMs = Date.parse(game.kickoff_at);
    if (!Number.isNaN(kickoffMs) && nowMs >= kickoffMs) {
      return true;
    }
  }
  return false;
}

export function isGameRevealed(
  game: Pick<GameRow, 'status' | 'kickoff_at' | 'predictions_revealed'>,
  visibilityMode: PredictionsVisibilityMode,
  nowMs: number,
): boolean {
  // Strict anti-copy guard: never reveal other users' picks before kickoff
  if (!hasGameStarted(game, nowMs)) {
    return false;
  }
  if (game.predictions_revealed === 1) return true;
  if (game.predictions_revealed === 0) return false;
  return visibilityMode === 'AUTO_ON_KICKOFF';
}

export function canUserPredictGame(game: Pick<GameRow, 'status' | 'kickoff_at'>, nowMs: number): boolean {
  if (game.status !== 'OPEN' || !game.kickoff_at) return false;
  const kickoffMs = Date.parse(game.kickoff_at);
  return !Number.isNaN(kickoffMs) && nowMs < kickoffMs;
}

export function toPredictionDTO(row: PredictionRow): PredictionDTO {
  return {
    id: row.id,
    pool_id: row.pool_id,
    game_id: row.game_id,
    user_id: row.user_id,
    predicted_home_score: row.predicted_home_score,
    predicted_away_score: row.predicted_away_score,
    points_winner: row.points_winner,
    points_score_bonus: row.points_score_bonus,
    points_total: row.points_total,
    score_tier: row.score_tier,
    reasons: parseReasons(row.score_breakdown_json),
    scored_at: row.scored_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function buildGameDTO(
  game: GameRow,
  gamePredictions: PredictionRow[],
  currentUserId: string,
  memberMap: Map<string, PoolMemberDTO>,
  nowMs: number,
  visibilityMode: PredictionsVisibilityMode = 'AUTO_ON_KICKOFF',
): GameDTO {
  const hasStarted = hasGameStarted(game, nowMs);
  const revealed = isGameRevealed(game, visibilityMode, nowMs);
  const canPredict = canUserPredictGame(game, nowMs);
  const myRow = gamePredictions.find((p) => p.user_id === currentUserId) ?? null;

  const revealedPredictions: PublicPredictionDTO[] = revealed
    ? gamePredictions
        .map((p) => {
          const member = memberMap.get(p.user_id);
          return {
            ...toPredictionDTO(p),
            user_name: member?.name ?? 'Participante',
            user_avatar_url: member?.avatar_url ?? null,
          };
        })
        .sort((a, b) => (b.points_total ?? 0) - (a.points_total ?? 0) || a.user_name.localeCompare(b.user_name))
    : [];

  return {
    id: game.id,
    pool_id: game.pool_id,
    external_game_id: game.external_game_id,
    round: game.round,
    round_order: game.round_order,
    season_type: game.season_type ?? 3,
    week_number: game.week_number ?? 1,
    conference: game.conference,
    label: game.label,
    home_team: game.home_team,
    away_team: game.away_team,
    home_seed: game.home_seed,
    away_seed: game.away_seed,
    kickoff_at: game.kickoff_at,
    status: game.status,
    actual_home_score: game.actual_home_score,
    actual_away_score: game.actual_away_score,
    has_started: hasStarted,
    is_revealed: revealed,
    predictions_revealed:
      game.predictions_revealed === 1 ? true : game.predictions_revealed === 0 ? false : null,
    can_predict: canPredict,
    my_prediction: myRow ? toPredictionDTO(myRow) : null,
    submitted_count: gamePredictions.length,
    submitted_user_ids: gamePredictions.map((p) => p.user_id),
    revealed_predictions: revealedPredictions,
  };
}

export function buildLeaderboard(
  members: PoolMemberDTO[],
  predictions: PredictionRow[],
): LeaderboardEntryDTO[] {
  const statsMap = new Map<
    string,
    {
      total_points: number;
      winner_hits: number;
      exact_scores: number;
      one_team_exact: number;
      close_bonuses: number;
      games_scored: number;
    }
  >();

  for (const m of members) {
    statsMap.set(m.user_id, {
      total_points: 0,
      winner_hits: 0,
      exact_scores: 0,
      one_team_exact: 0,
      close_bonuses: 0,
      games_scored: 0,
    });
  }

  for (const p of predictions) {
    if (p.points_total === null) continue;
    const stats = statsMap.get(p.user_id);
    if (!stats) continue;
    stats.games_scored += 1;
    stats.total_points += p.points_total;
    if ((p.points_winner ?? 0) > 0) stats.winner_hits += 1;
    if (p.score_tier === 'EXACT_SCORE') stats.exact_scores += 1;
    else if (p.score_tier === 'ONE_TEAM_EXACT') stats.one_team_exact += 1;
    else if (p.score_tier === 'CLOSE_MARGIN' || p.score_tier === 'CLOSEST_POOL') {
      stats.close_bonuses += 1;
    }
  }

  const sorted = members
    .map((m) => {
      const s = statsMap.get(m.user_id)!;
      return {
        rank: 0,
        user_id: m.user_id,
        name: m.name,
        avatar_url: m.avatar_url,
        role: m.role,
        ...s,
      };
    })
    .sort(
      (a, b) =>
        b.total_points - a.total_points ||
        b.exact_scores - a.exact_scores ||
        b.one_team_exact - a.one_team_exact ||
        b.winner_hits - a.winner_hits ||
        a.name.localeCompare(b.name),
    );

  // Assign standard competition ranking (1, 1, 3) when tied on points + tiebreakers
  for (let i = 0; i < sorted.length; i++) {
    if (
      i > 0 &&
      sorted[i].total_points === sorted[i - 1].total_points &&
      sorted[i].exact_scores === sorted[i - 1].exact_scores &&
      sorted[i].one_team_exact === sorted[i - 1].one_team_exact &&
      sorted[i].winner_hits === sorted[i - 1].winner_hits
    ) {
      sorted[i].rank = sorted[i - 1].rank;
    } else {
      sorted[i].rank = i + 1;
    }
  }

  return sorted;
}

export async function getPoolMembership(
  db: D1Database,
  poolId: string,
  userId: string,
): Promise<{ role: PoolRole } | null> {
  return db
    .prepare('SELECT role FROM pool_members WHERE pool_id = ? AND user_id = ? LIMIT 1')
    .bind(poolId, userId)
    .first<{ role: PoolRole }>();
}

export async function recalculatePoolScores(
  db: D1Database,
  poolId: string,
  scoringConfig: ScoringConfig,
): Promise<number> {
  const [gamesRes, predsRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, round, actual_home_score, actual_away_score
         FROM games
         WHERE pool_id = ? AND status = 'FINISHED'
           AND actual_home_score IS NOT NULL AND actual_away_score IS NOT NULL`,
      )
      .bind(poolId)
      .all<Pick<GameRow, 'id' | 'round' | 'actual_home_score' | 'actual_away_score'>>(),
    db.prepare('SELECT * FROM predictions WHERE pool_id = ?').bind(poolId).all<PredictionRow>(),
  ]);

  if (gamesRes.results.length === 0 || predsRes.results.length === 0) {
    return 0;
  }

  const predsByGame = new Map<string, PredictionRow[]>();
  for (const p of predsRes.results) {
    const list = predsByGame.get(p.game_id) ?? [];
    list.push(p);
    predsByGame.set(p.game_id, list);
  }

  const nowIso = new Date().toISOString();
  const updates: D1PreparedStatement[] = [];
  let recalculatedGames = 0;

  for (const game of gamesRes.results) {
    const preds = predsByGame.get(game.id);
    if (!preds || preds.length === 0) continue;

    const results = calculateGamePoints(
      {
        actual_home_score: game.actual_home_score!,
        actual_away_score: game.actual_away_score!,
      },
      preds.map((p) => ({
        user_id: p.user_id,
        predicted_home_score: p.predicted_home_score,
        predicted_away_score: p.predicted_away_score,
      })),
      scoringConfig,
      { allowActualTie: game.round === 'REGULAR_SEASON', round: game.round },
    );

    recalculatedGames += 1;
    for (const r of results) {
      updates.push(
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
            r.points_winner,
            r.points_score_bonus,
            r.points_total,
            r.score_tier,
            JSON.stringify(r.reasons),
            nowIso,
            nowIso,
            poolId,
            game.id,
            r.user_id,
          ),
      );
    }
  }

  const chunkSize = 40;
  for (let i = 0; i < updates.length; i += chunkSize) {
    await db.batch(updates.slice(i, i + chunkSize));
  }

  return recalculatedGames;
}

export interface ActivityLogRow {
  id: string;
  pool_id: string;
  actor_user_id: string;
  actor_name: string;
  actor_avatar_url: string | null;
  game_id: string | null;
  action: PoolActivityAction;
  metadata_json: string | null;
  created_at: string;
}

export function prepareActivityLogStatement(
  db: D1Database,
  entry: {
    pool_id: string;
    actor_user_id: string;
    game_id?: string | null;
    action: PoolActivityAction;
    metadata?: Record<string, unknown>;
    created_at?: string;
  },
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO pool_activity_logs (
         id, pool_id, actor_user_id, game_id, action, metadata_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      entry.pool_id,
      entry.actor_user_id,
      entry.game_id ?? null,
      entry.action,
      entry.metadata ? JSON.stringify(entry.metadata) : null,
      entry.created_at ?? new Date().toISOString(),
    );
}

export async function insertActivityLog(
  db: D1Database,
  entry: Parameters<typeof prepareActivityLogStatement>[1],
): Promise<void> {
  try {
    await prepareActivityLogStatement(db, entry).run();
  } catch (err) {
    console.warn('Activity log insert warning:', err);
  }
}

function parseMetadata(jsonStr: string | null): Record<string, unknown> {
  if (!jsonStr) return {};
  try {
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function formatActivityLogDTO(
  row: ActivityLogRow,
  currentUserId: string,
  gamesMap: Map<string, Pick<GameRow, 'id' | 'status' | 'kickoff_at' | 'predictions_revealed' | 'away_team' | 'home_team' | 'label'>>,
  visibilityMode: PredictionsVisibilityMode,
  nowMs: number,
): PoolActivityLogDTO {
  const meta = parseMetadata(row.metadata_json);
  const game = row.game_id ? gamesMap.get(row.game_id) : undefined;
  const matchup =
    (typeof meta.matchup === 'string' && meta.matchup) ||
    (game?.away_team && game?.home_team ? `${game.away_team} @ ${game.home_team}` : game?.label) ||
    'jogo';

  let summary = '';
  let scoreHidden = false;

  switch (row.action) {
    case 'PREDICTION_SAVED':
    case 'PREDICTION_UPDATED': {
      const verb = row.action === 'PREDICTION_UPDATED' ? 'atualizou o palpite' : 'enviou palpite';
      const isOwn = row.actor_user_id === currentUserId;
      const revealed = game ? isGameRevealed(game, visibilityMode, nowMs) : false;
      const awayScore = meta.predicted_away_score;
      const homeScore = meta.predicted_home_score;

      if ((isOwn || revealed) && typeof awayScore === 'number' && typeof homeScore === 'number') {
        const awayCode = game?.away_team ?? (typeof meta.away_team === 'string' ? meta.away_team : '');
        const homeCode = game?.home_team ?? (typeof meta.home_team === 'string' ? meta.home_team : '');
        const scoreText =
          awayCode && homeCode
            ? `${awayCode} ${awayScore} × ${homeScore} ${homeCode}`
            : `${awayScore} × ${homeScore}`;
        summary = `${verb} em ${matchup}: ${scoreText}`;
      } else {
        scoreHidden = true;
        summary = `${verb} em ${matchup} (placar oculto até liberação)`;
      }
      break;
    }
    case 'MEMBER_JOINED':
      summary = 'entrou no bolão';
      break;
    case 'MEMBER_LEFT':
      summary = 'saiu do bolão';
      break;
    case 'MEMBER_REMOVED':
      summary = `removeu ${typeof meta.target_name === 'string' ? meta.target_name : 'um participante'} do bolão`;
      break;
    case 'MEMBER_ROLE_UPDATED':
      summary =
        meta.role === 'ADMIN'
          ? `promoveu ${typeof meta.target_name === 'string' ? meta.target_name : 'um membro'} a Comissário`
          : `removeu permissão de Comissário de ${typeof meta.target_name === 'string' ? meta.target_name : 'um membro'}`;
      break;
    case 'GAME_REVEALED':
      summary = `liberou os palpites de ${matchup}`;
      break;
    case 'GAME_HIDDEN':
      summary = `ocultou os palpites de ${matchup}`;
      break;
    case 'GAME_UPDATED':
      summary = `atualizou detalhes de ${matchup}`;
      break;
    case 'GAME_FINISHED': {
      const away = meta.actual_away_score;
      const home = meta.actual_home_score;
      summary =
        typeof away === 'number' && typeof home === 'number'
          ? `encerrou ${matchup} com placar final ${away} × ${home}`
          : `encerrou ${matchup}`;
      break;
    }
    case 'POOL_SETTINGS_UPDATED':
      summary = meta.scoring_changed
        ? 'atualizou configurações e regras de pontuação do bolão'
        : 'atualizou as configurações do bolão';
      break;
  }

  return {
    id: row.id,
    pool_id: row.pool_id,
    actor_user_id: row.actor_user_id,
    actor_name: row.actor_name,
    actor_avatar_url: row.actor_avatar_url,
    game_id: row.game_id,
    action: row.action,
    summary,
    score_hidden: scoreHidden,
    created_at: row.created_at,
  };
}
