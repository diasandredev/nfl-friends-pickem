import {
  calculateGamePoints,
  getTeamByCode,
  normalizeEspnTeamCode,
  type CompetitionScope,
  type GameRound,
  type GameStatus,
} from '@nfl-pickem/shared';
import { parseScoringConfig, type PoolRow, type PredictionRow } from './routes/helpers.ts';

const ESPN_SCOREBOARD_URL =
  'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';

export interface EspnCompetitor {
  homeAway?: 'home' | 'away';
  score?: string | number;
  curatedRank?: { current?: number };
  team?: { abbreviation?: string };
}

export interface EspnEvent {
  id: string;
  date?: string;
  status?: {
    type?: {
      state?: 'pre' | 'in' | 'post' | string;
      completed?: boolean;
      shortDetail?: string;
      detail?: string;
    };
  };
  competitions?: Array<{
    competitors?: EspnCompetitor[];
  }>;
}

export interface EspnScoreboardResponse {
  season?: { type?: number; year?: number };
  week?: { number?: number };
  events?: EspnEvent[];
}

export interface ParsedEspnGame {
  external_game_id: string;
  round: GameRound;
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
}

export interface WeekSpec {
  seasonType: 2 | 3;
  week: number;
}

function mapPlayoffRound(espnWeek: number): { round: GameRound; weekNumber: number } | null {
  if (espnWeek === 1) return { round: 'WILD_CARD', weekNumber: 1 };
  if (espnWeek === 2) return { round: 'DIVISIONAL', weekNumber: 2 };
  if (espnWeek === 3) return { round: 'CONFERENCE', weekNumber: 3 };
  if (espnWeek === 5) return { round: 'SUPER_BOWL', weekNumber: 4 };
  // Week 4 in ESPN postseason is the Pro Bowl — skip it
  return null;
}

function inferConference(homeTeam: string | null, awayTeam: string | null): 'AFC' | 'NFC' | 'NFL' {
  const home = getTeamByCode(homeTeam);
  const away = getTeamByCode(awayTeam);
  if (home && away && home.conference === away.conference) {
    return home.conference;
  }
  return 'NFL';
}

function buildGameLabel(round: GameRound, weekNumber: number, conference: 'AFC' | 'NFC' | 'NFL'): string {
  const confPrefix = conference === 'NFL' ? '' : `${conference} `;
  switch (round) {
    case 'REGULAR_SEASON':
      return `Semana ${weekNumber}`;
    case 'WILD_CARD':
      return `${confPrefix}Wild Card`;
    case 'DIVISIONAL':
      return `${confPrefix}Divisional`;
    case 'CONFERENCE':
      return `${confPrefix}Championship`;
    case 'SUPER_BOWL':
      return 'Super Bowl';
  }
}

function normalizeSeed(raw: number | undefined, seasonType: 2 | 3): number | null {
  if (seasonType !== 3 || typeof raw !== 'number') return null;
  if (Number.isInteger(raw) && raw >= 1 && raw <= 7) return raw;
  return null;
}

export function parseEspnScoreboardEvents(
  payload: EspnScoreboardResponse,
  seasonType: 2 | 3,
  espnWeek: number,
): ParsedEspnGame[] {
  let round: GameRound = 'REGULAR_SEASON';
  let weekNumber = espnWeek;

  if (seasonType === 3) {
    const mapped = mapPlayoffRound(espnWeek);
    if (!mapped) return [];
    round = mapped.round;
    weekNumber = mapped.weekNumber;
  }

  const events = [...(payload.events ?? [])].sort((a, b) => {
    const da = a.date ?? '';
    const db = b.date ?? '';
    return da.localeCompare(db) || String(a.id).localeCompare(String(b.id));
  });

  const baseOrder = seasonType === 2 ? weekNumber * 100 : 2000 + weekNumber * 100;

  return events.map((event, idx) => {
    const competitors = event.competitions?.[0]?.competitors ?? [];
    const homeComp = competitors.find((c) => c.homeAway === 'home');
    const awayComp = competitors.find((c) => c.homeAway === 'away');

    const homeTeam = normalizeEspnTeamCode(homeComp?.team?.abbreviation);
    const awayTeam = normalizeEspnTeamCode(awayComp?.team?.abbreviation);
    const homeSeed = normalizeSeed(homeComp?.curatedRank?.current, seasonType);
    const awaySeed = normalizeSeed(awayComp?.curatedRank?.current, seasonType);

    let kickoffAt: string | null = null;
    if (event.date) {
      const ms = Date.parse(event.date);
      if (!Number.isNaN(ms)) {
        kickoffAt = new Date(ms).toISOString();
      }
    }

    const state = event.status?.type?.state;
    const completed = Boolean(event.status?.type?.completed);
    const parsedHomeScore = Number.parseInt(String(homeComp?.score ?? ''), 10);
    const parsedAwayScore = Number.parseInt(String(awayComp?.score ?? ''), 10);
    const hasValidScores =
      Number.isInteger(parsedHomeScore) &&
      parsedHomeScore >= 0 &&
      Number.isInteger(parsedAwayScore) &&
      parsedAwayScore >= 0;

    let status: GameStatus = 'LOCKED';
    let actualHomeScore: number | null = null;
    let actualAwayScore: number | null = null;

    if (!homeTeam || !awayTeam || homeTeam === awayTeam || !kickoffAt) {
      status = 'LOCKED';
    } else if (
      (state === 'post' || completed) &&
      hasValidScores &&
      (round === 'REGULAR_SEASON' || parsedHomeScore !== parsedAwayScore)
    ) {
      status = 'FINISHED';
      actualHomeScore = parsedHomeScore;
      actualAwayScore = parsedAwayScore;
    } else if (state === 'in') {
      status = 'IN_PROGRESS';
    } else {
      status = 'OPEN';
    }

    const conference = inferConference(homeTeam, awayTeam);

    return {
      external_game_id: `espn:${event.id}`,
      round,
      round_order: baseOrder + idx + 1,
      season_type: seasonType,
      week_number: weekNumber,
      conference,
      label: buildGameLabel(round, weekNumber, conference),
      home_team: homeTeam,
      away_team: awayTeam,
      home_seed: homeSeed,
      away_seed: awaySeed,
      kickoff_at: kickoffAt,
      status,
      actual_home_score: actualHomeScore,
      actual_away_score: actualAwayScore,
    };
  });
}

export function getWeeksForScope(scope: CompetitionScope): WeekSpec[] {
  const regularWeeks: WeekSpec[] = Array.from({ length: 18 }, (_, i) => ({
    seasonType: 2 as const,
    week: i + 1,
  }));
  const playoffWeeks: WeekSpec[] = [
    { seasonType: 3, week: 1 },
    { seasonType: 3, week: 2 },
    { seasonType: 3, week: 3 },
    { seasonType: 3, week: 5 },
  ];

  if (scope === 'REGULAR_SEASON') return regularWeeks;
  if (scope === 'PLAYOFFS') return playoffWeeks;
  return [...regularWeeks, ...playoffWeeks];
}

async function fetchEspnWeek(seasonYear: number, spec: WeekSpec): Promise<ParsedEspnGame[]> {
  const url = `${ESPN_SCOREBOARD_URL}?dates=${seasonYear}&seasontype=${spec.seasonType}&week=${spec.week}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'nfl-friends-pickem/1.0',
    },
  });
  if (!res.ok) {
    throw new Error(`ESPN API returned HTTP ${res.status} for ${url}`);
  }
  const payload = (await res.json()) as EspnScoreboardResponse;
  return parseEspnScoreboardEvents(payload, spec.seasonType, spec.week);
}

async function fetchCurrentEspnWeek(): Promise<WeekSpec | null> {
  try {
    const res = await fetch(ESPN_SCOREBOARD_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'nfl-friends-pickem/1.0',
      },
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as EspnScoreboardResponse;
    const st = payload.season?.type;
    const wk = payload.week?.number;
    if ((st === 2 || st === 3) && typeof wk === 'number') {
      return { seasonType: st, week: wk };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWeeksIntoMap(
  seasonYear: number,
  weeks: WeekSpec[],
): Promise<Map<string, ParsedEspnGame[]>> {
  const weekMap = new Map<string, ParsedEspnGame[]>();
  const chunkSize = 6;

  for (let i = 0; i < weeks.length; i += chunkSize) {
    const chunk = weeks.slice(i, i + chunkSize);
    const settled = await Promise.allSettled(
      chunk.map(async (spec) => ({
        key: `${spec.seasonType}-${spec.week}`,
        games: await fetchEspnWeek(seasonYear, spec),
      })),
    );
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        weekMap.set(item.value.key, item.value.games);
      } else {
        console.warn('ESPN week fetch failed:', item.reason);
      }
    }
  }

  return weekMap;
}

export async function fetchEspnGamesForScope(
  seasonYear: number,
  scope: CompetitionScope,
  onlyWeeks?: WeekSpec[],
): Promise<ParsedEspnGame[]> {
  const weeks = onlyWeeks ?? getWeeksForScope(scope);
  const weekMap = await fetchWeeksIntoMap(seasonYear, weeks);
  const results: ParsedEspnGame[] = [];
  for (const list of weekMap.values()) {
    results.push(...list);
  }
  return results.sort((a, b) => a.round_order - b.round_order);
}

async function determineTargetedWeeks(
  db: D1Database,
  pool: PoolRow,
  currentWeekHint?: WeekSpec | null,
): Promise<WeekSpec[]> {
  if (pool.competition_scope === 'PLAYOFFS') {
    return getWeeksForScope('PLAYOFFS');
  }

  const weekSet = new Map<string, WeekSpec>();
  const add = (spec: WeekSpec) => {
    if (spec.seasonType === 3 && spec.week === 4) return;
    if (pool.competition_scope === 'REGULAR_SEASON' && spec.seasonType === 3) return;
    weekSet.set(`${spec.seasonType}-${spec.week}`, spec);
  };

  const current = currentWeekHint !== undefined ? currentWeekHint : await fetchCurrentEspnWeek();
  if (current) {
    add(current);
    if (current.seasonType === 2 && current.week > 1) {
      add({ seasonType: 2, week: current.week - 1 });
    }
    if (current.seasonType === 2 && current.week < 18) {
      add({ seasonType: 2, week: current.week + 1 });
    }
  }

  const { results: activeWeeks } = await db
    .prepare(
      `SELECT DISTINCT season_type, week_number
       FROM games
       WHERE pool_id = ? AND status IN ('OPEN', 'IN_PROGRESS')
       LIMIT 6`,
    )
    .bind(pool.id)
    .all<{ season_type: 2 | 3; week_number: number }>();

  for (const row of activeWeeks) {
    const espnWeek = row.season_type === 3 && row.week_number === 4 ? 5 : row.week_number;
    add({ seasonType: row.season_type, week: espnWeek });
  }

  if (pool.competition_scope === 'FULL_SEASON') {
    for (const pw of getWeeksForScope('PLAYOFFS')) {
      add(pw);
    }
  }

  if (weekSet.size === 0) {
    return getWeeksForScope(pool.competition_scope);
  }

  return Array.from(weekSet.values());
}

export interface SyncResult {
  synced_games: number;
  newly_scored_games: number;
  last_synced_at: string;
}

async function applyEspnGamesToPool(
  db: D1Database,
  pool: PoolRow,
  espnGames: ParsedEspnGame[],
): Promise<SyncResult> {
  const nowIso = new Date().toISOString();

  if (espnGames.length === 0) {
    await db
      .prepare('UPDATE pools SET last_synced_at = ?, updated_at = ? WHERE id = ?')
      .bind(nowIso, nowIso, pool.id)
      .run();
    return { synced_games: 0, newly_scored_games: 0, last_synced_at: nowIso };
  }

  const { results: existingRows } = await db
    .prepare(
      `SELECT id, external_game_id, round, round_order, season_type, week_number,
              conference, label, home_team, away_team, home_seed, away_seed,
              kickoff_at, status, actual_home_score, actual_away_score
       FROM games
       WHERE pool_id = ?`,
    )
    .bind(pool.id)
    .all<{
      id: string;
      external_game_id: string | null;
      round: GameRound;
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
    }>();

  const existingByExt = new Map(
    existingRows
      .filter((r) => Boolean(r.external_game_id))
      .map((r) => [r.external_game_id!, r]),
  );

  const upsertStatements: D1PreparedStatement[] = [];
  const gamesToScore: Array<{
    gameId: string;
    round: GameRound;
    actual_home_score: number;
    actual_away_score: number;
  }> = [];

  for (const g of espnGames) {
    const existing = existingByExt.get(g.external_game_id);
    if (existing?.status === 'FINISHED' && g.status !== 'FINISHED') {
      continue;
    }

    const isUnchanged =
      existing !== undefined &&
      existing.round === g.round &&
      existing.round_order === g.round_order &&
      existing.season_type === g.season_type &&
      existing.week_number === g.week_number &&
      existing.conference === g.conference &&
      existing.label === g.label &&
      existing.home_team === g.home_team &&
      existing.away_team === g.away_team &&
      existing.home_seed === g.home_seed &&
      existing.away_seed === g.away_seed &&
      existing.kickoff_at === g.kickoff_at &&
      existing.status === g.status &&
      existing.actual_home_score === g.actual_home_score &&
      existing.actual_away_score === g.actual_away_score;

    if (isUnchanged) {
      continue;
    }

    const gameId = existing?.id ?? crypto.randomUUID();
    upsertStatements.push(
      db
        .prepare(
          `INSERT INTO games (
             id, pool_id, external_game_id, round, round_order, season_type, week_number,
             conference, label, home_team, away_team, home_seed, away_seed,
             kickoff_at, status, actual_home_score, actual_away_score, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(pool_id, external_game_id) DO UPDATE SET
             round = excluded.round,
             round_order = excluded.round_order,
             season_type = excluded.season_type,
             week_number = excluded.week_number,
             conference = excluded.conference,
             label = excluded.label,
             home_team = excluded.home_team,
             away_team = excluded.away_team,
             home_seed = excluded.home_seed,
             away_seed = excluded.away_seed,
             kickoff_at = excluded.kickoff_at,
             status = excluded.status,
             actual_home_score = excluded.actual_home_score,
             actual_away_score = excluded.actual_away_score,
             updated_at = excluded.updated_at`,
        )
        .bind(
          gameId,
          pool.id,
          g.external_game_id,
          g.round,
          g.round_order,
          g.season_type,
          g.week_number,
          g.conference,
          g.label,
          g.home_team,
          g.away_team,
          g.home_seed,
          g.away_seed,
          g.kickoff_at,
          g.status,
          g.actual_home_score,
          g.actual_away_score,
          nowIso,
          nowIso,
        ),
    );

    if (
      g.status === 'FINISHED' &&
      g.actual_home_score !== null &&
      g.actual_away_score !== null
    ) {
      const scoreChanged =
        !existing ||
        existing.status !== 'FINISHED' ||
        existing.actual_home_score !== g.actual_home_score ||
        existing.actual_away_score !== g.actual_away_score;
      if (scoreChanged) {
        gamesToScore.push({
          gameId,
          round: g.round,
          actual_home_score: g.actual_home_score,
          actual_away_score: g.actual_away_score,
        });
      }
    }
  }

  const batchChunk = 40;
  for (let i = 0; i < upsertStatements.length; i += batchChunk) {
    await db.batch(upsertStatements.slice(i, i + batchChunk));
  }

  // Score predictions for newly finished / updated games (single pool-wide query, no N+1)
  let newlyScoredGames = 0;
  if (gamesToScore.length > 0) {
    const scoringConfig = parseScoringConfig(pool.scoring_config_json);
    const predUpdates: D1PreparedStatement[] = [];

    const { results: allPoolPreds } = await db
      .prepare('SELECT * FROM predictions WHERE pool_id = ?')
      .bind(pool.id)
      .all<PredictionRow>();

    if (allPoolPreds.length > 0) {
      const predsByGame = new Map<string, PredictionRow[]>();
      for (const p of allPoolPreds) {
        const list = predsByGame.get(p.game_id) ?? [];
        list.push(p);
        predsByGame.set(p.game_id, list);
      }

      for (const finished of gamesToScore) {
        const preds = predsByGame.get(finished.gameId);
        if (!preds || preds.length === 0) continue;

        const results = calculateGamePoints(
          {
            actual_home_score: finished.actual_home_score,
            actual_away_score: finished.actual_away_score,
          },
          preds.map((p) => ({
            user_id: p.user_id,
            predicted_home_score: p.predicted_home_score,
            predicted_away_score: p.predicted_away_score,
          })),
          scoringConfig,
          { allowActualTie: finished.round === 'REGULAR_SEASON', round: finished.round },
        );

        newlyScoredGames += 1;
        for (const r of results) {
          predUpdates.push(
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
                pool.id,
                finished.gameId,
                r.user_id,
              ),
          );
        }
      }
    }

    for (let i = 0; i < predUpdates.length; i += batchChunk) {
      await db.batch(predUpdates.slice(i, i + batchChunk));
    }
  }

  await db
    .prepare('UPDATE pools SET last_synced_at = ?, updated_at = ? WHERE id = ?')
    .bind(nowIso, nowIso, pool.id)
    .run();

  return {
    synced_games: espnGames.length,
    newly_scored_games: newlyScoredGames,
    last_synced_at: nowIso,
  };
}

export async function syncPoolGamesFromEspn(
  db: D1Database,
  pool: PoolRow,
  opts: { targeted?: boolean } = {},
): Promise<SyncResult> {
  const weeks = opts.targeted
    ? await determineTargetedWeeks(db, pool)
    : getWeeksForScope(pool.competition_scope);

  const espnGames = await fetchEspnGamesForScope(pool.season_year, pool.competition_scope, weeks);
  return applyEspnGamesToPool(db, pool, espnGames);
}

/**
 * Deduplicates ESPN scoreboard fetches across all pools sharing the same season_year.
 * Critical for Cloudflare Workers cron subrequest limits.
 */
export async function syncPoolsBatchFromEspn(
  db: D1Database,
  pools: PoolRow[],
): Promise<void> {
  if (pools.length === 0) return;

  const currentWeekHint = await fetchCurrentEspnWeek();
  const poolsBySeason = new Map<number, PoolRow[]>();
  for (const pool of pools) {
    const list = poolsBySeason.get(pool.season_year) ?? [];
    list.push(pool);
    poolsBySeason.set(pool.season_year, list);
  }

  for (const [seasonYear, seasonPools] of poolsBySeason.entries()) {
    const uniqueWeeks = new Map<string, WeekSpec>();
    const weeksPerPool = new Map<string, WeekSpec[]>();

    for (const pool of seasonPools) {
      const weeks = await determineTargetedWeeks(db, pool, currentWeekHint);
      weeksPerPool.set(pool.id, weeks);
      for (const spec of weeks) {
        uniqueWeeks.set(`${spec.seasonType}-${spec.week}`, spec);
      }
    }

    const weekCache = await fetchWeeksIntoMap(seasonYear, Array.from(uniqueWeeks.values()));

    for (const pool of seasonPools) {
      try {
        const weeks = weeksPerPool.get(pool.id) ?? [];
        const poolGames: ParsedEspnGame[] = [];
        for (const spec of weeks) {
          const games = weekCache.get(`${spec.seasonType}-${spec.week}`);
          if (games) poolGames.push(...games);
        }
        poolGames.sort((a, b) => a.round_order - b.round_order);
        await applyEspnGamesToPool(db, pool, poolGames);
      } catch (err) {
        console.warn(`Batch ESPN sync failed for pool ${pool.id}:`, err);
      }
    }
  }
}
