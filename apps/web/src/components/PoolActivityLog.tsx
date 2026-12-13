import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { EyeOff, History, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';

interface PoolActivityLogProps {
  poolId: string;
  currentUserId: string;
}

function formatLogTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const PoolActivityLog: React.FC<PoolActivityLogProps> = ({ poolId, currentUserId }) => {
  const logsQuery = useQuery({
    queryKey: ['pool-logs', poolId],
    queryFn: () => api.getPoolLogs(poolId, 60),
    enabled: Boolean(poolId),
  });

  const logs = logsQuery.data?.logs ?? [];

  return (
    <div className="broadcast-card overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222936] bg-[#0D1017] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-amber-400" />
          <div>
            <h3 className="font-display text-base font-extrabold uppercase tracking-wide text-white">
              Histórico de Atividades (Logs)
            </h3>
            <p className="text-[11px] text-slate-400">
              Placares de outros participantes só ficam visíveis após a liberação do jogo.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logsQuery.refetch()}
          disabled={logsQuery.isFetching}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#262E3D] bg-[#161B24] px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-[#3B475C] hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${logsQuery.isFetching ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {logsQuery.isLoading ? (
        <div className="space-y-2 p-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-11 animate-pulse rounded-xl bg-[#161B24]" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500">
          Nenhuma atividade registrada neste bolão ainda.
        </div>
      ) : (
        <div className="divide-y divide-[#222936]">
          {logs.map((entry) => {
            const isMe = entry.actor_user_id === currentUserId;
            return (
              <div
                key={entry.id}
                className="flex items-start justify-between gap-3 px-4 py-3 text-xs sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2B3445] bg-[#181D27] font-mono text-[11px] font-bold text-slate-200">
                    {entry.actor_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="leading-relaxed text-slate-300">
                      <strong className="font-semibold text-white">{entry.actor_name}</strong>
                      {isMe ? (
                        <span className="ml-1 text-[11px] text-emerald-400">(você)</span>
                      ) : null}{' '}
                      <span>{entry.summary}</span>
                    </p>
                    {entry.score_hidden ? (
                      <span className="mt-1 inline-flex items-center gap-1 rounded border border-[#262E3D] bg-[#0D1017] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                        <EyeOff className="h-2.5 w-2.5" /> Placar protegido
                      </span>
                    ) : null}
                  </div>
                </div>

                <span className="shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                  {formatLogTime(entry.created_at)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
