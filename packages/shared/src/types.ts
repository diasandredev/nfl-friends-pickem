import { z } from 'zod';

export type CompetitionScope = 'PLAYOFFS' | 'REGULAR_SEASON' | 'FULL_SEASON';
export type PredictionsVisibilityMode = 'AUTO_ON_KICKOFF' | 'MANUAL_BY_ADMIN';
export type PlayoffRound =
  | 'REGULAR_SEASON'
  | 'WILD_CARD'
  | 'DIVISIONAL'
  | 'CONFERENCE'
  | 'SUPER_BOWL';
export type GameRound = PlayoffRound;
export type GameStatus = 'LOCKED' | 'OPEN' | 'IN_PROGRESS' | 'FINISHED';
export type Tier3Mode = 'FIXED_MARGIN' | 'CLOSEST_POOL';
export type BonusStackingMode = 'EXCLUSIVE_TIER' | 'PER_TEAM';
export type RoundMultipliers = Record<PlayoffRound, number>;
export type ScoreTier =
  | 'EXACT_SCORE'
  | 'ONE_TEAM_EXACT'
  | 'CLOSE_MARGIN'
  | 'CLOSEST_POOL'
  | 'NONE';
export type PoolRole = 'ADMIN' | 'MEMBER';

export const COMPETITION_SCOPE_LABELS: Record<CompetitionScope, string> = {
  PLAYOFFS: 'Apenas Playoffs',
  REGULAR_SEASON: 'Temporada Regular',
  FULL_SEASON: 'Temporada Completa',
};

export const PREDICTIONS_VISIBILITY_LABELS: Record<PredictionsVisibilityMode, string> = {
  AUTO_ON_KICKOFF: 'Automático no Kickoff',
  MANUAL_BY_ADMIN: 'Manual (jogo a jogo)',
};

export const PLAYOFF_ONLY_ROUNDS: PlayoffRound[] = [
  'WILD_CARD',
  'DIVISIONAL',
  'CONFERENCE',
  'SUPER_BOWL',
];

export const PLAYOFF_ROUNDS: PlayoffRound[] = [
  'REGULAR_SEASON',
  'WILD_CARD',
  'DIVISIONAL',
  'CONFERENCE',
  'SUPER_BOWL',
];

export const PLAYOFF_ROUND_LABELS: Record<PlayoffRound, string> = {
  REGULAR_SEASON: 'Temporada Regular',
  WILD_CARD: 'Wild Card',
  DIVISIONAL: 'Divisional',
  CONFERENCE: 'Conference Championships',
  SUPER_BOWL: 'Super Bowl',
};
export const GAME_ROUND_LABELS = PLAYOFF_ROUND_LABELS;

export const DEFAULT_ROUND_MULTIPLIERS: RoundMultipliers = {
  REGULAR_SEASON: 1,
  WILD_CARD: 1,
  DIVISIONAL: 1,
  CONFERENCE: 1,
  SUPER_BOWL: 1,
};

const roundMultiplierValueSchema = z.number().min(0.5).max(10).default(1);

export const roundMultipliersSchema = z
  .object({
    REGULAR_SEASON: roundMultiplierValueSchema,
    WILD_CARD: roundMultiplierValueSchema,
    DIVISIONAL: roundMultiplierValueSchema,
    CONFERENCE: roundMultiplierValueSchema,
    SUPER_BOWL: roundMultiplierValueSchema,
  })
  .default({ ...DEFAULT_ROUND_MULTIPLIERS });

export interface ScoringConfig {
  points_winner: number;
  points_exact_score: number;
  points_one_team_exact: number;
  tier3_mode: Tier3Mode;
  close_score_margin: number;
  points_close_score: number;
  points_closest_pool: number;
  bonus_stacking_mode: BonusStackingMode;
  round_multipliers: RoundMultipliers;
}

export const scoringConfigSchema = z.object({
  points_winner: z.number().int().min(0).max(100).default(3),
  points_exact_score: z.number().int().min(0).max(100).default(4),
  points_one_team_exact: z.number().int().min(0).max(100).default(2),
  tier3_mode: z.enum(['FIXED_MARGIN', 'CLOSEST_POOL']).default('FIXED_MARGIN'),
  close_score_margin: z.number().int().min(1).max(20).default(2),
  points_close_score: z.number().int().min(0).max(100).default(1),
  points_closest_pool: z.number().int().min(0).max(100).default(1),
  bonus_stacking_mode: z.enum(['EXCLUSIVE_TIER', 'PER_TEAM']).default('EXCLUSIVE_TIER'),
  round_multipliers: z
    .object({
      REGULAR_SEASON: roundMultiplierValueSchema.optional(),
      WILD_CARD: roundMultiplierValueSchema.optional(),
      DIVISIONAL: roundMultiplierValueSchema.optional(),
      CONFERENCE: roundMultiplierValueSchema.optional(),
      SUPER_BOWL: roundMultiplierValueSchema.optional(),
    })
    .optional()
    .transform((raw) => ({
      REGULAR_SEASON: raw?.REGULAR_SEASON ?? 1,
      WILD_CARD: raw?.WILD_CARD ?? 1,
      DIVISIONAL: raw?.DIVISIONAL ?? 1,
      CONFERENCE: raw?.CONFERENCE ?? 1,
      SUPER_BOWL: raw?.SUPER_BOWL ?? 1,
    })),
});

export interface ScoreReason {
  code: 'WINNER' | ScoreTier;
  label: string;
  points: number;
}

export interface ActualGameResult {
  actual_home_score: number;
  actual_away_score: number;
}

export interface PredictionInput {
  user_id: string;
  predicted_home_score: number;
  predicted_away_score: number;
}

export interface UserGameScoreResult {
  user_id: string;
  predicted_home_score: number;
  predicted_away_score: number;
  hit_winner: boolean;
  score_tier: ScoreTier;
  points_winner: number;
  points_score_bonus: number;
  points_total: number;
  home_diff: number;
  away_diff: number;
  min_team_diff: number;
  reasons: ScoreReason[];
}

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
}

export interface PoolSummary {
  id: string;
  name: string;
  description: string | null;
  season_year: number;
  competition_scope: CompetitionScope;
  predictions_visibility_mode: PredictionsVisibilityMode;
  last_synced_at: string | null;
  invite_code: string;
  creator_id: string;
  join_deadline: string;
  scoring_config: ScoringConfig;
  role: PoolRole;
  member_count: number;
  open_games_count: number;
  finished_games_count: number;
  my_total_points: number;
  my_rank: number | null;
  created_at: string;
}

export interface PoolMemberDTO {
  user_id: string;
  name: string;
  email: string;
  avatar_url: string | null;
  role: PoolRole;
  joined_at: string;
}

export interface PredictionDTO {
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
  reasons: ScoreReason[];
  scored_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicPredictionDTO extends PredictionDTO {
  user_name: string;
  user_avatar_url: string | null;
}

export interface GameDTO {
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
  has_started: boolean;
  is_revealed: boolean;
  predictions_revealed: boolean | null;
  can_predict: boolean;
  my_prediction: PredictionDTO | null;
  submitted_count: number;
  submitted_user_ids: string[];
  revealed_predictions: PublicPredictionDTO[];
}

export interface LeaderboardEntryDTO {
  rank: number;
  user_id: string;
  name: string;
  avatar_url: string | null;
  role: PoolRole;
  total_points: number;
  winner_hits: number;
  exact_scores: number;
  one_team_exact: number;
  close_bonuses: number;
  games_scored: number;
}

export interface PoolDetailResponse {
  pool: PoolSummary;
  members: PoolMemberDTO[];
  games: GameDTO[];
  leaderboard: LeaderboardEntryDTO[];
}

export type PoolActivityAction =
  | 'MEMBER_JOINED'
  | 'MEMBER_LEFT'
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_UPDATED'
  | 'PREDICTION_SAVED'
  | 'PREDICTION_UPDATED'
  | 'GAME_REVEALED'
  | 'GAME_HIDDEN'
  | 'GAME_UPDATED'
  | 'GAME_FINISHED'
  | 'POOL_SETTINGS_UPDATED';

export interface PoolActivityLogDTO {
  id: string;
  pool_id: string;
  actor_user_id: string;
  actor_name: string;
  actor_avatar_url: string | null;
  game_id: string | null;
  action: PoolActivityAction;
  summary: string;
  score_hidden: boolean;
  created_at: string;
}

const scoreIntSchema = z.number().int().min(0).max(150);

export const createPoolInputSchema = z.object({
  name: z.string().trim().min(3, 'Nome deve ter pelo menos 3 caracteres').max(80),
  description: z.string().trim().max(240).optional().nullable(),
  season_year: z.number().int().min(2020).max(2100).default(2026),
  competition_scope: z
    .enum(['PLAYOFFS', 'REGULAR_SEASON', 'FULL_SEASON'])
    .default('PLAYOFFS'),
  predictions_visibility_mode: z
    .enum(['AUTO_ON_KICKOFF', 'MANUAL_BY_ADMIN'])
    .default('AUTO_ON_KICKOFF'),
  join_password: z.string().trim().min(3, 'Senha deve ter pelo menos 3 caracteres').max(64),
  join_deadline: z.string().datetime({ offset: true }).or(z.string().min(10)),
  scoring_config: scoringConfigSchema.optional(),
});

export type CreatePoolInput = z.infer<typeof createPoolInputSchema>;

export const updatePoolSettingsInputSchema = z.object({
  name: z.string().trim().min(3, 'Nome deve ter pelo menos 3 caracteres').max(80).optional(),
  description: z.string().trim().max(240).nullable().optional(),
  join_deadline: z.string().datetime({ offset: true }).or(z.string().min(10)).optional(),
  join_password: z.string().trim().min(3, 'Senha deve ter pelo menos 3 caracteres').max(64).optional(),
  predictions_visibility_mode: z.enum(['AUTO_ON_KICKOFF', 'MANUAL_BY_ADMIN']).optional(),
  scoring_config: scoringConfigSchema.optional(),
});

export type UpdatePoolSettingsInput = z.infer<typeof updatePoolSettingsInputSchema>;

export const updateMemberRoleInputSchema = z.object({
  role: z.enum(['ADMIN', 'MEMBER']),
});

export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleInputSchema>;

export const batchSavePredictionsInputSchema = z.object({
  predictions: z
    .array(
      z
        .object({
          game_id: z.string().min(1),
          predicted_home_score: scoreIntSchema,
          predicted_away_score: scoreIntSchema,
        })
        .refine((v) => v.predicted_home_score !== v.predicted_away_score, {
          message: 'Empates não são permitidos no palpite.',
        }),
    )
    .min(1)
    .max(32),
});

export type BatchSavePredictionsInput = z.infer<typeof batchSavePredictionsInputSchema>;

export const joinPoolInputSchema = z.object({
  invite_code: z.string().trim().min(4).max(20),
  join_password: z.string().trim().min(1, 'Informe a senha do bolão').max(64),
});

export type JoinPoolInput = z.infer<typeof joinPoolInputSchema>;

export const savePredictionInputSchema = z
  .object({
    predicted_home_score: scoreIntSchema,
    predicted_away_score: scoreIntSchema,
  })
  .refine((v) => v.predicted_home_score !== v.predicted_away_score, {
    message: 'Não existe empate nos playoffs da NFL.',
    path: ['predicted_away_score'],
  });

export type SavePredictionInput = z.infer<typeof savePredictionInputSchema>;

export const updateGameInputSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  home_team: z.string().trim().min(2).max(5).nullable().optional(),
  away_team: z.string().trim().min(2).max(5).nullable().optional(),
  home_seed: z.number().int().min(1).max(7).nullable().optional(),
  away_seed: z.number().int().min(1).max(7).nullable().optional(),
  kickoff_at: z.string().nullable().optional(),
  status: z.enum(['LOCKED', 'OPEN', 'IN_PROGRESS']).optional(),
  predictions_revealed: z.boolean().nullable().optional(),
});

export type UpdateGameInput = z.infer<typeof updateGameInputSchema>;

export const finishGameInputSchema = z
  .object({
    actual_home_score: scoreIntSchema,
    actual_away_score: scoreIntSchema,
  })
  .refine((v) => v.actual_home_score !== v.actual_away_score, {
    message: 'Jogo dos playoffs não pode terminar empatado.',
    path: ['actual_away_score'],
  });

export type FinishGameInput = z.infer<typeof finishGameInputSchema>;
