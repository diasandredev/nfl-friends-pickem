import {
  DEFAULT_ROUND_MULTIPLIERS,
  type ActualGameResult,
  type PlayoffRound,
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
  bonus_stacking_mode: 'EXCLUSIVE_TIER',
  round_multipliers: { ...DEFAULT_ROUND_MULTIPLIERS },
};

export const SCORING_PRESETS: Record<'BOLAO_2026' | 'CLASSIC', ScoringConfig> = {
  BOLAO_2026: {
    points_winner: 3,
    points_exact_score: 4,
    points_one_team_exact: 2,
    tier3_mode: 'FIXED_MARGIN',
    close_score_margin: 2,
    points_close_score: 1,
    points_closest_pool: 1,
    bonus_stacking_mode: 'PER_TEAM',
    round_multipliers: {
      REGULAR_SEASON: 1,
      WILD_CARD: 1,
      DIVISIONAL: 1,
      CONFERENCE: 1,
      SUPER_BOWL: 2,
    },
  },
  CLASSIC: {
    ...DEFAULT_SCORING_CONFIG,
    round_multipliers: { ...DEFAULT_ROUND_MULTIPLIERS },
  },
};

export function getRoundMultiplier(config: ScoringConfig, round?: PlayoffRound): number {
  if (!round) return 1;
  const raw = config.round_multipliers?.[round];
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 1;
}

function scalePoints(base: number, multiplier: number): number {
  return Math.round(base * multiplier * 100) / 100;
}

function assertValidScore(value: number, fieldName: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} deve ser um inteiro >= 0 (recebido: ${value})`);
  }
}

/**
 * Motor puro de pontuação de um jogo da NFL.
 *
 * Regras:
 * - Critério A (Base): Acerto do vencedor (`points_winner`), independente do bônus de placar.
 * - Critério B (Bônus de placar):
 *   - Modo `EXCLUSIVE_TIER`: aplica apenas o maior tier atingido (Exato > 1 Time Exato > Aproximação).
 *   - Modo `PER_TEAM` (estilo Planilha 2026): se não cravou ambos os times, avalia cada time
 *     separadamente (ex.: 1 time exato + outro dentro da margem, ou 2 times dentro da margem).
 * - Multiplicador por etapa (`round_multipliers`): multiplica todos os pesos daquela fase (ex.: Super Bowl 2x).
 */
export function calculateGamePoints(
  actualResult: ActualGameResult,
  predictions: PredictionInput[],
  scoringConfig?: Partial<ScoringConfig>,
  options?: { allowActualTie?: boolean; round?: PlayoffRound },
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
    round_multipliers: {
      ...DEFAULT_ROUND_MULTIPLIERS,
      ...(scoringConfig?.round_multipliers ?? {}),
    },
  });

  if (predictions.length === 0) {
    return [];
  }

  const multiplier = getRoundMultiplier(config, options?.round);
  const wWinner = scalePoints(config.points_winner, multiplier);
  const wExact = scalePoints(config.points_exact_score, multiplier);
  const wOneTeam = scalePoints(config.points_one_team_exact, multiplier);
  const wClose = scalePoints(config.points_close_score, multiplier);
  const wClosest = scalePoints(config.points_closest_pool, multiplier);
  const multSuffix = multiplier !== 1 ? ` • ${multiplier}x` : '';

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
    close_teams_count: number;
    other_team_close_diff: number | null;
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
    const points_winner = hit_winner ? wWinner : 0;

    let score_tier: ScoreTier = 'NONE';
    let points_score_bonus = 0;
    let other_team_close_diff: number | null = null;

    if (home_diff === 0 && away_diff === 0) {
      score_tier = 'EXACT_SCORE';
      points_score_bonus = wExact;
    } else if (home_diff === 0 || away_diff === 0) {
      score_tier = 'ONE_TEAM_EXACT';
      points_score_bonus = wOneTeam;
      if (config.bonus_stacking_mode === 'PER_TEAM' && config.tier3_mode === 'FIXED_MARGIN') {
        const otherDiff = home_diff === 0 ? away_diff : home_diff;
        if (otherDiff <= config.close_score_margin) {
          other_team_close_diff = otherDiff;
          points_score_bonus = scalePoints(points_score_bonus + wClose, 1);
        }
      }
    }

    return {
      user_id: p.user_id,
      predicted_home_score: p.predicted_home_score,
      predicted_away_score: p.predicted_away_score,
      hit_winner,
      score_tier,
      points_winner,
      points_score_bonus,
      close_teams_count: 0,
      other_team_close_diff,
      home_diff,
      away_diff,
      min_team_diff,
    };
  });

  // Pass 2: Tier 3 Fallback (for predictions without exact team match)
  if (config.tier3_mode === 'FIXED_MARGIN') {
    for (const item of interim) {
      if (item.score_tier === 'NONE' && item.min_team_diff <= config.close_score_margin) {
        item.score_tier = 'CLOSE_MARGIN';
        if (config.bonus_stacking_mode === 'PER_TEAM') {
          const count =
            (item.home_diff <= config.close_score_margin ? 1 : 0) +
            (item.away_diff <= config.close_score_margin ? 1 : 0);
          item.close_teams_count = count;
          item.points_score_bonus = scalePoints(wClose * count, 1);
        } else {
          item.close_teams_count = 1;
          item.points_score_bonus = wClose;
        }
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
          item.points_score_bonus = wClosest;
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
        label: `Acertou o vencedor (+${item.points_winner} pts${multSuffix})`,
        points: item.points_winner,
      });
    }

    if (item.score_tier === 'EXACT_SCORE') {
      reasons.push({
        code: 'EXACT_SCORE',
        label: `Placar cravado ${actual_away_score}x${actual_home_score} (+${item.points_score_bonus} pts${multSuffix})`,
        points: item.points_score_bonus,
      });
    } else if (item.score_tier === 'ONE_TEAM_EXACT') {
      const exactTeamText =
        item.home_diff === 0
          ? `placar exato do mandante (${actual_home_score})`
          : `placar exato do visitante (${actual_away_score})`;
      reasons.push({
        code: 'ONE_TEAM_EXACT',
        label: `Cravou 1 time: ${exactTeamText} (+${wOneTeam} pts${multSuffix})`,
        points: wOneTeam,
      });
      if (item.other_team_close_diff !== null && wClose > 0) {
        reasons.push({
          code: 'CLOSE_MARGIN',
          label: `Outro time próximo (±${item.other_team_close_diff} pt${item.other_team_close_diff === 1 ? '' : 's'}) (+${wClose} pt${wClose === 1 ? '' : 's'}${multSuffix})`,
          points: wClose,
        });
      }
    } else if (item.score_tier === 'CLOSE_MARGIN') {
      const suffix =
        item.close_teams_count === 2
          ? `2 times dentro da margem ±${config.close_score_margin}`
          : `±${item.min_team_diff} pt${item.min_team_diff === 1 ? '' : 's'} de margem, limite ±${config.close_score_margin}`;
      reasons.push({
        code: 'CLOSE_MARGIN',
        label: `Chegou perto (${suffix}) (+${item.points_score_bonus} pt${item.points_score_bonus === 1 ? '' : 's'}${multSuffix})`,
        points: item.points_score_bonus,
      });
    } else if (item.score_tier === 'CLOSEST_POOL') {
      reasons.push({
        code: 'CLOSEST_POOL',
        label: `Mais próximo do bolão (diferença de ${item.min_team_diff} pt${item.min_team_diff === 1 ? '' : 's'}) (+${item.points_score_bonus} pt${item.points_score_bonus === 1 ? '' : 's'}${multSuffix})`,
        points: item.points_score_bonus,
      });
    }

    const points_total = scalePoints(item.points_winner + item.points_score_bonus, 1);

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
