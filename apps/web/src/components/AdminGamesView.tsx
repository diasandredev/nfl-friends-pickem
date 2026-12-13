import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Flag,
  History,
  MessageCircle,
  Pencil,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  NFL_TEAMS,
  PLAYOFF_ONLY_ROUNDS,
  PLAYOFF_ROUND_LABELS,
  getTeamByCode,
  getTeamLogoUrl,
  type FinishGameInput,
  type GameDTO,
  type GameStatus,
  type PoolMemberDTO,
  type PoolRole,
  type PoolSummary,
  type PredictionsVisibilityMode,
  type UpdateGameInput,
  type UpdatePoolSettingsInput,
  type UserGameScoreResult,
} from '@nfl-pickem/shared';
import { toast } from 'sonner';
import { getWhatsAppShareUrl } from '@/lib/invite';
import { PoolActivityLog } from './PoolActivityLog';
import { PoolMembersPanel } from './PoolMembersPanel';
import { PoolSettingsPanel } from './PoolSettingsPanel';

interface AdminGamesViewProps {
  pool: PoolSummary;
  members: PoolMemberDTO[];
  currentUserId: string;
  games: GameDTO[];
  visibilityMode: PredictionsVisibilityMode;
  onChangeVisibilityMode: (mode: PredictionsVisibilityMode) => Promise<void>;
  onUpdatePool: (input: UpdatePoolSettingsInput) => Promise<void>;
  onDeletePool: () => Promise<void>;
  onUpdateMemberRole: (userId: string, role: PoolRole) => Promise<void>;
  onRemoveMember: (userId: string) => Promise<void>;
  onToggleReveal: (gameId: string, reveal: boolean) => Promise<void>;
  onUpdateGame: (gameId: string, input: UpdateGameInput) => Promise<void>;
  onFinishGame: (
    gameId: string,
    input: FinishGameInput,
  ) => Promise<{ scoring_results: UserGameScoreResult[] }>;
}

interface BucketOption {
  key: string;
  label: string;
  games: GameDTO[];
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatShortKickoff(iso: string | null): string {
  if (!iso) return 'A definir';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'A definir';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const MiniTeamLogo: React.FC<{ code: string | null }> = ({ code }) => {
  const logo = getTeamLogoUrl(code);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logo]);

  if (!code) {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-dashed border-[#2C3545] bg-[#161B24] font-mono text-[9px] text-slate-500">
        ?
      </span>
    );
  }
  if (!logo || failed) {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#1B2230] font-mono text-[9px] font-bold text-slate-200">
        {code}
      </span>
    );
  }
  return (
    <img
      src={logo}
      alt={code}
      onError={() => setFailed(true)}
      className="h-5 w-5 shrink-0 object-contain"
    />
  );
};

export const AdminGamesView: React.FC<AdminGamesViewProps> = ({
  pool,
  members,
  currentUserId,
  games,
  visibilityMode,
  onChangeVisibilityMode,
  onUpdatePool,
  onDeletePool,
  onUpdateMemberRole,
  onRemoveMember,
  onToggleReveal,
  onUpdateGame,
  onFinishGame,
}) => {
  const [adminSection, setAdminSection] = useState<'games' | 'members' | 'logs' | 'settings'>('games');
  const [expandedPicksGameId, setExpandedPicksGameId] = useState<string | null>(null);
  const [editingGame, setEditingGame] = useState<GameDTO | null>(null);
  const [finishingGame, setFinishingGame] = useState<GameDTO | null>(null);
  const [updatingPolicy, setUpdatingPolicy] = useState(false);
  const [bulkRevealing, setBulkRevealing] = useState(false);
  const [togglingGameId, setTogglingGameId] = useState<string | null>(null);

  const [selectedBucket, setSelectedBucket] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | GameStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const activeBucketBtnRef = useRef<HTMLButtonElement | null>(null);

  const [lastResults, setLastResults] = useState<{
    gameLabel: string;
    results: UserGameScoreResult[];
  } | null>(null);

  // Build ordered buckets: Regular Season weeks + Playoff rounds
  const buckets = useMemo<BucketOption[]>(() => {
    const list: BucketOption[] = [];
    const regWeeks = Array.from(
      new Set(games.filter((g) => g.round === 'REGULAR_SEASON').map((g) => g.week_number)),
    ).sort((a, b) => a - b);

    for (const w of regWeeks) {
      list.push({
        key: `REG-${w}`,
        label: `Sem ${w}`,
        games: games.filter((g) => g.round === 'REGULAR_SEASON' && g.week_number === w),
      });
    }

    for (const r of PLAYOFF_ONLY_ROUNDS) {
      const roundGames = games.filter((g) => g.round === r);
      if (roundGames.length > 0) {
        const shortLabel =
          r === 'CONFERENCE' ? 'Conference' : PLAYOFF_ROUND_LABELS[r];
        list.push({
          key: r,
          label: shortLabel,
          games: roundGames,
        });
      }
    }

    return list;
  }, [games]);

  // Default to the earliest bucket that has an OPEN or IN_PROGRESS game
  useEffect(() => {
    if (buckets.length === 0) return;
    const stillExists = buckets.some((b) => b.key === selectedBucket);
    if (stillExists) return;
    const active = buckets.find((b) =>
      b.games.some((g) => g.status === 'OPEN' || g.status === 'IN_PROGRESS'),
    );
    setSelectedBucket(active?.key ?? buckets[0].key);
  }, [buckets, selectedBucket]);

  useEffect(() => {
    if (adminSection !== 'games' || !selectedBucket) return;
    activeBucketBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [adminSection, selectedBucket, buckets.length]);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let finished = 0;
    let locked = 0;
    for (const g of games) {
      if (g.status === 'OPEN') open += 1;
      else if (g.status === 'IN_PROGRESS') inProgress += 1;
      else if (g.status === 'FINISHED') finished += 1;
      else locked += 1;
    }
    return { open, inProgress, finished, locked };
  }, [games]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredGames = useMemo(() => {
    let base: GameDTO[];
    if (trimmedQuery) {
      base = games.filter((g) => {
        const away = getTeamByCode(g.away_team);
        const home = getTeamByCode(g.home_team);
        const haystack = [
          g.label,
          g.away_team ?? '',
          g.home_team ?? '',
          away ? `${away.city} ${away.name}` : '',
          home ? `${home.city} ${home.name}` : '',
          g.round === 'REGULAR_SEASON' ? `semana ${g.week_number}` : PLAYOFF_ROUND_LABELS[g.round],
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(trimmedQuery);
      });
    } else {
      const bucket = buckets.find((b) => b.key === selectedBucket);
      base = bucket ? bucket.games : games;
    }

    if (statusFilter === 'ALL') return base;
    return base.filter((g) => g.status === statusFilter);
  }, [games, buckets, selectedBucket, trimmedQuery, statusFilter]);

  const hiddenStartedGames = useMemo(
    () => filteredGames.filter((g) => g.has_started && !g.is_revealed),
    [filteredGames],
  );

  const handleBulkReveal = async () => {
    if (hiddenStartedGames.length === 0 || bulkRevealing) return;
    setBulkRevealing(true);
    try {
      for (const g of hiddenStartedGames) {
        await onToggleReveal(g.id, true);
      }
      toast.success(`${hiddenStartedGames.length} jogo(s) liberado(s)!`);
    } finally {
      setBulkRevealing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Matte Commissioner Settings Header */}
      <div className="broadcast-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-amber-400" />
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
                Painel do Comissário
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400 tabular-nums">
              {games.length} jogos no bolão • {counts.open} aberto(s) • {counts.inProgress} em
              andamento • {counts.finished} finalizado(s)
            </p>
          </div>

          {/* Segmented Reveal Policy Control */}
          <div className="flex flex-col gap-1.5 sm:items-end">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Revelação dos Palpites
            </span>
            <div className="inline-flex rounded-xl border border-[#222936] bg-[#0D1017] p-1">
              <button
                type="button"
                disabled={updatingPolicy}
                onClick={async () => {
                  if (visibilityMode === 'AUTO_ON_KICKOFF') return;
                  setUpdatingPolicy(true);
                  try {
                    await onChangeVisibilityMode('AUTO_ON_KICKOFF');
                  } finally {
                    setUpdatingPolicy(false);
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  visibilityMode === 'AUTO_ON_KICKOFF'
                    ? 'bg-white text-[#0B0D11]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Automático no Kickoff
              </button>
              <button
                type="button"
                disabled={updatingPolicy}
                onClick={async () => {
                  if (visibilityMode === 'MANUAL_BY_ADMIN') return;
                  setUpdatingPolicy(true);
                  try {
                    await onChangeVisibilityMode('MANUAL_BY_ADMIN');
                  } finally {
                    setUpdatingPolicy(false);
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  visibilityMode === 'MANUAL_BY_ADMIN'
                    ? 'bg-white text-[#0B0D11]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Manual (jogo a jogo)
              </button>
            </div>
          </div>
        </div>

        {/* Commissioner Sub-Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#222936] pt-3">
          <button
            type="button"
            onClick={() => setAdminSection('games')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              adminSection === 'games'
                ? 'bg-white text-[#0B0D11]'
                : 'border border-[#222936] bg-[#0D1017] text-slate-300 hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5" /> Jogos ({games.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('members')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              adminSection === 'members'
                ? 'bg-white text-[#0B0D11]'
                : 'border border-[#222936] bg-[#0D1017] text-slate-300 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Membros ({members.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('logs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              adminSection === 'logs'
                ? 'bg-white text-[#0B0D11]'
                : 'border border-[#222936] bg-[#0D1017] text-slate-300 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" /> Logs
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('settings')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              adminSection === 'settings'
                ? 'bg-white text-[#0B0D11]'
                : 'border border-[#222936] bg-[#0D1017] text-slate-300 hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5" /> Configurações
          </button>
        </div>
      </div>

      {adminSection === 'members' ? (
        <PoolMembersPanel
          members={members}
          currentUserId={currentUserId}
          onUpdateRole={onUpdateMemberRole}
          onRemoveMember={onRemoveMember}
        />
      ) : null}

      {adminSection === 'logs' ? (
        <PoolActivityLog poolId={pool.id} currentUserId={currentUserId} />
      ) : null}

      {adminSection === 'settings' ? (
        <PoolSettingsPanel
          pool={pool}
          onUpdatePool={onUpdatePool}
          onDeletePool={onDeletePool}
        />
      ) : null}

      {adminSection === 'games' ? (
        <>

      {/* Processed score banner */}
      {lastResults ? (
        <div className="broadcast-card border-emerald-500/40 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Pontuação processada: {lastResults.gameLabel}
            </div>
            <button
              type="button"
              onClick={() => setLastResults(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Ocultar
            </button>
          </div>
          {lastResults.results.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">Nenhum palpite enviado neste jogo.</p>
          ) : (
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {lastResults.results.map((r) => (
                <div
                  key={r.user_id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#222936] bg-[#0D1017] px-3 py-1.5 text-xs"
                >
                  <span className="text-slate-300 tabular-nums">
                    Palpite {r.predicted_away_score}x{r.predicted_home_score} • {r.score_tier}
                  </span>
                  <span className="font-bold text-amber-300 tabular-nums">
                    +{r.points_total} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Week / Round Buckets + Search + Status Filter */}
      <div className="space-y-3">
        {!trimmedQuery && buckets.length > 1 ? (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {buckets.map((b) => {
              const isActive = b.key === selectedBucket;
              const hasLive = b.games.some((g) => g.status === 'IN_PROGRESS');
              const hasOpen = b.games.some((g) => g.status === 'OPEN');
              return (
                <button
                  key={b.key}
                  ref={isActive ? activeBucketBtnRef : undefined}
                  type="button"
                  onClick={() => setSelectedBucket(b.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'bg-white text-[#0B0D11]'
                      : 'border border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
                  }`}
                >
                  <span>{b.label}</span>
                  {hasLive ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  ) : hasOpen && !isActive ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar time em toda a temporada (ex: KC, Bills)..."
              className="w-full rounded-xl border border-[#222936] bg-[#12161E] py-2 pl-8 pr-8 text-xs text-white placeholder:text-slate-500 focus:border-[#3B475C] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: 'Todos' },
                { key: 'OPEN', label: 'Abertos' },
                { key: 'IN_PROGRESS', label: 'Em andamento' },
                { key: 'FINISHED', label: 'Finalizados' },
                { key: 'LOCKED', label: 'Bloqueados' },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  statusFilter === s.key
                    ? 'bg-[#222936] text-white'
                    : 'text-slate-400 hover:bg-[#12161E] hover:text-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}

            {hiddenStartedGames.length > 0 ? (
              <button
                type="button"
                disabled={bulkRevealing}
                onClick={handleBulkReveal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3445] bg-[#161B24] px-3 py-1.5 text-[11px] font-bold text-amber-300 transition hover:border-[#3B475C] disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5" />
                {bulkRevealing
                  ? 'Liberando...'
                  : `Liberar iniciados (${hiddenStartedGames.length})`}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Dense Scannable Command Table */}
      <div className="broadcast-card overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#222936] bg-[#0D1017] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <span>
            {trimmedQuery
              ? `Resultados da busca (${filteredGames.length})`
              : `${buckets.find((b) => b.key === selectedBucket)?.label ?? 'Jogos'} • ${filteredGames.length} jogo(s)`}
          </span>
          <span className="hidden sm:inline">Ações rápidas</span>
        </div>

        {filteredGames.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-400">
            Nenhum jogo encontrado com os filtros atuais.
          </div>
        ) : (
          <div className="divide-y divide-[#222936]">
            {filteredGames.map((game) => {
              const isToggling = togglingGameId === game.id;
              const isExpanded = expandedPicksGameId === game.id;
              const submittedSet = new Set(game.submitted_user_ids);
              const submittedMembers = members.filter((m) => submittedSet.has(m.user_id));
              const pendingMembers = members.filter((m) => !submittedSet.has(m.user_id));

              return (
                <div key={game.id} className="transition hover:bg-[#151A24]">
                  <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    {/* Matchup & Meta */}
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#222936] bg-[#0D1017] px-2 py-1.5">
                        <MiniTeamLogo code={game.away_team} />
                        <span className="font-mono text-[11px] font-bold text-slate-200">
                          {game.away_team ?? 'TBD'}
                        </span>
                        <span className="text-[10px] text-slate-500">@</span>
                        <span className="font-mono text-[11px] font-bold text-slate-200">
                          {game.home_team ?? 'TBD'}
                        </span>
                        <MiniTeamLogo code={game.home_team} />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-semibold text-white">
                            {game.round === 'REGULAR_SEASON'
                              ? `Semana ${game.week_number}`
                              : game.label}
                          </span>
                          <StatusPill game={game} />
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                          <span>{formatShortKickoff(game.kickoff_at)}</span>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPicksGameId(isExpanded ? null : game.id)
                            }
                            className="inline-flex items-center gap-1 font-semibold text-slate-300 transition hover:text-white"
                            title="Ver quem já preencheu e quem falta palpitar (sem revelar placares)"
                          >
                            <Users className="h-3 w-3 text-slate-400" />
                            <span>
                              {submittedMembers.length}/{members.length} palpite
                              {submittedMembers.length === 1 ? '' : 's'}
                            </span>
                            {pendingMembers.length > 0 && game.status === 'OPEN' ? (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                {pendingMembers.length} pendente
                                {pendingMembers.length === 1 ? '' : 's'}
                              </span>
                            ) : null}
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3 text-slate-400" />
                            ) : (
                              <ChevronDown className="h-3 w-3 text-slate-400" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Restrained Compact Actions */}
                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      {game.has_started ? (
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={async () => {
                            setTogglingGameId(game.id);
                            try {
                              await onToggleReveal(game.id, !game.is_revealed);
                            } finally {
                              setTogglingGameId(null);
                            }
                          }}
                          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                            game.is_revealed
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
                              : 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15'
                          }`}
                        >
                          {game.is_revealed ? (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              {isToggling ? '...' : 'Liberado'}
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              {isToggling ? '...' : 'Liberar'}
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="px-2 text-[11px] text-slate-500">Pré-kickoff</span>
                      )}

                      <button
                        type="button"
                        onClick={() => setEditingGame(game)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#262E3D] bg-[#161B24] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-[#3B475C] hover:text-white"
                      >
                        <Pencil className="h-3 w-3 text-slate-400" /> Editar
                      </button>

                      {game.away_team && game.home_team ? (
                        <button
                          type="button"
                          onClick={() => setFinishingGame(game)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#262E3D] bg-[#161B24] px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition hover:border-amber-500/45 hover:bg-amber-500/10"
                        >
                          <Flag className="h-3 w-3" />
                          {game.status === 'FINISHED' ? 'Recalcular' : 'Placar'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Expandable Submission Status Drawer (anti-copy: names only, never scores) */}
                  {isExpanded ? (
                    <div className="border-t border-[#222936] bg-[#0D1017] px-4 py-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                            <Check className="h-3 w-3" /> Já palpitaram ({submittedMembers.length})
                          </div>
                          {submittedMembers.length === 0 ? (
                            <p className="text-[11px] text-slate-500">Ninguém enviou ainda.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {submittedMembers.map((m) => (
                                <span
                                  key={m.user_id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-200"
                                >
                                  <Check className="h-2.5 w-2.5" /> {m.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              <Clock className="h-3 w-3" /> Faltam palpitar ({pendingMembers.length})
                            </span>
                            {pendingMembers.length > 0 && game.status === 'OPEN' ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  const matchupLabel =
                                    game.away_team && game.home_team
                                      ? `${game.away_team} @ ${game.home_team}`
                                      : game.label;
                                  const names = pendingMembers.map((m) => m.name).join(', ');
                                  const text = [
                                    `🏈 *${pool.name}* — Lembrete de palpite!`,
                                    `Jogo: *${matchupLabel}* (${formatShortKickoff(game.kickoff_at)})`,
                                    `Ainda faltam enviar: ${names}`,
                                    `Acesse: ${window.location.origin}/pools/${pool.id}`,
                                  ].join('\n');
                                  await navigator.clipboard.writeText(text).catch(() => undefined);
                                  window.open(
                                    getWhatsAppShareUrl(text),
                                    '_blank',
                                    'noopener,noreferrer',
                                  );
                                  toast.success('Lembrete copiado e aberto no WhatsApp!');
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                              >
                                <MessageCircle className="h-3 w-3" /> Cobrar no WhatsApp
                              </button>
                            ) : null}
                          </div>
                          {pendingMembers.length === 0 ? (
                            <p className="text-[11px] text-emerald-300">
                              Todos os participantes já enviaram palpite!
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {pendingMembers.map((m) => (
                                <span
                                  key={m.user_id}
                                  className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200"
                                >
                                  {m.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="mt-2.5 text-[10px] text-slate-500">
                        Os placares individuais permanecem ocultos até o kickoff/liberação — mesmo
                        para o Comissário.
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Game Modal */}
      {editingGame ? (
        <EditGameModal
          game={editingGame}
          onClose={() => setEditingGame(null)}
          onSave={async (input) => {
            await onUpdateGame(editingGame.id, input);
            setEditingGame(null);
          }}
        />
      ) : null}

      {/* Finish Game Modal */}
      {finishingGame ? (
        <FinishGameModal
          game={finishingGame}
          onClose={() => setFinishingGame(null)}
          onConfirm={async (input) => {
            const res = await onFinishGame(finishingGame.id, input);
            setLastResults({
              gameLabel:
                finishingGame.round === 'REGULAR_SEASON'
                  ? `Semana ${finishingGame.week_number} (${finishingGame.away_team} @ ${finishingGame.home_team})`
                  : finishingGame.label,
              results: res.scoring_results,
            });
            setFinishingGame(null);
          }}
        />
      ) : null}
        </>
      ) : null}
    </div>
  );
};

const StatusPill: React.FC<{ game: GameDTO }> = ({ game }) => {
  if (game.status === 'OPEN') {
    return (
      <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
        Aberto
      </span>
    );
  }
  if (game.status === 'IN_PROGRESS') {
    return (
      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
        Em andamento
      </span>
    );
  }
  if (game.status === 'FINISHED') {
    return (
      <span className="rounded bg-[#1B2230] px-1.5 py-0.5 text-[10px] font-bold text-slate-200 tabular-nums">
        Final {game.actual_away_score}–{game.actual_home_score}
      </span>
    );
  }
  return (
    <span className="rounded bg-[#181D27] px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
      Bloqueado
    </span>
  );
};

const EditGameModal: React.FC<{
  game: GameDTO;
  onClose: () => void;
  onSave: (input: UpdateGameInput) => Promise<void>;
}> = ({ game, onClose, onSave }) => {
  const [awayTeam, setAwayTeam] = useState(game.away_team ?? '');
  const [homeTeam, setHomeTeam] = useState(game.home_team ?? '');
  const [awaySeed, setAwaySeed] = useState<string>(game.away_seed ? String(game.away_seed) : '');
  const [homeSeed, setHomeSeed] = useState<string>(game.home_seed ? String(game.home_seed) : '');
  const [kickoffLocal, setKickoffLocal] = useState(toLocalInputValue(game.kickoff_at));
  const [status, setStatus] = useState<Exclude<GameStatus, 'FINISHED'>>(
    game.status === 'FINISHED' ? 'IN_PROGRESS' : game.status,
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'OPEN' && (!awayTeam || !homeTeam || awayTeam === homeTeam || !kickoffLocal)) {
      toast.error('Para status OPEN, selecione dois times diferentes e o horário de kickoff.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        away_team: awayTeam || null,
        home_team: homeTeam || null,
        away_seed: awaySeed ? Number(awaySeed) : null,
        home_seed: homeSeed ? Number(homeSeed) : null,
        kickoff_at: kickoffLocal ? new Date(kickoffLocal).toISOString() : null,
        status,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="broadcast-card w-full max-w-lg overflow-hidden rounded-t-3xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#222936] px-5 py-4">
          <div>
            <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
              Editar Confronto
            </h3>
            <p className="text-xs text-slate-400">
              {game.round === 'REGULAR_SEASON' ? `Semana ${game.week_number}` : game.label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-[#181D27] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                Visitante (Away)
              </label>
              <div className="flex gap-2">
                <select
                  value={awayTeam}
                  onChange={(e) => setAwayTeam(e.target.value)}
                  className="flex-1 rounded-xl border border-[#262E3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                >
                  <option value="">A definir</option>
                  {NFL_TEAMS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.code} — {t.city} {t.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={7}
                  placeholder="Seed"
                  value={awaySeed}
                  onChange={(e) => setAwaySeed(e.target.value)}
                  className="w-16 rounded-xl border border-[#262E3D] bg-[#0D1017] px-2 py-2 text-center text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                Mandante (Home)
              </label>
              <div className="flex gap-2">
                <select
                  value={homeTeam}
                  onChange={(e) => setHomeTeam(e.target.value)}
                  className="flex-1 rounded-xl border border-[#262E3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                >
                  <option value="">A definir</option>
                  {NFL_TEAMS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.code} — {t.city} {t.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={7}
                  placeholder="Seed"
                  value={homeSeed}
                  onChange={(e) => setHomeSeed(e.target.value)}
                  className="w-16 rounded-xl border border-[#262E3D] bg-[#0D1017] px-2 py-2 text-center text-xs text-white"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                Kickoff
              </label>
              <input
                type="datetime-local"
                value={kickoffLocal}
                onChange={(e) => setKickoffLocal(e.target.value)}
                className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Exclude<GameStatus, 'FINISHED'>)}
                className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
              >
                <option value="LOCKED">LOCKED (Bloqueado)</option>
                <option value="OPEN">OPEN (Aberto para palpites)</option>
                <option value="IN_PROGRESS">IN_PROGRESS (Em andamento)</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3 border-t border-[#222936] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] flex-1 rounded-xl border border-[#262E3D] bg-[#161B24] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1E2532]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B0D11] hover:bg-slate-200 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const FinishGameModal: React.FC<{
  game: GameDTO;
  onClose: () => void;
  onConfirm: (input: FinishGameInput) => Promise<void>;
}> = ({ game, onClose, onConfirm }) => {
  const [finalAway, setFinalAway] = useState<number>(game.actual_away_score ?? 20);
  const [finalHome, setFinalHome] = useState<number>(game.actual_home_score ?? 27);
  const [saving, setSaving] = useState(false);

  const tieBlocked = game.round !== 'REGULAR_SEASON' && finalAway === finalHome;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tieBlocked) {
      toast.error('Jogo dos playoffs não pode terminar empatado.');
      return;
    }
    setSaving(true);
    try {
      await onConfirm({
        actual_away_score: finalAway,
        actual_home_score: finalHome,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="broadcast-card w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#222936] px-5 py-4">
          <div>
            <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
              {game.status === 'FINISHED' ? 'Recalcular Placar' : 'Encerrar Jogo'}
            </h3>
            <p className="text-xs text-slate-400">
              {game.away_team} @ {game.home_team}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-[#181D27] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="text-center">
              <div className="mb-1.5 flex items-center justify-center gap-1.5">
                <MiniTeamLogo code={game.away_team} />
                <span className="font-display text-base font-bold uppercase text-white">
                  {game.away_team}
                </span>
              </div>
              <input
                type="number"
                min={0}
                max={150}
                value={finalAway}
                onChange={(e) => setFinalAway(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] py-2.5 text-center font-display text-2xl font-extrabold text-white tabular-nums focus:border-slate-400 focus:outline-none"
              />
            </div>

            <span className="pt-6 text-xs font-bold text-slate-500">X</span>

            <div className="text-center">
              <div className="mb-1.5 flex items-center justify-center gap-1.5">
                <MiniTeamLogo code={game.home_team} />
                <span className="font-display text-base font-bold uppercase text-white">
                  {game.home_team}
                </span>
              </div>
              <input
                type="number"
                min={0}
                max={150}
                value={finalHome}
                onChange={(e) => setFinalHome(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] py-2.5 text-center font-display text-2xl font-extrabold text-white tabular-nums focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {tieBlocked ? (
            <p className="rounded-lg border border-red-500/35 bg-red-500/10 py-1.5 text-center text-xs font-semibold text-red-300">
              Empate não permitido nos playoffs.
            </p>
          ) : null}

          <div className="flex gap-3 border-t border-[#222936] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] flex-1 rounded-xl border border-[#262E3D] bg-[#161B24] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1E2532]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || tieBlocked}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B0D11] hover:bg-slate-200 disabled:opacity-50"
            >
              <Flag className="h-3.5 w-3.5" />
              {saving ? 'Calculando...' : 'Confirmar & Pontuar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
