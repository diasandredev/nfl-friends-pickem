import React, { useState } from 'react';
import { AlertTriangle, Save } from 'lucide-react';
import type {
  PoolSummary,
  PredictionsVisibilityMode,
  ScoringConfig,
  UpdatePoolSettingsInput,
} from '@nfl-pickem/shared';
import { toast } from 'sonner';
import { ScoringConfigFields } from './ScoringConfigFields';

interface PoolSettingsPanelProps {
  pool: PoolSummary;
  onUpdatePool: (input: UpdatePoolSettingsInput) => Promise<void>;
  onDeletePool: () => Promise<void>;
}

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const PoolSettingsPanel: React.FC<PoolSettingsPanelProps> = ({
  pool,
  onUpdatePool,
  onDeletePool,
}) => {
  const [name, setName] = useState(pool.name);
  const [description, setDescription] = useState(pool.description ?? '');
  const [deadlineLocal, setDeadlineLocal] = useState(toLocalDateTimeInput(pool.join_deadline));
  const [newPassword, setNewPassword] = useState('');
  const [visibilityMode, setVisibilityMode] = useState<PredictionsVisibilityMode>(
    pool.predictions_visibility_mode ?? 'AUTO_ON_KICKOFF',
  );

  const [scoringConfig, setScoringConfig] = useState<ScoringConfig>({ ...pool.scoring_config });

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      toast.error('Nome do bolão deve ter pelo menos 3 caracteres.');
      return;
    }
    if (newPassword.trim() && newPassword.trim().length < 3) {
      toast.error('Nova senha deve ter pelo menos 3 caracteres.');
      return;
    }
    const deadlineDate = new Date(deadlineLocal);
    if (Number.isNaN(deadlineDate.getTime())) {
      toast.error('Prazo limite inválido.');
      return;
    }

    setSaving(true);
    try {
      await onUpdatePool({
        name: name.trim(),
        description: description.trim() || null,
        join_deadline: deadlineDate.toISOString(),
        ...(newPassword.trim() ? { join_password: newPassword.trim() } : {}),
        predictions_visibility_mode: visibilityMode,
        scoring_config: scoringConfig,
      });
      setNewPassword('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="broadcast-card space-y-4 rounded-2xl p-5">
        <div className="border-b border-[#222936] pb-3">
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-white">
            Configurações do Bolão
          </h3>
          <p className="text-xs text-slate-400">
            Ajuste prazo de entrada, senha, visibilidade e pontuação. Se os pesos mudarem, todos os
            jogos finalizados são recalculados automaticamente.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Nome do Bolão *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] px-3.5 py-2.5 text-sm text-white focus:border-slate-400 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Descrição
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Opcional"
              className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-slate-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Prazo Limite de Entrada *
            </label>
            <input
              type="datetime-local"
              value={deadlineLocal}
              onChange={(e) => setDeadlineLocal(e.target.value)}
              className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] px-3.5 py-2.5 text-sm text-white focus:border-slate-400 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Alterar Senha de Acesso (opcional)
            </label>
            <input
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Deixe vazio para manter a atual"
              className="w-full rounded-xl border border-[#262E3D] bg-[#0D1017] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-slate-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Revelação dos Palpites
          </label>
          <div className="inline-flex rounded-xl border border-[#222936] bg-[#0D1017] p-1">
            <button
              type="button"
              onClick={() => setVisibilityMode('AUTO_ON_KICKOFF')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                visibilityMode === 'AUTO_ON_KICKOFF'
                  ? 'bg-white text-[#0B0D11]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Automático no Kickoff
            </button>
            <button
              type="button"
              onClick={() => setVisibilityMode('MANUAL_BY_ADMIN')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                visibilityMode === 'MANUAL_BY_ADMIN'
                  ? 'bg-white text-[#0B0D11]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Manual (jogo a jogo)
            </button>
          </div>
        </div>

        {/* Scoring Weights */}
        <ScoringConfigFields
          value={scoringConfig}
          competitionScope={pool.competition_scope}
          onChange={setScoringConfig}
        />

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#0B0D11] transition hover:bg-slate-200 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>
      </form>

      {/* Danger Zone: Delete Pool */}
      <div className="broadcast-card rounded-2xl border-red-500/30 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-red-300">
              <AlertTriangle className="h-4 w-4" /> Zona de Perigo
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Excluir este bolão apaga permanentemente todos os jogos, palpites e o ranking.
            </p>
          </div>

          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await onDeletePool();
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="min-h-[40px] rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[40px] rounded-xl border border-[#262E3D] bg-[#161B24] px-3.5 py-2 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[40px] shrink-0 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/20"
            >
              Excluir Bolão
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
