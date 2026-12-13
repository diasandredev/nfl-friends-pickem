import React, { useState } from 'react';
import { X, Trophy, Lock, Calendar, Sliders } from 'lucide-react';
import {
  DEFAULT_SCORING_CONFIG,
  type CompetitionScope,
  type CreatePoolInput,
  type PredictionsVisibilityMode,
  type Tier3Mode,
} from '@nfl-pickem/shared';
import { toast } from 'sonner';

interface CreatePoolModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CreatePoolInput) => Promise<void>;
}

function defaultDeadlineInputValue(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const CreatePoolModal: React.FC<CreatePoolModalProps> = ({ open, onClose, onSubmit }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [seasonYear, setSeasonYear] = useState(2026);
  const [competitionScope, setCompetitionScope] = useState<CompetitionScope>('PLAYOFFS');
  const [visibilityMode, setVisibilityMode] = useState<PredictionsVisibilityMode>('AUTO_ON_KICKOFF');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinDeadline, setJoinDeadline] = useState(defaultDeadlineInputValue);
  const [pointsWinner, setPointsWinner] = useState(DEFAULT_SCORING_CONFIG.points_winner);
  const [pointsExact, setPointsExact] = useState(DEFAULT_SCORING_CONFIG.points_exact_score);
  const [pointsOneTeam, setPointsOneTeam] = useState(DEFAULT_SCORING_CONFIG.points_one_team_exact);
  const [tier3Mode, setTier3Mode] = useState<Tier3Mode>(DEFAULT_SCORING_CONFIG.tier3_mode);
  const [closeMargin, setCloseMargin] = useState(DEFAULT_SCORING_CONFIG.close_score_margin);
  const [pointsClose, setPointsClose] = useState(DEFAULT_SCORING_CONFIG.points_close_score);
  const [pointsClosest, setPointsClosest] = useState(DEFAULT_SCORING_CONFIG.points_closest_pool);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !joinPassword.trim()) {
      toast.error('Preencha o nome do bolão e a senha de acesso.');
      return;
    }

    const deadlineDate = new Date(joinDeadline);
    if (Number.isNaN(deadlineDate.getTime())) {
      toast.error('Data limite inválida.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() || null,
        season_year: seasonYear,
        competition_scope: competitionScope,
        predictions_visibility_mode: visibilityMode,
        join_password: joinPassword.trim(),
        join_deadline: deadlineDate.toISOString(),
        scoring_config: {
          points_winner: pointsWinner,
          points_exact_score: pointsExact,
          points_one_team_exact: pointsOneTeam,
          tier3_mode: tier3Mode,
          close_score_margin: closeMargin,
          points_close_score: pointsClose,
          points_closest_pool: pointsClosest,
        },
      });
      setName('');
      setDescription('');
      setJoinPassword('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar bolão.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="broadcast-card flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[#222936] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
                Criar Novo Bolão
              </h2>
              <p className="text-xs text-slate-400">
                Jogos e placares sincronizados automaticamente com a NFL (ESPN)
              </p>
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Nome do Bolão *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Bolão da Firma NFL"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Temporada
              </label>
              <input
                type="number"
                value={seasonYear}
                onChange={(e) => setSeasonYear(Number(e.target.value))}
                min={2024}
                max={2035}
                className="tabular-nums-mono w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Formato do Bolão *
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                {
                  value: 'PLAYOFFS' as const,
                  title: 'Apenas Playoffs',
                  desc: 'Wild Card ao Super Bowl',
                },
                {
                  value: 'REGULAR_SEASON' as const,
                  title: 'Temp. Regular',
                  desc: 'Semanas 1 a 18 (sem Playoffs)',
                },
                {
                  value: 'FULL_SEASON' as const,
                  title: 'Temp. Completa',
                  desc: 'Regular + Playoffs',
                },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCompetitionScope(opt.value)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    competitionScope === opt.value
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.title}</div>
                  <div className="mt-0.5 text-[11px] opacity-75">{opt.desc}</div>
                </button>
              ))}
            </div>
            {competitionScope !== 'REGULAR_SEASON' ? (
              <p className="mt-1.5 text-[11px] text-slate-400">
                Se os confrontos dos Playoffs ainda não tiverem sido definidos pela NFL, o bolão
                aguardará automaticamente até a liberação oficial na ESPN.
              </p>
            ) : null}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Descrição (opcional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: R$ 50 de inscrição, vencedor leva tudo!"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Lock className="h-3.5 w-3.5 text-amber-400" /> Senha de Acesso *
              </label>
              <input
                type="text"
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="Mínimo 3 caracteres"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Calendar className="h-3.5 w-3.5 text-emerald-400" /> Limite de Entrada *
              </label>
              <input
                type="datetime-local"
                value={joinDeadline}
                onChange={(e) => setJoinDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Revelação dos Palpites
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setVisibilityMode('AUTO_ON_KICKOFF')}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  visibilityMode === 'AUTO_ON_KICKOFF'
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-bold">Automático no Kickoff</div>
                <div className="mt-0.5 text-[11px] opacity-75">
                  Libera os palpites de todos assim que o jogo começa
                </div>
              </button>
              <button
                type="button"
                onClick={() => setVisibilityMode('MANUAL_BY_ADMIN')}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  visibilityMode === 'MANUAL_BY_ADMIN'
                    ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                    : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-bold">Manual (jogo a jogo)</div>
                <div className="mt-0.5 text-[11px] opacity-75">
                  Você decide individualmente quando liberar após o início
                </div>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sliders className="h-4 w-4" /> Pesos da Pontuação (Padrão NFL)
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Vencedor (A)</label>
                <input
                  type="number"
                  min={0}
                  value={pointsWinner}
                  onChange={(e) => setPointsWinner(Number(e.target.value))}
                  className="tabular-nums-mono w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Cravado (T1)</label>
                <input
                  type="number"
                  min={0}
                  value={pointsExact}
                  onChange={(e) => setPointsExact(Number(e.target.value))}
                  className="tabular-nums-mono w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">1 Time (T2)</label>
                <input
                  type="number"
                  min={0}
                  value={pointsOneTeam}
                  onChange={(e) => setPointsOneTeam(Number(e.target.value))}
                  className="tabular-nums-mono w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold text-white"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Modo do Tier 3 (Fallback)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTier3Mode('FIXED_MARGIN')}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                    tier3Mode === 'FIXED_MARGIN'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-bold">Margem Fixa</div>
                  <div className="mt-0.5 text-[11px] opacity-80">Diferença até ±{closeMargin} pts</div>
                </button>
                <button
                  type="button"
                  onClick={() => setTier3Mode('CLOSEST_POOL')}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                    tier3Mode === 'CLOSEST_POOL'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-bold">Mais Próximo</div>
                  <div className="mt-0.5 text-[11px] opacity-80">Menor erro do bolão</div>
                </button>
              </div>
            </div>

            {tier3Mode === 'FIXED_MARGIN' ? (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Margem (± pts)</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={closeMargin}
                    onChange={(e) => setCloseMargin(Number(e.target.value))}
                    className="tabular-nums-mono w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Pontos Tier 3</label>
                  <input
                    type="number"
                    min={0}
                    value={pointsClose}
                    onChange={(e) => setPointsClose(Number(e.target.value))}
                    className="tabular-nums-mono w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <label className="mb-1 block text-[11px] text-slate-400">
                  Pontos Mais Próximo do Bolão (Tier 3)
                </label>
                <input
                  type="number"
                  min={0}
                  value={pointsClosest}
                  onChange={(e) => setPointsClosest(Number(e.target.value))}
                  className="tabular-nums-mono w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold text-white"
                />
              </div>
            )}
          </div>

          </div>

          <div className="flex shrink-0 gap-3 border-t border-slate-800 bg-[#0E1522] px-5 py-3.5 sm:px-6">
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
              className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? 'Criando...' : 'Criar Bolão'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
