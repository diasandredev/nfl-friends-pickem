import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  COMPETITION_SCOPE_LABELS,
  PLAYOFF_ONLY_ROUNDS,
  PLAYOFF_ROUND_LABELS,
  type FinishGameInput,
  type GameDTO,
  type PlayoffRound,
  type PoolRole,
  type PredictionsVisibilityMode,
  type SavePredictionInput,
  type UpdateGameInput,
  type UpdatePoolSettingsInput,
} from '@nfl-pickem/shared';
import { GameCard } from '@/components/GameCard';
import { LeaderboardView } from '@/components/LeaderboardView';
import { NflBrandMark } from '@/components/NflBrandMark';
import { PoolActivityLog } from '@/components/PoolActivityLog';
import { ScoringRulesCard } from '@/components/ScoringRulesCard';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { buildWhatsAppInviteText, getWhatsAppShareUrl } from '@/lib/invite';

const AdminGamesView = lazy(() =>
  import('@/components/AdminGamesView').then((m) => ({ default: m.AdminGamesView })),
);

type PoolTab = 'games' | 'leaderboard' | 'rules' | 'admin';
type SeasonPhase = 'REGULAR' | 'PLAYOFFS';

function pickDefaultRegularWeek(games: GameDTO[]): number {
  const weeks = Array.from(new Set(games.map((g) => g.week_number))).sort((a, b) => a - b);
  if (weeks.length === 0) return 1;
  const active = games.find((g) => g.status === 'OPEN' || g.status === 'IN_PROGRESS');
  if (active) return active.week_number;
  return weeks[weeks.length - 1];
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Nunca';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const PoolDetailPage: React.FC = () => {
  const { poolId } = useParams<{ poolId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<PoolTab>('games');
  const [phase, setPhase] = useState<SeasonPhase>('PLAYOFFS');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [roundFilter, setRoundFilter] = useState<'ALL' | PlayoffRound>('ALL');
  const [syncing, setSyncing] = useState(false);
  const [showTbdSlots, setShowTbdSlots] = useState(false);
  const [phaseInitialized, setPhaseInitialized] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, { away: number; home: number }>>({});
  const [batchSaving, setBatchSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const activeWeekBtnRef = useRef<HTMLButtonElement | null>(null);

  const poolQuery = useQuery({
    queryKey: ['pool', poolId],
    queryFn: () => api.getPoolDetail(poolId!),
    enabled: Boolean(poolId),
  });

  const data = poolQuery.data;

  const regularGames = useMemo(
    () => (data?.games ?? []).filter((g) => g.round === 'REGULAR_SEASON'),
    [data?.games],
  );
  const playoffGames = useMemo(
    () => (data?.games ?? []).filter((g) => g.round !== 'REGULAR_SEASON'),
    [data?.games],
  );
  const definedPlayoffGames = useMemo(
    () => playoffGames.filter((g) => Boolean(g.home_team && g.away_team)),
    [playoffGames],
  );

  const regularWeeks = useMemo(
    () => Array.from(new Set(regularGames.map((g) => g.week_number))).sort((a, b) => a - b),
    [regularGames],
  );

  useEffect(() => {
    if (!data || phaseInitialized) return;
    const scope = data.pool.competition_scope ?? 'PLAYOFFS';
    if (scope === 'REGULAR_SEASON') {
      setPhase('REGULAR');
    } else if (scope === 'PLAYOFFS') {
      setPhase('PLAYOFFS');
    } else {
      const hasOpenRegular = regularGames.some(
        (g) => g.status === 'OPEN' || g.status === 'IN_PROGRESS',
      );
      const hasDefinedPlayoffs = definedPlayoffGames.length > 0;
      setPhase(hasDefinedPlayoffs && !hasOpenRegular ? 'PLAYOFFS' : 'REGULAR');
    }
    if (regularGames.length > 0) {
      setSelectedWeek(pickDefaultRegularWeek(regularGames));
    }
    setPhaseInitialized(true);
  }, [data, phaseInitialized, regularGames, definedPlayoffGames.length]);

  useEffect(() => {
    if (activeTab !== 'games' || phase !== 'REGULAR') return;
    activeWeekBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeTab, phase, selectedWeek, regularWeeks.length]);

  const pendingByWeek = useMemo(() => {
    const map = new Map<number, number>();
    for (const g of regularGames) {
      if (g.can_predict && !g.my_prediction) {
        map.set(g.week_number, (map.get(g.week_number) ?? 0) + 1);
      }
    }
    return map;
  }, [regularGames]);

  const pendingByRound = useMemo(() => {
    const map: Record<string, number> = { ALL: 0 };
    for (const r of PLAYOFF_ONLY_ROUNDS) map[r] = 0;
    for (const g of playoffGames) {
      if (g.can_predict && !g.my_prediction) {
        map.ALL += 1;
        map[g.round] = (map[g.round] ?? 0) + 1;
      }
    }
    return map;
  }, [playoffGames]);

  const totalPendingPicks = useMemo(
    () => (data?.games ?? []).filter((g) => g.can_predict && !g.my_prediction).length,
    [data?.games],
  );

  const visibleGames = useMemo(() => {
    if (phase === 'REGULAR') {
      return regularGames.filter((g) => g.week_number === selectedWeek);
    }
    if (roundFilter === 'ALL') return playoffGames;
    return playoffGames.filter((g) => g.round === roundFilter);
  }, [phase, regularGames, selectedWeek, playoffGames, roundFilter]);

  const invalidatePool = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['pool', poolId] }),
      queryClient.invalidateQueries({ queryKey: ['pool-logs', poolId] }),
      queryClient.invalidateQueries({ queryKey: ['pools'] }),
    ]);
  };

  const handleSyncEspn = async () => {
    if (!poolId || syncing) return;
    setSyncing(true);
    try {
      const res = await api.syncPool(poolId);
      await invalidatePool();
      if (res.newly_scored_games > 0) {
        toast.success(
          `ESPN sincronizada: ${res.synced_games} jogos verificados e ${res.newly_scored_games} jogo(s) pontuado(s)!`,
        );
      } else {
        toast.success(`ESPN sincronizada (${res.synced_games} jogos verificados).`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao sincronizar com a ESPN.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSavePrediction = async (gameId: string, input: SavePredictionInput) => {
    await api.savePrediction(poolId!, gameId, input);
    await invalidatePool();
    toast.success('Palpite salvo com sucesso!');
  };

  const handleUpdateGame = async (gameId: string, input: UpdateGameInput) => {
    await api.updateGame(poolId!, gameId, input);
    await invalidatePool();
    toast.success('Jogo atualizado!');
  };

  const handleFinishGame = async (gameId: string, input: FinishGameInput) => {
    const res = await api.finishGame(poolId!, gameId, input);
    await invalidatePool();
    toast.success('Jogo encerrado e pontuação calculada!');
    return { scoring_results: res.scoring_results };
  };

  const handleChangeVisibilityMode = async (mode: PredictionsVisibilityMode) => {
    await api.updatePoolSettings(poolId!, { predictions_visibility_mode: mode });
    await invalidatePool();
    toast.success(
      mode === 'MANUAL_BY_ADMIN'
        ? 'Modo alterado: liberação manual jogo a jogo.'
        : 'Modo alterado: liberação automática no kickoff.',
    );
  };

  const handleToggleReveal = async (gameId: string, reveal: boolean) => {
    await api.updateGame(poolId!, gameId, { predictions_revealed: reveal });
    await invalidatePool();
    toast.success(reveal ? 'Palpites do jogo liberados!' : 'Palpites do jogo ocultados.');
  };

  const handleUpdatePool = async (input: UpdatePoolSettingsInput) => {
    const res = await api.updatePoolSettings(poolId!, input);
    await invalidatePool();
    toast.success(
      res.recalculated_games > 0
        ? `Bolão atualizado e ${res.recalculated_games} jogo(s) recalculado(s)!`
        : 'Configurações do bolão atualizadas!',
    );
  };

  const handleDeletePool = async () => {
    await api.deletePool(poolId!);
    await queryClient.invalidateQueries({ queryKey: ['pools'] });
    toast.success('Bolão excluído.');
    navigate('/');
  };

  const handleUpdateMemberRole = async (userId: string, role: PoolRole) => {
    await api.updateMemberRole(poolId!, userId, role);
    await invalidatePool();
    toast.success(role === 'ADMIN' ? 'Membro promovido a Comissário.' : 'Permissão de Comissário removida.');
  };

  const handleRemoveMember = async (userId: string) => {
    await api.removeMember(poolId!, userId);
    if (userId === 'me' || userId === user?.id) {
      await queryClient.invalidateQueries({ queryKey: ['pools'] });
      toast.success('Você saiu do bolão.');
      navigate('/');
      return;
    }
    await invalidatePool();
    toast.success('Participante removido do bolão.');
  };

  const handleDraftChange = useCallback(
    (gameId: string, next: { away: number; home: number } | null) => {
      setDrafts((prev) => {
        if (next === null) {
          if (!(gameId in prev)) return prev;
          const copy = { ...prev };
          delete copy[gameId];
          return copy;
        }
        return { ...prev, [gameId]: next };
      });
    },
    [],
  );

  const validDraftEntries = useMemo(() => {
    if (!data) return [];
    const gameMap = new Map(data.games.map((g) => [g.id, g]));
    return Object.entries(drafts).filter(([gameId, d]) => {
      const g = gameMap.get(gameId);
      return g && g.can_predict && d.away !== d.home;
    });
  }, [drafts, data]);

  const handleBatchSave = async () => {
    if (validDraftEntries.length === 0 || batchSaving) return;
    setBatchSaving(true);
    try {
      const res = await api.batchSavePredictions(poolId!, {
        predictions: validDraftEntries.map(([game_id, d]) => ({
          game_id,
          predicted_away_score: d.away,
          predicted_home_score: d.home,
        })),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        for (const [id] of validDraftEntries) delete next[id];
        return next;
      });
      await invalidatePool();
      toast.success(`${res.saved_count} palpite(s) salvos de uma vez!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar palpites em lote.');
    } finally {
      setBatchSaving(false);
    }
  };

  const copyInvite = async () => {
    if (!data) return;
    const url = `${window.location.origin}/?join=${data.pool.invite_code}`;
    await navigator.clipboard.writeText(url);
    toast.success(`Link de convite copiado (${data.pool.invite_code})`);
  };

  const shareWhatsApp = async () => {
    if (!data) return;
    const url = `${window.location.origin}/?join=${data.pool.invite_code}`;
    const text = buildWhatsAppInviteText({
      poolName: data.pool.name,
      inviteCode: data.pool.invite_code,
      joinDeadline: data.pool.join_deadline,
      url,
    });
    await navigator.clipboard.writeText(text).catch(() => undefined);
    window.open(getWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
    toast.success('Texto do convite copiado e aberto para WhatsApp!');
  };

  if (poolQuery.isLoading) {
    return (
      <div className="stadium-bg flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <NflBrandMark size="md" />
        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-amber-400" />
          <span>Carregando bolão...</span>
        </div>
      </div>
    );
  }

  if (poolQuery.isError || !data) {
    return (
      <div className="stadium-bg flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <NflBrandMark size="lg" />
        <h1 className="mt-4 font-display text-2xl font-bold uppercase text-white">
          Não foi possível abrir o bolão
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Verifique se você é participante ou se o bolão existe.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B0D11]"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar para Meus Bolões
        </Link>
      </div>
    );
  }

  const { pool, members, leaderboard } = data;
  const isAdmin = pool.role === 'ADMIN';
  const scope = pool.competition_scope ?? 'PLAYOFFS';
  const showPlayoffsWaitingState = phase === 'PLAYOFFS' && definedPlayoffGames.length === 0;

  return (
    <div className="stadium-bg min-h-screen pb-24 md:pb-14">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#222936] bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                to="/"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#222936] bg-[#12161E] text-slate-300 transition hover:border-[#333E52] hover:text-white"
                aria-label="Voltar"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <NflBrandMark size="sm" className="hidden sm:flex" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate font-display text-xl font-extrabold uppercase tracking-wide text-white sm:text-2xl">
                    {pool.name}
                  </h1>
                  <span className="rounded border border-[#2B3445] bg-[#161B24] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                    {COMPETITION_SCOPE_LABELS[scope]} • {pool.season_year}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3 text-slate-500" /> {members.length} membros
                  </span>
                  <span>•</span>
                  <span className="tabular-nums-mono font-semibold text-amber-300">
                    Rank: {pool.my_rank ? `#${pool.my_rank}` : '—'} ({pool.my_total_points} pts)
                  </span>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden font-mono text-[10px] text-slate-500 sm:inline">
                    ESPN: {formatSyncTime(pool.last_synced_at)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isAdmin ? (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncEspn}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#2B3445] bg-[#161B24] px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-[#3B475C] hover:text-white disabled:opacity-50"
                  title="Sincronizar jogos e placares oficiais com a ESPN"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">
                    {syncing ? 'Sincronizando...' : 'Sincronizar ESPN'}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={shareWhatsApp}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#2B3445] bg-[#161B24] px-3 py-1.5 text-xs font-bold text-emerald-300 transition hover:border-[#3B475C]"
                title="Enviar convite formatado no WhatsApp"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#2B3445] bg-[#161B24] px-3 py-1.5 font-mono text-xs font-bold text-amber-300 transition hover:border-[#3B475C]"
              >
                <Copy className="h-3.5 w-3.5" /> {pool.invite_code}
              </button>
            </div>
          </div>

          {/* Desktop Tabs */}
          <nav className="mt-3 hidden gap-2 md:flex">
            <TabButton
              active={activeTab === 'games'}
              onClick={() => setActiveTab('games')}
              icon={<CalendarDays className="h-4 w-4" />}
              label="Jogos & Palpites"
              badge={totalPendingPicks > 0 ? totalPendingPicks : undefined}
            />
            <TabButton
              active={activeTab === 'leaderboard'}
              onClick={() => setActiveTab('leaderboard')}
              icon={<Trophy className="h-4 w-4" />}
              label="Ranking"
            />
            <TabButton
              active={activeTab === 'rules'}
              onClick={() => setActiveTab('rules')}
              icon={<BookOpen className="h-4 w-4" />}
              label="Regras"
            />
            {isAdmin ? (
              <TabButton
                active={activeTab === 'admin'}
                onClick={() => setActiveTab('admin')}
                icon={<ShieldCheck className="h-4 w-4" />}
                label="Comissário"
              />
            ) : null}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5">
        {activeTab === 'games' ? (
          <div className="space-y-4">
            {/* Phase switcher for FULL_SEASON */}
            {scope === 'FULL_SEASON' ? (
              <div className="inline-flex rounded-xl border border-[#222936] bg-[#12161E] p-1">
                <button
                  type="button"
                  onClick={() => setPhase('REGULAR')}
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                    phase === 'REGULAR'
                      ? 'bg-white text-[#0B0D11]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Temporada Regular ({regularGames.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('PLAYOFFS')}
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                    phase === 'PLAYOFFS'
                      ? 'bg-white text-[#0B0D11]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Playoffs ({definedPlayoffGames.length > 0 ? playoffGames.length : 'Aguardando'})
                </button>
              </div>
            ) : null}

            {/* Regular Season Week Selector */}
            {phase === 'REGULAR' ? (
              regularWeeks.length === 0 ? (
                <div className="broadcast-card rounded-2xl border-dashed p-8 text-center">
                  <NflBrandMark size="lg" className="mx-auto" />
                  <h2 className="mt-4 font-display text-2xl font-extrabold uppercase text-white">
                    Nenhum jogo da Temporada Regular encontrado
                  </h2>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                    Os jogos da temporada {pool.season_year} ainda não foram disponibilizados pela
                    ESPN ou aguardam atualização automática.
                  </p>
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={handleSyncEspn}
                      className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B0D11] hover:bg-slate-200 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                      Verificar agora (ESPN)
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-1.5">
                    {regularWeeks.map((week) => {
                      const pending = pendingByWeek.get(week) ?? 0;
                      const isActive = selectedWeek === week;
                      return (
                        <button
                          key={week}
                          ref={isActive ? activeWeekBtnRef : undefined}
                          type="button"
                          onClick={() => setSelectedWeek(week)}
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                            isActive
                              ? 'bg-white text-[#0B0D11]'
                              : 'border border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
                          }`}
                        >
                          Semana {week}
                          {pending > 0 ? (
                            <span
                              className={`rounded-full px-1.5 font-mono text-[10px] ${
                                isActive
                                  ? 'bg-[#0B0D11] text-white'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {pending}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    {visibleGames.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        totalMembers={members.length}
                        currentUserId={user?.id ?? ''}
                        isAdmin={isAdmin}
                        draft={drafts[game.id]}
                        onDraftChange={handleDraftChange}
                        onSavePrediction={handleSavePrediction}
                        onToggleReveal={handleToggleReveal}
                      />
                    ))}
                  </div>
                </>
              )
            ) : null}

            {/* Playoffs View or Empty Waiting State */}
            {phase === 'PLAYOFFS' ? (
              showPlayoffsWaitingState ? (
                <div className="broadcast-card rounded-2xl p-7 text-center sm:p-10">
                  <NflBrandMark size="lg" className="mx-auto" />
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#2A3344] bg-[#181D27] px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    <CalendarClock className="h-3 w-3" /> Road to the Super Bowl
                  </div>
                  <h2 className="mt-3 font-display text-2xl font-extrabold uppercase tracking-wide text-white sm:text-3xl">
                    Os jogos dos Playoffs ainda não foram definidos
                  </h2>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                    Assim que a NFL definir os confrontos oficiais dos Playoffs da temporada{' '}
                    <strong className="text-white">{pool.season_year}</strong>, os jogos aparecerão
                    aqui automaticamente via sincronização com a ESPN para você enviar seus
                    palpites.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {isAdmin ? (
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={handleSyncEspn}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0B0D11] transition hover:bg-slate-200 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                        {syncing ? 'Verificando ESPN...' : 'Verificar agora (ESPN)'}
                      </button>
                    ) : (
                      <span className="inline-flex min-h-[44px] items-center rounded-xl border border-[#222936] bg-[#0D1017] px-4 py-2 text-xs text-slate-400">
                        Sincronização automática via ESPN ativa
                      </span>
                    )}

                    {playoffGames.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowTbdSlots((v) => !v)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#2B3445] bg-[#161B24] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#1D2430]"
                      >
                        {showTbdSlots
                          ? 'Ocultar datas previstas'
                          : `Ver datas previstas (${playoffGames.length} jogos)`}
                        {showTbdSlots ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    ) : null}
                  </div>

                  {showTbdSlots && playoffGames.length > 0 ? (
                    <div className="mx-auto mt-6 grid max-w-2xl gap-2 text-left sm:grid-cols-2">
                      {playoffGames.map((slot) => (
                        <div
                          key={slot.id}
                          className="flex items-center justify-between rounded-xl border border-[#222936] bg-[#0D1017] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-semibold text-slate-200">
                            {PLAYOFF_ROUND_LABELS[slot.round]}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {slot.kickoff_at
                              ? new Intl.DateTimeFormat('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }).format(new Date(slot.kickoff_at))
                              : 'A definir'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-1.5">
                    <button
                      type="button"
                      onClick={() => setRoundFilter('ALL')}
                      className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        roundFilter === 'ALL'
                          ? 'bg-white text-[#0B0D11]'
                          : 'border border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
                      }`}
                    >
                      Todos ({playoffGames.length})
                    </button>
                    {PLAYOFF_ONLY_ROUNDS.map((round) => {
                      const pending = pendingByRound[round] ?? 0;
                      return (
                        <button
                          key={round}
                          type="button"
                          onClick={() => setRoundFilter(round)}
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                            roundFilter === round
                              ? 'bg-white text-[#0B0D11]'
                              : 'border border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
                          }`}
                        >
                          {PLAYOFF_ROUND_LABELS[round]}
                          {pending > 0 ? (
                            <span
                              className={`rounded-full px-1.5 font-mono text-[10px] ${
                                roundFilter === round
                                  ? 'bg-[#0B0D11] text-white'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {pending}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    {visibleGames.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        totalMembers={members.length}
                        currentUserId={user?.id ?? ''}
                        isAdmin={isAdmin}
                        draft={drafts[game.id]}
                        onDraftChange={handleDraftChange}
                        onSavePrediction={handleSavePrediction}
                        onToggleReveal={handleToggleReveal}
                      />
                    ))}
                  </div>
                </>
              )
            ) : null}
          </div>
        ) : null}

        {activeTab === 'leaderboard' ? (
          <LeaderboardView
            poolId={pool.id}
            entries={leaderboard}
            games={data.games}
            currentUserId={user?.id ?? ''}
            inviteCode={pool.invite_code}
            onCopyInvite={copyInvite}
          />
        ) : null}

        {activeTab === 'rules' ? (
          <div className="space-y-4">
            <ScoringRulesCard
              config={pool.scoring_config}
              visibilityMode={pool.predictions_visibility_mode}
            />
            <PoolActivityLog poolId={pool.id} currentUserId={user?.id ?? ''} />
            {!isAdmin ? (
              <div className="broadcast-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                <div>
                  <div className="text-sm font-bold text-white">Sair deste bolão</div>
                  <div className="text-xs text-slate-400">
                    Ao sair, seus palpites neste bolão serão removidos.
                  </div>
                </div>
                {confirmLeave ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={leaving}
                      onClick={async () => {
                        setLeaving(true);
                        try {
                          await handleRemoveMember('me');
                        } finally {
                          setLeaving(false);
                        }
                      }}
                      className="min-h-[38px] rounded-xl bg-red-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50"
                    >
                      {leaving ? 'Saindo...' : 'Confirmar Saída'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(false)}
                      className="min-h-[38px] rounded-xl border border-[#262E3D] bg-[#161B24] px-3 py-2 text-xs text-slate-300"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sair do Bolão
                  </button>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'admin' && isAdmin ? (
          <Suspense
            fallback={
              <div className="broadcast-card h-48 animate-pulse rounded-2xl" />
            }
          >
            <AdminGamesView
              pool={pool}
              members={members}
              currentUserId={user?.id ?? ''}
              games={data.games}
              visibilityMode={pool.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF'}
              onChangeVisibilityMode={handleChangeVisibilityMode}
              onUpdatePool={handleUpdatePool}
              onDeletePool={handleDeletePool}
              onUpdateMemberRole={handleUpdateMemberRole}
              onRemoveMember={handleRemoveMember}
              onToggleReveal={handleToggleReveal}
              onUpdateGame={handleUpdateGame}
              onFinishGame={handleFinishGame}
            />
          </Suspense>
        ) : null}
      </main>

      {/* Floating Batch Save Bar */}
      {activeTab === 'games' && validDraftEntries.length > 0 ? (
        <div className="fixed bottom-20 left-4 right-4 z-40 mx-auto max-w-md md:bottom-6">
          <div className="broadcast-card flex items-center justify-between gap-3 rounded-2xl border-emerald-500/45 px-4 py-3 shadow-2xl">
            <span className="text-xs font-semibold text-slate-200">
              {validDraftEntries.length} palpite{validDraftEntries.length === 1 ? '' : 's'} alterado
              {validDraftEntries.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              disabled={batchSaving}
              onClick={handleBatchSave}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B0D11] transition hover:bg-slate-200 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {batchSaving ? 'Salvando...' : 'Salvar todos'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#222936] bg-[#0B0D11]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around py-1.5">
          <MobileNavItem
            active={activeTab === 'games'}
            onClick={() => setActiveTab('games')}
            icon={<CalendarDays className="h-5 w-5" />}
            label="Jogos"
            badge={totalPendingPicks > 0 ? totalPendingPicks : undefined}
          />
          <MobileNavItem
            active={activeTab === 'leaderboard'}
            onClick={() => setActiveTab('leaderboard')}
            icon={<Trophy className="h-5 w-5" />}
            label="Ranking"
          />
          <MobileNavItem
            active={activeTab === 'rules'}
            onClick={() => setActiveTab('rules')}
            icon={<BookOpen className="h-5 w-5" />}
            label="Regras"
          />
          {isAdmin ? (
            <MobileNavItem
              active={activeTab === 'admin'}
              onClick={() => setActiveTab('admin')}
              icon={<ShieldCheck className="h-5 w-5" />}
              label="Admin"
            />
          ) : null}
        </div>
      </nav>
    </div>
  );
};

interface NavItemProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}

const TabButton: React.FC<NavItemProps> = ({ active, onClick, icon, label, badge }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
      active
        ? 'bg-white text-[#0B0D11]'
        : 'text-slate-400 hover:bg-[#12161E] hover:text-slate-200'
    }`}
  >
    {icon}
    <span>{label}</span>
    {badge ? (
      <span
        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
          active ? 'bg-[#0B0D11] text-white' : 'bg-amber-500/20 text-amber-300'
        }`}
      >
        {badge}
      </span>
    ) : null}
  </button>
);

const MobileNavItem: React.FC<NavItemProps> = ({ active, onClick, icon, label, badge }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative flex min-h-[48px] min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold transition ${
      active ? 'text-white' : 'text-slate-500'
    }`}
  >
    {icon}
    <span>{label}</span>
    {badge ? (
      <span className="absolute right-2 top-1 rounded-full bg-amber-400 px-1.5 font-mono text-[10px] font-extrabold text-[#0B0D11]">
        {badge}
      </span>
    ) : null}
  </button>
);
