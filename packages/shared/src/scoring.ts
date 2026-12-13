import {
  type ActualGameResult,
  type PredictionInput,
  type ScoreReason,
  type ScoreTier,
  type ScoringConfig,
  type UserGameScoreResult,
  scoringConfigSchema,
} from './types.ts';

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  points_winner: 3,
  points_exact_score: 4,
  points_one_team_exact: 2,
  tier3_mode: 'FIXED_MARGIN',
  close_score_margin: 2,
  points_close_score: 1,
  points_closest_pool: 1,
};

function assertValidScore(value: number, fieldName: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} deve ser um inteiro >= 0 (recebido: ${value})`);
  }
}

/**
 * Motor puro de pontuação de um jogo dos playoffs da NFL.
 *
 * Regras:
 * - Critério A (Base): Acerto do vencedor (`points_winner`), independente do bônus de placar.
 * - Critério B (Exclusão mútua — aplica apenas o maior tier atingido):
 *   1. Tier 1 (`EXACT_SCORE`): placar exato de ambos os times (`+points_exact_score`).
 *   2. Tier 2 (`ONE_TEAM_EXACT`): placar exato de exatamente 1 time (`+points_one_team_exact`), mesmo se errou o vencedor.
 *   3. Tier 3 (Fallback, apenas se não atingiu Tier 1 nem Tier 2):
 *      - `FIXED_MARGIN`: diferença absoluta <= `close_score_margin` em pelo menos 1 time (`+points_close_score`, apenas 1x).
 *      - `CLOSEST_POOL`: se NENHUM participante do bolão cravou nenhum time no jogo, o(s) menor(es) `min_team_diff` ganha(m) `+points_closest_pool`.
 */
export function calculateGamePoints(
  actualResult: ActualGameResult,
  predictions: PredictionInput[],
  scoringConfig?: Partial<ScoringConfig>,
  options?: { allowActualTie?: boolean },
): UserGameScoreResult[] {
  const { actual_home_score, actual_away_score } = actualResult;
  assertValidScore(actual_home_score, 'actual_home_score');
  assertValidScore(actual_away_score, 'actual_away_score');

  const allowActualTie = options?.allowActualTie ?? false;
  if (!allowActualTie && actual_home_score === actual_away_score) {
    throw new Error('Não existe empate nos playoffs da NFL: actual_home_score !== actual_away_score');
  }

  const config: ScoringConfig = scoringConfigSchema.parse({
    ...DEFAULT_SCORING_CONFIG,
    ...scoringConfig,
  });

  if (predictions.length === 0) {
    return [];
  }

  const actualWinner: 'HOME' | 'AWAY' | 'TIE' =
    actual_home_score > actual_away_score
      ? 'HOME'
      : actual_away_score > actual_home_score
        ? 'AWAY'
        : 'TIE';

  interface InterimResult {
    user_id: string;
    predicted_home_score: number;
    predicted_away_score: number;
    hit_winner: boolean;
    score_tier: ScoreTier;
    points_winner: number;
    points_score_bonus: number;
    home_diff: number;
    away_diff: number;
    min_team_diff: number;
  }

  const interim: InterimResult[] = predictions.map((p) => {
    assertValidScore(p.predicted_home_score, 'predicted_home_score');
    assertValidScore(p.predicted_away_score, 'predicted_away_score');

    const home_diff = Math.abs(p.predicted_home_score - actual_home_score);
    const away_diff = Math.abs(p.predicted_away_score - actual_away_score);
    const min_team_diff = Math.min(home_diff, away_diff);

    const predictedWinner: 'HOME' | 'AWAY' | 'TIE' =
      p.predicted_home_score > p.predicted_away_score
        ? 'HOME'
        : p.predicted_away_score > p.predicted_home_score
          ? 'AWAY'
          : 'TIE';

    const hit_winner = predictedWinner === actualWinner;
    const points_winner = hit_winner ? config.points_winner : 0;

    let score_tier: ScoreTier = 'NONE';
    let points_score_bonus = 0;

    if (home_diff === 0 && away_diff === 0) {
      score_tier = 'EXACT_SCORE';
      points_score_bonus = config.points_exact_score;
    } else if (home_diff === 0 || away_diff === 0) {
      score_tier = 'ONE_TEAM_EXACT';
      points_score_bonus = config.points_one_team_exact;
    }

    return {
      user_id: p.user_id,
      predicted_home_score: p.predicted_home_score,
      predicted_away_score: p.predicted_away_score,
      hit_winner,
      score_tier,
      points_winner,
      points_score_bonus,
      home_diff,
      away_diff,
      min_team_diff,
    };
  });

  // Pass 2: Tier 3 Fallback
  if (config.tier3_mode === 'FIXED_MARGIN') {
    for (const item of interim) {
      if (item.score_tier === 'NONE' && item.min_team_diff <= config.close_score_margin) {
        item.score_tier = 'CLOSE_MARGIN';
        item.points_score_bonus = config.points_close_score;
      }
    }
  } else {
    const anyExactTeamInPool = interim.some(
      (item) => item.home_diff === 0 || item.away_diff === 0,
    );
    if (!anyExactTeamInPool) {
      const globalMinDiff = Math.min(...interim.map((item) => item.min_team_diff));
      for (const item of interim) {
        if (item.score_tier === 'NONE' && item.min_team_diff === globalMinDiff) {
          item.score_tier = 'CLOSEST_POOL';
          item.points_score_bonus = config.points_closest_pool;
        }
      }
    }
  }

  // Finalize totals & human-readable reasons
  return interim.map((item) => {
    const reasons: ScoreReason[] = [];

    if (item.hit_winner && item.points_winner > 0) {
      reasons.push({
        code: 'WINNER',
        label: `Acertou o vencedor (+${item.points_winner} pts)`,
        points: item.points_winner,
      });
    }

    if (item.score_tier === 'EXACT_SCORE') {
      reasons.push({
        code: 'EXACT_SCORE',
        label: `Placar cravado ${actual_away_score}x${actual_home_score} (+${item.points_score_bonus} pts)`,
        points: item.points_score_bonus,
      });
    } else if (item.score_tier === 'ONE_TEAM_EXACT') {
      const exactTeamText =
        item.home_diff === 0
          ? `placar exato do mandante (${actual_home_score})`
          : `placar exato do visitante (${actual_away_score})`;
      reasons.push({
        code: 'ONE_TEAM_EXACT',
        label: `Cravou 1 time: ${exactTeamText} (+${item.points_score_bonus} pts)`,
        points: item.points_score_bonus,
      });
    } else if (item.score_tier === 'CLOSE_MARGIN') {
      reasons.push({
        code: 'CLOSE_MARGIN',
        label: `Chegou perto (±${item.min_team_diff} pt${item.min_team_diff === 1 ? '' : 's'} de margem, limite ±${config.close_score_margin}) (+${item.points_score_bonus} pt)`,
        points: item.points_score_bonus,
      });
    } else if (item.score_tier === 'CLOSEST_POOL') {
      reasons.push({
        code: 'CLOSEST_POOL',
        label: `Mais próximo do bolão (diferença de ${item.min_team_diff} pt${item.min_team_diff === 1 ? '' : 's'}) (+${item.points_score_bonus} pt)`,
        points: item.points_score_bonus,
      });
    }

    const points_total = item.points_winner + item.points_score_bonus;

    return {
      user_id: item.user_id,
      predicted_home_score: item.predicted_home_score,
      predicted_away_score: item.predicted_away_score,
      hit_winner: item.hit_winner,
      score_tier: item.score_tier,
      points_winner: item.points_winner,
      points_score_bonus: item.points_score_bonus,
      points_total,
      home_diff: item.home_diff,
      away_diff: item.away_diff,
      min_team_diff: item.min_team_diff,
      reasons,
    };
  });
}
