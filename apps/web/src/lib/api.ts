import type {
  BatchSavePredictionsInput,
  CreatePoolInput,
  FinishGameInput,
  GameDTO,
  JoinPoolInput,
  LeaderboardEntryDTO,
  PlayoffRound,
  PoolActivityLogDTO,
  PoolDetailResponse,
  PoolRole,
  PoolSummary,
  PredictionDTO,
  PredictionsVisibilityMode,
  SavePredictionInput,
  ScoringConfig,
  UpdateGameInput,
  UpdatePoolSettingsInput,
  UserGameScoreResult,
  UserSummary,
} from '@nfl-pickem/shared';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      (payload.error as string) || `Erro HTTP ${res.status}`,
      res.status,
      payload.code as string | undefined,
      payload,
    );
  }
  return payload as T;
}

export const api = {
  authProviders: () =>
    request<{ google: boolean; devBypass: boolean }>('/api/auth/providers'),

  me: () => request<{ user: UserSummary }>('/api/me'),

  devLogin: (email: string, name: string) =>
    request<{ user: UserSummary }>('/api/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    }),

  devLogout: () =>
    request<{ ok: boolean }>('/api/auth/dev-logout', {
      method: 'POST',
    }),

  listPools: () => request<{ pools: PoolSummary[] }>('/api/pools'),

  createPool: (input: CreatePoolInput) =>
    request<{ pool: PoolSummary }>('/api/pools', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  joinPool: (input: JoinPoolInput) =>
    request<{ pool_id: string; name: string }>('/api/pools/join', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getPoolDetail: (poolId: string) =>
    request<PoolDetailResponse>(`/api/pools/${poolId}`),

  getPoolLogs: (poolId: string, limit = 60) =>
    request<{ logs: PoolActivityLogDTO[] }>(`/api/pools/${poolId}/logs?limit=${limit}`),

  updatePoolSettings: (poolId: string, input: UpdatePoolSettingsInput) =>
    request<{
      name: string;
      description: string | null;
      join_deadline: string;
      predictions_visibility_mode: PredictionsVisibilityMode;
      scoring_config: ScoringConfig;
      recalculated_games: number;
    }>(`/api/pools/${poolId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  deletePool: (poolId: string) =>
    request<{ deleted: boolean; pool_id: string }>(`/api/pools/${poolId}`, {
      method: 'DELETE',
    }),

  updateMemberRole: (poolId: string, userId: string, role: PoolRole) =>
    request<{ user_id: string; role: PoolRole }>(`/api/pools/${poolId}/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  removeMember: (poolId: string, userId: string) =>
    request<{ removed: boolean; user_id: string }>(`/api/pools/${poolId}/members/${userId}`, {
      method: 'DELETE',
    }),

  getLeaderboard: (
    poolId: string,
    filter?: { round?: PlayoffRound; week?: number },
  ) => {
    const params = new URLSearchParams();
    if (filter?.round) params.set('round', filter.round);
    if (filter?.week !== undefined) params.set('week', String(filter.week));
    const qs = params.toString();
    return request<{ leaderboard: LeaderboardEntryDTO[] }>(
      `/api/pools/${poolId}/leaderboard${qs ? `?${qs}` : ''}`,
    );
  },

  syncPool: (poolId: string) =>
    request<{ synced_games: number; newly_scored_games: number; last_synced_at: string }>(
      `/api/pools/${poolId}/sync`,
      { method: 'POST' },
    ),

  savePrediction: (poolId: string, gameId: string, input: SavePredictionInput) =>
    request<{ prediction: PredictionDTO }>(`/api/pools/${poolId}/games/${gameId}/prediction`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),

  batchSavePredictions: (poolId: string, input: BatchSavePredictionsInput) =>
    request<{ saved_count: number }>(`/api/pools/${poolId}/predictions/batch`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),

  updateGame: (poolId: string, gameId: string, input: UpdateGameInput) =>
    request<{ game: GameDTO }>(`/api/pools/${poolId}/games/${gameId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  finishGame: (poolId: string, gameId: string, input: FinishGameInput) =>
    request<{ game: GameDTO; scoring_results: UserGameScoreResult[] }>(
      `/api/pools/${poolId}/games/${gameId}/finish`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),
};
