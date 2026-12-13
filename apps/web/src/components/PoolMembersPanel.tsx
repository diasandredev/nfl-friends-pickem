import React, { useState } from 'react';
import { Shield, ShieldOff, Trash2, Users } from 'lucide-react';
import type { PoolMemberDTO, PoolRole } from '@nfl-pickem/shared';

interface PoolMembersPanelProps {
  members: PoolMemberDTO[];
  currentUserId: string;
  onUpdateRole: (userId: string, role: PoolRole) => Promise<void>;
  onRemoveMember: (userId: string) => Promise<void>;
}

function formatJoinedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(d);
}

export const PoolMembersPanel: React.FC<PoolMembersPanelProps> = ({
  members,
  currentUserId,
  onUpdateRole,
  onRemoveMember,
}) => {
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const adminCount = members.filter((m) => m.role === 'ADMIN').length;

  return (
    <div className="broadcast-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-[#222936] bg-[#0D1017] px-4 py-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-slate-400" />
          <h3 className="font-display text-base font-extrabold uppercase tracking-wide text-white">
            Participantes do Bolão
          </h3>
        </div>
        <span className="text-xs text-slate-400 tabular-nums">{members.length} membro(s)</span>
      </div>

      <div className="divide-y divide-[#222936]">
        {members.map((m) => {
          const isMe = m.user_id === currentUserId;
          const isLastAdmin = m.role === 'ADMIN' && adminCount <= 1;
          const isBusy = busyUserId === m.user_id;
          const isConfirming = confirmRemoveId === m.user_id;

          return (
            <div
              key={m.user_id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                {m.avatar_url ? (
                  <img
                    src={m.avatar_url}
                    alt={m.name}
                    className="h-9 w-9 shrink-0 rounded-full border border-[#2B3445] object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2B3445] bg-[#181D27] text-xs font-bold text-slate-200">
                    {m.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-white">{m.name}</span>
                    {isMe ? (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Você
                      </span>
                    ) : null}
                    {m.role === 'ADMIN' ? (
                      <span className="rounded bg-[#1E2534] px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        Comissário
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {m.email} • entrou em {formatJoinedAt(m.joined_at)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                {!isLastAdmin ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setBusyUserId(m.user_id);
                      try {
                        await onUpdateRole(m.user_id, m.role === 'ADMIN' ? 'MEMBER' : 'ADMIN');
                      } finally {
                        setBusyUserId(null);
                      }
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#262E3D] bg-[#161B24] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-[#3B475C] hover:text-white disabled:opacity-50"
                  >
                    {m.role === 'ADMIN' ? (
                      <>
                        <ShieldOff className="h-3.5 w-3.5 text-slate-400" />
                        Remover Admin
                      </>
                    ) : (
                      <>
                        <Shield className="h-3.5 w-3.5 text-amber-300" />
                        Tornar Comissário
                      </>
                    )}
                  </button>
                ) : (
                  <span className="px-2 text-[11px] text-slate-500">Comissário único</span>
                )}

                {!isLastAdmin ? (
                  isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyUserId(m.user_id);
                          try {
                            await onRemoveMember(m.user_id);
                            setConfirmRemoveId(null);
                          } finally {
                            setBusyUserId(null);
                          }
                        }}
                        className="min-h-[34px] rounded-lg bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-400 disabled:opacity-50"
                      >
                        {isBusy ? '...' : 'Confirmar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="min-h-[34px] rounded-lg border border-[#262E3D] bg-[#161B24] px-2.5 py-1 text-[11px] text-slate-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(m.user_id)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isMe ? 'Sair' : 'Remover'}
                    </button>
                  )
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
