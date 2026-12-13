import { describe, expect, it } from 'vitest';
import { normalizeEspnTeamCode } from './nflTeams.ts';
import { calculateGamePoints, DEFAULT_SCORING_CONFIG } from './scoring.ts';

describe('calculateGamePoints', () => {
  it('awards winner + exact score (3 + 4 = 7 pts) and excludes Tier 2 and Tier 3', () => {
    const results = calculateGamePoints(
      { actual_home_score: 27, actual_away_score: 20 },
      [{ user_id: 'u1', predicted_home_score: 27, predicted_away_score: 20 }],
    );

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      user_id: 'u1',
      hit_winner: true,
      score_tier: 'EXACT_SCORE',
      points_winner: 3,
      points_score_bonus: 4,
      points_total: 7,
    });
    expect(results[0].reasons).toHaveLength(2);
  });

  it('awards winner + one team exact (3 + 2 = 5 pts) and excludes Tier 3', () => {
    const results = calculateGamePoints(
      { actual_home_score: 27, actual_away_score: 20 },
      [{ user_id: 'u1', predicted_home_score: 27, predicted_away_score: 17 }],
    );

    expect(results[0]).toMatchObject({
      hit_winner: true,
      score_tier: 'ONE_TEAM_EXACT',
      points_winner: 3,
      points_score_bonus: 2,
      points_total: 5,
    });
  });

  it('awards Tier 2 even when user misses the winner (24x20 vs 24x31 -> 2 pts)', () => {
    const results = calculateGamePoints(
      { actual_home_score: 24, actual_away_score: 31 },
      [{ user_id: 'u1', predicted_home_score: 24, predicted_away_score: 20 }],
    );

    expect(results[0]).toMatchObject({
      hit_winner: false,
      score_tier: 'ONE_TEAM_EXACT',
      points_winner: 0,
      points_score_bonus: 2,
      points_total: 2,
    });
  });

  describe('Tier 3: FIXED_MARGIN mode', () => {
    it('awards +1 when within ±2 on one team', () => {
      const results = calculateGamePoints(
        { actual_home_score: 28, actual_away_score: 21 },
        [{ user_id: 'u1', predicted_home_score: 30, predicted_away_score: 10 }],
      );

      expect(results[0]).toMatchObject({
        hit_winner: true,
        score_tier: 'CLOSE_MARGIN',
        points_winner: 3,
        points_score_bonus: 1,
        points_total: 4,
      });
    });

    it('awards +1 only ONCE even if both teams are within ±2 without exact', () => {
      const results = calculateGamePoints(
        { actual_home_score: 28, actual_away_score: 21 },
        [{ user_id: 'u1', predicted_home_score: 27, predicted_away_score: 23 }],
      );

      expect(results[0]).toMatchObject({
        hit_winner: true,
        score_tier: 'CLOSE_MARGIN',
        points_winner: 3,
        points_score_bonus: 1,
        points_total: 4,
      });
    });

    it('awards 0 score bonus when difference is > 2 on both teams', () => {
      const results = calculateGamePoints(
        { actual_home_score: 28, actual_away_score: 21 },
        [{ user_id: 'u1', predicted_home_score: 31, predicted_away_score: 17 }],
      );

      expect(results[0]).toMatchObject({
        hit_winner: true,
        score_tier: 'NONE',
        points_winner: 3,
        points_score_bonus: 0,
        points_total: 3,
      });
    });
  });

  describe('Tier 3: CLOSEST_POOL mode', () => {
    const closestConfig = {
      ...DEFAULT_SCORING_CONFIG,
      tier3_mode: 'CLOSEST_POOL' as const,
    };

    it('awards +1 to the closest user(s) when nobody hit any exact team score', () => {
      const results = calculateGamePoints(
        { actual_home_score: 30, actual_away_score: 20 },
        [
          { user_id: 'u1', predicted_home_score: 28, predicted_away_score: 14 }, // min diff 2
          { user_id: 'u2', predicted_home_score: 25, predicted_away_score: 18 }, // min diff 2 (tie!)
          { user_id: 'u3', predicted_home_score: 24, predicted_away_score: 10 }, // min diff 6
        ],
        closestConfig,
      );

      expect(results.find((r) => r.user_id === 'u1')).toMatchObject({
        score_tier: 'CLOSEST_POOL',
        points_score_bonus: 1,
        points_total: 4,
      });
      expect(results.find((r) => r.user_id === 'u2')).toMatchObject({
        score_tier: 'CLOSEST_POOL',
        points_score_bonus: 1,
        points_total: 4,
      });
      expect(results.find((r) => r.user_id === 'u3')).toMatchObject({
        score_tier: 'NONE',
        points_score_bonus: 0,
        points_total: 3,
      });
    });

    it('does NOT award CLOSEST_POOL if anyone in the pool hit exact score or 1 team exact', () => {
      const results = calculateGamePoints(
        { actual_home_score: 30, actual_away_score: 20 },
        [
          { user_id: 'u1', predicted_home_score: 30, predicted_away_score: 17 }, // Tier 2 exact on home
          { user_id: 'u2', predicted_home_score: 29, predicted_away_score: 19 }, // diff 1, but pool already has exact team
        ],
        closestConfig,
      );

      expect(results.find((r) => r.user_id === 'u1')?.score_tier).toBe('ONE_TEAM_EXACT');
      expect(results.find((r) => r.user_id === 'u2')).toMatchObject({
        score_tier: 'NONE',
        points_score_bonus: 0,
        points_total: 3,
      });
    });
  });

  it('supports custom scoring weights', () => {
    const results = calculateGamePoints(
      { actual_home_score: 24, actual_away_score: 17 },
      [{ user_id: 'u1', predicted_home_score: 24, predicted_away_score: 17 }],
      { points_winner: 5, points_exact_score: 10 },
    );

    expect(results[0]).toMatchObject({
      points_winner: 5,
      points_score_bonus: 10,
      points_total: 15,
    });
  });

  it('throws on tied actual score by default, allows tie when allowActualTie is true, and returns [] for empty predictions', () => {
    expect(() =>
      calculateGamePoints({ actual_home_score: 20, actual_away_score: 20 }, []),
    ).toThrow();

    const tieResults = calculateGamePoints(
      { actual_home_score: 20, actual_away_score: 20 },
      [{ user_id: 'u1', predicted_home_score: 20, predicted_away_score: 17 }],
      DEFAULT_SCORING_CONFIG,
      { allowActualTie: true },
    );
    expect(tieResults[0]).toMatchObject({
      hit_winner: false,
      points_winner: 0,
      score_tier: 'ONE_TEAM_EXACT',
      points_score_bonus: 2,
      points_total: 2,
    });

    expect(
      calculateGamePoints({ actual_home_score: 24, actual_away_score: 20 }, []),
    ).toEqual([]);
  });

  it('normalizes ESPN team abbreviations and maps TBD to null', () => {
    expect(normalizeEspnTeamCode('WSH')).toBe('WAS');
    expect(normalizeEspnTeamCode('JAC')).toBe('JAX');
    expect(normalizeEspnTeamCode('LA')).toBe('LAR');
    expect(normalizeEspnTeamCode('KC')).toBe('KC');
    expect(normalizeEspnTeamCode('TBD')).toBeNull();
    expect(normalizeEspnTeamCode('AFC')).toBeNull();
  });

  describe('PER_TEAM stacking & round_multipliers (Bolão 2026 rules)', () => {
    const bolao2026 = {
      ...DEFAULT_SCORING_CONFIG,
      bonus_stacking_mode: 'PER_TEAM' as const,
      round_multipliers: {
        REGULAR_SEASON: 1,
        WILD_CARD: 1,
        DIVISIONAL: 1,
        CONFERENCE: 1,
        SUPER_BOWL: 2,
      },
    };

    it('stacks 1 team exact + other team close (Bears 31x27 Packers, pick 29x27 -> 3+2+1 = 6 pts)', () => {
      const results = calculateGamePoints(
        { actual_home_score: 27, actual_away_score: 31 },
        [{ user_id: 'johnny', predicted_home_score: 27, predicted_away_score: 29 }],
        bolao2026,
        { round: 'WILD_CARD' },
      );

      expect(results[0]).toMatchObject({
        hit_winner: true,
        score_tier: 'ONE_TEAM_EXACT',
        points_winner: 3,
        points_score_bonus: 3,
        points_total: 6,
      });
      expect(results[0].reasons).toHaveLength(3);
    });

    it('stacks close margin on both teams (49ers 17x20 Rams, pick 16x21 -> 3+1+1 = 5 pts)', () => {
      const results = calculateGamePoints(
        { actual_home_score: 20, actual_away_score: 17 },
        [{ user_id: 'dani', predicted_home_score: 21, predicted_away_score: 16 }],
        bolao2026,
        { round: 'CONFERENCE' },
      );

      expect(results[0]).toMatchObject({
        hit_winner: true,
        score_tier: 'CLOSE_MARGIN',
        points_winner: 3,
        points_score_bonus: 2,
        points_total: 5,
      });
    });

    it('applies 2x multiplier on Super Bowl (Seahawks 29x13 Patriots, pick 27x13 -> 6+4+2 = 12 pts)', () => {
      const results = calculateGamePoints(
        { actual_home_score: 13, actual_away_score: 29 },
        [
          { user_id: 'ted', predicted_home_score: 13, predicted_away_score: 27 },
          { user_id: 'exact', predicted_home_score: 13, predicted_away_score: 29 },
        ],
        bolao2026,
        { round: 'SUPER_BOWL' },
      );

      expect(results.find((r) => r.user_id === 'ted')).toMatchObject({
        points_winner: 6,
        points_score_bonus: 6,
        points_total: 12,
      });
      expect(results.find((r) => r.user_id === 'exact')).toMatchObject({
        score_tier: 'EXACT_SCORE',
        points_winner: 6,
        points_score_bonus: 8,
        points_total: 14,
      });
    });
  });
});
