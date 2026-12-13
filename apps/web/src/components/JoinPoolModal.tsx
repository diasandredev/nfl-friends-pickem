import React, { useEffect, useState } from 'react';
import { KeyRound, Ticket, X } from 'lucide-react';
import { ApiError } from '@/lib/api';

interface JoinPoolModalProps {
  open: boolean;
  initialInviteCode?: string;
  onClose: () => void;
  onSubmit: (inviteCode: string, password: string) => Promise<void>;
}

export const JoinPoolModal: React.FC<JoinPoolModalProps> = ({
  open,
  initialInviteCode = '',
  onClose,
  onSubmit,
}) => {
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode.toUpperCase());
    }
  }, [initialInviteCode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!inviteCode.trim() || !password.trim()) {
      setErrorMsg('Informe o código de convite e a senha do bolão.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(inviteCode.trim().toUpperCase(), password.trim());
      setPassword('');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Não foi possível entrar no bolão.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="broadcast-card w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-2xl">
        <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
                Entrar em um Bolão
              </h2>
              <p className="text-xs text-slate-400">Validação por código e senha até o prazo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Código do Bolão
            </label>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="Ex: NFL-7K2M"
              className="tabular-nums-mono w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-base font-bold uppercase tracking-widest text-amber-300 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-slate-400" /> Senha de Acesso
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite a senha definida pelo criador"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              required
            />
          </div>

          {errorMsg ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300">
              {errorMsg}
            </div>
          ) : null}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] flex-1 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {submitting ? 'Validando...' : 'Entrar no Bolão'}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
};
