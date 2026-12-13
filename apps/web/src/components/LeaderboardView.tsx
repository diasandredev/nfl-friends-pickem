import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Crown, Medal, Trophy, Users } from 'lucide-react';
import {
  PLAYOFF_ONLY_ROUNDS,
  PLAYOFF_ROUND_LABELS,
  type GameDTO,
  type LeaderboardEntryDTO,
  type PlayoffRound,
} from '@nfl-pickem/shared';
import { api } from '@/lib/api';

interface LeaderboardViewProps {
  poolId: string;
  entries: LeaderboardEntryDTO[];
  games: GameDTO[];
  currentUserId: string;
  inviteCode?: string;
  onCopyInvite?: () => void;
}

type LeaderboardFilter =
  | { key: 'ALL'; label: string }
  | { key: string; label: string; round: PlayoffRound; week?: number };

const PlayerAvatar: React.FC<{ name: string; avatarUrl: string | null; highlight?: boolean }> = ({
  name,
  avatarUrl,
  highlight = false,
}) => {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`h-9 w-9 shrink-0 rounded-full border object-cover ${
          highlight ? 'border-amber-400/60' : 'border-[#2B3445]'
        }`}
      />
    );
  }
  return (
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
        highlight
          ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
          : 'border-[#2B3445] bg-[#181D27] text-slate-200'
      }`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
};

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  poolId,
  entries,
  games,
  currentUserId,
  inviteCode,
  onCopyInvite,
}) => {
  const [selectedKey, setSelectedKey] = useState<string>('ALL');

  const filterOptions = useMemo<LeaderboardFilter[]>(() => {
    const opts: LeaderboardFilter[] = [{ key: 'ALL', label: 'Geral' }];
    const finishedRegWeeks = Array.from(
      new Set(
        games
          .filter((g) => g.round === 'REGULAR_SEASON' && g.status === 'FINISHED')
          .map((g) => g.week_number),
      ),
    ).sort((a, b) => a - b);

    for (const w of finishedRegWeeks) {
      opts.push({ key: `REG-${w}`, label: `Sem ${w}`, round: 'REGULAR_SEASON', week: w });
    }

    for (const r of PLAYOFF_ONLY_ROUNDS) {
      if (games.some((g) => g.round === r && g.status === 'FINISHED')) {
        opts.push({
          key: r,
          label: r === 'CONFERENCE' ? 'Conference' : PLAYOFF_ROUND_LABELS[r],
          round: r,
        });
      }
    }

    return opts;
  }, [games]);

  const activeFilter = useMemo(
    () => filterOptions.find((f) => f.key === selectedKey) ?? filterOptions[0],
    [filterOptions, selectedKey],
  );

  const isFiltered = activeFilter.key !== 'ALL' && 'round' in activeFilter;

  const filteredQuery = useQuery({
    queryKey: ['leaderboard', poolId, activeFilter.key],
    queryFn: () =>
      api.getLeaderboard(
        poolId,
        'round' in activeFilter
          ? { round: activeFilter.round, week: activeFilter.week }
          : undefined,
      ),
    enabled: isFiltered,
  });

  const displayedEntries = isFiltered
    ? (filteredQuery.data?.leaderboard ?? entries)
    : entries;

  const leaderPoints = displayedEntries[0]?.total_points ?? 0;
  const showPodium = displayedEntries.length >= 3 && leaderPoints > 0;
  const myEntry = displayedEntries.find((e) => e.user_id === currentUserId) ?? null;
  const maxScoredGames = displayedEntries.reduce((max, e) => Math.max(max, e.games_scored), 0);

  const podiumOrder = showPodium
    ? [
        { entry: displayedEntries[1], spot: 2, orderClass: 'sm:order-1' },
        { entry: displayedEntries[0], spot: 1, orderClass: 'sm:order-2' },
        { entry: displayedEntries[2], spot: 3, orderClass: 'sm:order-3' },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Week / Round Filter Strip (shown once at least 1 game is finished) */}
      {filterOptions.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {filterOptions.map((opt) => {
            const active = opt.key === activeFilter.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelectedKey(opt.key)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-white text-[#0B0D11]'
                    : 'border border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Top Section: Full-width Summary Strip OR Balanced 3-Seat Podium */}
      {showPodium ? (
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          {podiumOrder.map(({ entry, spot, orderClass }) => {
            const isFirst = spot === 1;
            const isMe = entry.user_id === currentUserId;
            return (
              <div
                key={entry.user_id}
                className={`broadcast-card relative overflow-hidden rounded-2xl p-4 ${orderClass} ${
                  isFirst ? 'border-amber-500/45 sm:py-5' : ''
                }`}
              >
                <div
                  className={`absolute inset-x-0 top-0 h-[2px] ${
                    spot === 1
                      ? 'bg-amber-400'
                      : spot === 2
                        ? 'bg-slate-400'
                        : 'bg-orange-400'
                  }`}
                />
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      spot === 1
                        ? 'bg-amber-500/15 text-amber-300'
                        : spot === 2
                          ? 'bg-[#1D2432] text-slate-200'
                          : 'bg-orange-500/15 text-orange-300'
                    }`}
                  >
                    {spot === 1 ? (
                      <Crown className="h-3.5 w-3.5" />
                    ) : (
                      <Medal className="h-3.5 w-3.5" />
                    )}
                    #{entry.rank}
                  </span>

                  <div className="flex items-baseline gap-1 tabular-nums">
                    <span className="font-display text-3xl font-extrabold leading-none text-white">
                      {entry.total_points}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">pts</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2.5">
                  <PlayerAvatar
                    name={entry.name}
                    avatarUrl={entry.avatar_url}
                    highlight={isFirst}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">
                      {entry.name}{' '}
                      {isMe ? (
                        <span className="text-xs font-normal text-emerald-400">• você</span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {entry.exact_scores} cravado{entry.exact_scores === 1 ? '' : 's'} •{' '}
                      {entry.winner_hits} vencedor{entry.winner_hits === 1 ? '' : 'es'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="broadcast-card overflow-hidden rounded-2xl">
          <div className="grid grid-cols-2 divide-x divide-y divide-[#222936] sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Sua Posição
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-amber-300 tabular-nums">
                {myEntry ? `#${myEntry.rank}` : '—'}
              </div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Seus Pontos
              </div>
              <div className="mt-1 flex items-baseline gap-1 tabular-nums">
                <span className="font-display text-2xl font-extrabold text-white">
                  {myEntry?.total_points ?? 0}
                </span>
                <span className="text-xs text-slate-400">pts</span>
              </div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Jogos Pontuados
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {maxScoredGames}
              </div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Participantes
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {displayedEntries.length}
              </div>
            </div>
          </div>

          {displayedEntries.length === 1 && inviteCode ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#222936] bg-[#0D1017] px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-slate-400">
                <Users className="h-3.5 w-3.5 text-slate-500" />
                Você ainda é o único participante — compartilhe o código para disputar com amigos.
              </span>
              {onCopyInvite ? (
                <button
                  type="button"
                  onClick={onCopyInvite}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3445] bg-[#161B24] px-2.5 py-1 font-mono text-[11px] font-bold text-amber-300 transition hover:border-[#3B475C]"
                >
                  <Copy className="h-3 w-3" /> {inviteCode}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Full Editorial Standings Table */}
      <div className="broadcast-card overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#222936] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-white">
              {isFiltered ? `Ranking • ${activeFilter.label}` : 'Classificação Geral'}
            </h3>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {displayedEntries.length} participante{displayedEntries.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#222936] bg-[#0D1017] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="w-14 px-4 py-3">Pos</th>
                <th className="px-3 py-3">Jogador</th>
                <th className="px-3 py-3 text-center" title="Placares Cravados (+4 pts)">
                  Cravados
                </th>
                <th className="px-3 py-3 text-center" title="Acertou 1 Time Exato (+2 pts)">
                  1 Time
                </th>
                <th
                  className="hidden px-3 py-3 text-center sm:table-cell"
                  title="Bônus de Margem / Mais Próximo (+1 pt)"
                >
                  Margem
                </th>
                <th className="px-3 py-3 text-center" title="Acertos de Vencedor (+3 pts)">
                  Vencedores
                </th>
                <th className="px-4 py-3 text-right">Pontos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222936]">
              {displayedEntries.map((entry) => {
                const isMe = entry.user_id === currentUserId;
                const pct =
                  leaderPoints > 0 && entry.total_points > 0
                    ? Math.max(4, Math.round((entry.total_points / leaderPoints) * 100))
                    : 0;

                return (
                  <tr
                    key={entry.user_id}
                    className={isMe ? 'bg-[#171E2B]' : 'hover:bg-[#151A24]'}
                  >
                    <td className="px-4 py-3 font-display text-base font-bold text-slate-300 tabular-nums">
                      {entry.rank}º
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          name={entry.name}
                          avatarUrl={entry.avatar_url}
                          highlight={entry.rank === 1 && leaderPoints > 0}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold text-white">
                              {entry.name}
                            </span>
                            {isMe ? (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Você
                              </span>
                            ) : null}
                            {entry.role === 'ADMIN' ? (
                              <span className="rounded bg-[#1E2534] px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                Comissário
                              </span>
                            ) : null}
                          </div>
                          {pct > 0 ? (
                            <div className="mt-1.5 h-1 w-28 overflow-hidden rounded-full bg-[#1F2736] sm:w-44">
                              <div
                                className={`h-full rounded-full ${
                                  entry.rank === 1 ? 'bg-amber-400' : 'bg-emerald-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-semibold tabular-nums ${
                        entry.exact_scores > 0 ? 'text-amber-300' : 'text-slate-600'
                      }`}
                    >
                      {entry.exact_scores}
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-semibold tabular-nums ${
                        entry.one_team_exact > 0 ? 'text-sky-300' : 'text-slate-600'
                      }`}
                    >
                      {entry.one_team_exact}
                    </td>
                    <td
                      className={`hidden px-3 py-3 text-center font-semibold tabular-nums sm:table-cell ${
                        entry.close_bonuses > 0 ? 'text-emerald-300' : 'text-slate-600'
                      }`}
                    >
                      {entry.close_bonuses}
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-semibold tabular-nums ${
                        entry.winner_hits > 0 ? 'text-slate-200' : 'text-slate-600'
                      }`}
                    >
                      {entry.winner_hits}
                    </td>
                    <td className="px-4 py-3 text-right font-display text-xl font-extrabold text-white tabular-nums">
                      {entry.total_points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[#222936] bg-[#0D1017] px-4 py-2.5 text-[11px] text-slate-500">
          Critério de desempate: Pontos → Placares Cravados → 1 Time Cravado → Acertos de Vencedor.
        </div>
      </div>
    </div>
  );
};
