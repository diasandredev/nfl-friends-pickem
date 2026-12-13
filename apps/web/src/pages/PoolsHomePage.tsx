import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  ChevronRight,
  Copy,
  LogOut,
  Plus,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { COMPETITION_SCOPE_LABELS, type CreatePoolInput } from '@nfl-pickem/shared';
import { CreatePoolModal } from '@/components/CreatePoolModal';
import { JoinPoolModal } from '@/components/JoinPoolModal';
import { NflBrandMark } from '@/components/NflBrandMark';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

function formatDeadline(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const PoolsHomePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [initialInviteCode, setInitialInviteCode] = useState('');

  useEffect(() => {
    const joinParam = searchParams.get('join');
    if (joinParam) {
      setInitialInviteCode(joinParam.toUpperCase());
      setShowJoin(true);
      searchParams.delete('join');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const poolsQuery = useQuery({
    queryKey: ['pools'],
    queryFn: () => api.listPools(),
  });

  const handleCreatePool = async (input: CreatePoolInput) => {
    const res = await api.createPool(input);
    await queryClient.invalidateQueries({ queryKey: ['pools'] });
    toast.success(`Bolão "${res.pool.name}" criado! Código: ${res.pool.invite_code}`);
    navigate(`/pools/${res.pool.id}`);
  };

  const handleJoinPool = async (inviteCode: string, password: string) => {
    const res = await api.joinPool({ invite_code: inviteCode, join_password: password });
    await queryClient.invalidateQueries({ queryKey: ['pools'] });
    toast.success(`Você entrou no bolão "${res.name}"!`);
    navigate(`/pools/${res.pool_id}`);
  };

  const copyInviteLink = async (e: React.MouseEvent, code: string) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `${window.location.origin}/?join=${code}`;
    await navigator.clipboard.writeText(url);
    toast.success(`Link copiado (${code})`);
  };

  const pools = poolsQuery.data?.pools ?? [];

  return (
    <div className="stadium-bg min-h-screen pb-14">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#222936] bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <NflBrandMark size="sm" />
            <div>
              <div className="font-display text-lg font-extrabold uppercase leading-none tracking-wider text-white">
                NFL Friends Pick&apos;em
              </div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                Bolão da NFL
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-xl border border-[#222936] bg-[#12161E] px-3 py-1.5 sm:flex">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1C2331] font-mono text-[11px] font-bold text-slate-200">
                {(user?.name ?? 'U').charAt(0).toUpperCase()}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-slate-100">{user?.name}</div>
                <div className="text-[10px] text-slate-400">{user?.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#222936] bg-[#12161E] px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-[#333E52] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 sm:pt-8">
        {/* Masthead Card */}
        <section className="broadcast-card rounded-2xl p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2A3344] bg-[#181D27] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300">
                <Trophy className="h-3 w-3 text-amber-400" /> Central de Ligas
              </span>
              <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-wide text-white sm:text-4xl">
                Seus Bolões da NFL
              </h1>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400 sm:text-sm">
                Escolha o formato (Temporada Regular, Playoffs ou Completa), convide seus amigos e
                acompanhe os jogos sincronizados automaticamente com a ESPN.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2.5 sm:flex-nowrap">
              <button
                type="button"
                onClick={() => setShowJoin(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#2C3545] bg-[#181D27] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-100 transition hover:border-[#3B475C] hover:bg-[#1E2532] sm:flex-none"
              >
                <Ticket className="h-4 w-4 text-amber-400" /> Entrar com Código
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0B0D11] transition hover:bg-slate-200 sm:flex-none"
              >
                <Plus className="h-4 w-4" /> Criar Bolão
              </button>
            </div>
          </div>
        </section>

        {/* Pools Grid */}
        <div className="mt-6">
          {poolsQuery.isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Carregando bolões">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-500 border-t-amber-400" />
                <span>Carregando seus bolões...</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="broadcast-card flex flex-col justify-between rounded-2xl p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 space-y-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-5 w-12 animate-pulse rounded bg-[#1B2230]" />
                            <div className="h-5 w-24 animate-pulse rounded bg-[#1B2230]" />
                          </div>
                          <div className="h-7 w-3/4 animate-pulse rounded-lg bg-[#1B2230]" />
                          <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#171D29]" />
                        </div>
                        <div className="h-8 w-8 shrink-0 animate-pulse rounded-xl bg-[#181D27]" />
                      </div>

                      <div className="mt-4 grid grid-cols-3 divide-x divide-[#222936] rounded-xl border border-[#222936] bg-[#0D1017] py-3">
                        {[1, 2, 3].map((col) => (
                          <div key={col} className="flex flex-col items-center gap-1.5 px-2">
                            <div className="h-2.5 w-12 animate-pulse rounded bg-[#181D27]" />
                            <div className="h-5 w-8 animate-pulse rounded bg-[#1E2636]" />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#222936] pt-3">
                      <div className="h-3.5 w-32 animate-pulse rounded bg-[#181D27]" />
                      <div className="h-6 w-20 animate-pulse rounded-lg bg-[#1B2230]" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : pools.length === 0 ? (
            <div className="broadcast-card rounded-2xl border-dashed p-10 text-center">
              <NflBrandMark size="lg" className="mx-auto" />
              <h2 className="mt-4 font-display text-2xl font-extrabold uppercase tracking-wide text-white">
                Nenhum bolão na sua escalação
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Crie um bolão para ser o Comissário da sua turma ou clique em{' '}
                <strong className="text-slate-200">Entrar com Código</strong> para participar de uma
                liga existente.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {pools.map((pool) => {
                const deadlinePassed = Date.now() > Date.parse(pool.join_deadline);
                const scope = pool.competition_scope ?? 'PLAYOFFS';

                return (
                  <Link
                    key={pool.id}
                    to={`/pools/${pool.id}`}
                    className="broadcast-card broadcast-card-hover group flex flex-col justify-between overflow-hidden rounded-2xl p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[#1B2230] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                              {pool.season_year}
                            </span>
                            <span className="rounded border border-[#2B3445] bg-[#161B24] px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                              {COMPETITION_SCOPE_LABELS[scope]}
                            </span>
                            {pool.role === 'ADMIN' ? (
                              <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                                Comissário
                              </span>
                            ) : null}
                          </div>
                          <h2 className="mt-2.5 truncate font-display text-2xl font-extrabold uppercase tracking-wide text-white transition group-hover:text-slate-200">
                            {pool.name}
                          </h2>
                          {pool.description ? (
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
                              {pool.description}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#222936] bg-[#0D1017] text-slate-400 transition group-hover:border-[#333E52] group-hover:text-white">
                          <ChevronRight className="h-4 w-4" />
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-3 divide-x divide-[#222936] rounded-xl border border-[#222936] bg-[#0D1017] py-2.5 text-center">
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                            Posição
                          </div>
                          <div className="tabular-nums-mono mt-0.5 text-lg font-extrabold text-amber-300">
                            {pool.my_rank ? `#${pool.my_rank}` : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                            Pontos
                          </div>
                          <div className="tabular-nums-mono mt-0.5 text-lg font-extrabold text-white">
                            {pool.my_total_points}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                            Abertos
                          </div>
                          <div className="tabular-nums-mono mt-0.5 text-lg font-extrabold text-emerald-400">
                            {pool.open_games_count}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#222936] pt-3 text-[11px] text-slate-400">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-500" /> {pool.member_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
                          {deadlinePassed
                            ? 'Entrada encerrada'
                            : `Até ${formatDeadline(pool.join_deadline)}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => copyInviteLink(e, pool.invite_code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#2B3445] bg-[#161B24] px-2.5 py-1 font-mono text-[11px] font-bold text-slate-200 transition hover:border-[#3E4B63]"
                      >
                        <Copy className="h-3 w-3 text-slate-400" /> {pool.invite_code}
                      </button>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <CreatePoolModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreatePool}
      />

      <JoinPoolModal
        open={showJoin}
        initialInviteCode={initialInviteCode}
        onClose={() => setShowJoin(false)}
        onSubmit={handleJoinPool}
      />
    </div>
  );
};
