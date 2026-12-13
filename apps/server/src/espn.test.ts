import { describe, expect, it } from 'vitest';
import { getWeeksForScope, parseEspnScoreboardEvents } from './espn.ts';

describe('ESPN scoreboard parser', () => {
  it('skips week 4 (Pro Bowl) in postseason and maps week 5 to SUPER_BOWL', () => {
    const playoffWeeks = getWeeksForScope('PLAYOFFS');
    expect(playoffWeeks.map((w) => w.week)).toEqual([1, 2, 3, 5]);

    const proBowl = parseEspnScoreboardEvents(
      { events: [{ id: 'pb-1', date: '2027-02-07T20:00Z' }] },
      3,
      4,
    );
    expect(proBowl).toEqual([]);

    const sb = parseEspnScoreboardEvents(
      {
        events: [
          {
            id: 'sb-1',
            date: '2027-02-14T23:30Z',
            status: { type: { state: 'post', completed: true } },
            competitions: [
              {
                competitors: [
                  { homeAway: 'home', score: '31', team: { abbreviation: 'KC' } },
                  { homeAway: 'away', score: '24', team: { abbreviation: 'WSH' } },
                ],
              },
            ],
          },
        ],
      },
      3,
      5,
    );

    expect(sb).toHaveLength(1);
    expect(sb[0]).toMatchObject({
      round: 'SUPER_BOWL',
      week_number: 4,
      home_team: 'KC',
      away_team: 'WAS',
      status: 'FINISHED',
      actual_home_score: 31,
      actual_away_score: 24,
    });
  });

  it('maps TBD playoff matchups to LOCKED with null teams', () => {
    const games = parseEspnScoreboardEvents(
      {
        events: [
          {
            id: '401872910',
            date: '2027-01-16T05:00Z',
            status: { type: { state: 'pre', completed: false } },
            competitions: [
              {
                competitors: [
                  { homeAway: 'home', score: '0', team: { abbreviation: 'TBD' } },
                  { homeAway: 'away', score: '0', team: { abbreviation: 'TBD' } },
                ],
              },
            ],
          },
        ],
      },
      3,
      1,
    );

    expect(games[0]).toMatchObject({
      round: 'WILD_CARD',
      home_team: null,
      away_team: null,
      status: 'LOCKED',
    });
  });

  it('allows regular season tie scores as FINISHED while keeping pre games OPEN', () => {
    const games = parseEspnScoreboardEvents(
      {
        events: [
          {
            id: 'reg-1',
            date: '2026-10-11T17:00Z',
            status: { type: { state: 'post', completed: true } },
            competitions: [
              {
                competitors: [
                  { homeAway: 'home', score: '20', team: { abbreviation: 'BUF' } },
                  { homeAway: 'away', score: '20', team: { abbreviation: 'NE' } },
                ],
              },
            ],
          },
          {
            id: 'reg-2',
            date: '2026-12-13T18:00Z',
            status: { type: { state: 'pre', completed: false } },
            competitions: [
              {
                competitors: [
                  { homeAway: 'home', score: '0', team: { abbreviation: 'NE' } },
                  { homeAway: 'away', score: '0', team: { abbreviation: 'MIN' } },
                ],
              },
            ],
          },
        ],
      },
      2,
      14,
    );

    expect(games[0]).toMatchObject({
      round: 'REGULAR_SEASON',
      week_number: 14,
      status: 'FINISHED',
      actual_home_score: 20,
      actual_away_score: 20,
    });
    expect(games[1]).toMatchObject({
      round: 'REGULAR_SEASON',
      week_number: 14,
      status: 'OPEN',
      actual_home_score: null,
      actual_away_score: null,
    });
  });

  it('maps in-progress ESPN events to IN_PROGRESS without live score telemetry', () => {
    const games = parseEspnScoreboardEvents(
      {
        events: [
          {
            id: 'live-1',
            date: '2026-12-13T18:00Z',
            status: {
              type: {
                state: 'in',
                completed: false,
                shortDetail: 'Q3 - 08:42',
              },
            },
            competitions: [
              {
                competitors: [
                  { homeAway: 'home', score: '21', team: { abbreviation: 'KC' } },
                  { homeAway: 'away', score: '17', team: { abbreviation: 'BUF' } },
                ],
              },
            ],
          },
        ],
      },
      2,
      15,
    );

    expect(games[0]).toMatchObject({
      status: 'IN_PROGRESS',
      actual_home_score: null,
      actual_away_score: null,
    });
  });
});
