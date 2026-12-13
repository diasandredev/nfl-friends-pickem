import React from 'react';
import { Sliders } from 'lucide-react';
import type { ScoringConfig } from '@nfl-pickem/shared';

interface ScoringConfigFieldsProps {
  value: ScoringConfig;
  onChange: (next: ScoringConfig) => void;
}

function parseNonNegativeInt(raw: string, max = 100): number {
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n) || n < 0) return 0;
  return Math.min(max, n);
}

export const ScoringConfigFields: React.FC<ScoringConfigFieldsProps> = ({ value, onChange }) => {
  const update = <K extends keyof ScoringConfig>(key: K, nextVal: ScoringConfig[K]) => {
    onChange({ ...value, [key]: nextVal });
  };

  const maxPoints = value.points_winner + value.points_exact_score;

  return (
    <div className="rounded-xl border border-[#222936] bg-[#0D1017] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
          <Sliders className="h-4 w-4" /> Regras de Pontuação
        </div>
        <span className="tabular-nums-mono rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300">
          Máx. por jogo: {maxPoints} pts
        </span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        O <strong className="text-slate-200">acerto do vencedor</strong> soma de forma independente
        com <strong className="text-slate-200">apenas o maior bônus de placar</strong> atingido na
        partida (os bônus abaixo não acumulam entre si).
      </p>

      {/* Critério A — Base */}
      <div className="mt-3.5 rounded-xl border border-[#222936] border-l-2 border-l-emerald-400 bg-[#12161E] p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white">Acerto do Vencedor (Base)</div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Ganha ao acertar qual time venceu a partida. Soma com o bônus de placar abaixo.
            </p>
          </div>
          <div className="shrink-0">
            <label className="sr-only">Pontos por acertar o vencedor</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={100}
                value={value.points_winner}
                onChange={(e) => update('points_winner', parseNonNegativeInt(e.target.value))}
                className="tabular-nums-mono w-16 rounded-lg border border-[#2A3344] bg-[#0B0D11] px-2 py-1.5 text-center text-sm font-bold text-white focus:border-slate-400 focus:outline-none"
              />
              <span className="font-mono text-[10px] text-slate-500">pts</span>
            </div>
          </div>
        </div>
      </div>

      {/* Critério B — Bônus de Placar (mutuamente exclusivos) */}
      <div className="mt-3 space-y-2.5">
        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Bônus de Placar (exclusivos — vale só o maior atingido)
        </div>

        {/* Tier 1: Placar Cravado */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#222936] border-l-2 border-l-amber-400 bg-[#12161E] p-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white">1. Placar Cravado (os 2 times)</div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Acertou o placar exato de ambos os times. Junto com o vencedor, totaliza{' '}
              <strong className="text-amber-300">{maxPoints} pts</strong>.
            </p>
          </div>
          <div className="shrink-0">
            <label className="sr-only">Pontos de placar cravado</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={100}
                value={value.points_exact_score}
                onChange={(e) => update('points_exact_score', parseNonNegativeInt(e.target.value))}
                className="tabular-nums-mono w-16 rounded-lg border border-[#2A3344] bg-[#0B0D11] px-2 py-1.5 text-center text-sm font-bold text-white focus:border-slate-400 focus:outline-none"
              />
              <span className="font-mono text-[10px] text-slate-500">pts</span>
            </div>
          </div>
        </div>

        {/* Tier 2: 1 Time Exato */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#222936] border-l-2 border-l-sky-400 bg-[#12161E] p-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white">2. Placar Exato de 1 Time</div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Não cravou os dois, mas acertou a pontuação exata de um dos times — vale mesmo se
              errar o vencedor.
            </p>
          </div>
          <div className="shrink-0">
            <label className="sr-only">Pontos por acertar 1 time exato</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={100}
                value={value.points_one_team_exact}
                onChange={(e) =>
                  update('points_one_team_exact', parseNonNegativeInt(e.target.value))
                }
                className="tabular-nums-mono w-16 rounded-lg border border-[#2A3344] bg-[#0B0D11] px-2 py-1.5 text-center text-sm font-bold text-white focus:border-slate-400 focus:outline-none"
              />
              <span className="font-mono text-[10px] text-slate-500">pts</span>
            </div>
          </div>
        </div>

        {/* Tier 3: Aproximação (Fallback) */}
        <div className="rounded-xl border border-[#222936] bg-[#12161E] p-3">
          <div className="text-xs font-bold text-white">
            3. Bônus de Aproximação (se não cravou nenhum time)
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
            Escolha como premiar quem chegou perto do placar sem cravar nenhum dos dois times:
          </p>

          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => update('tier3_mode', 'FIXED_MARGIN')}
              className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                value.tier3_mode === 'FIXED_MARGIN'
                  ? 'border-white/70 bg-[#181E2A] text-white'
                  : 'border-[#222936] bg-[#0D1017] text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="font-bold">Margem Fixa</div>
              <div className="mt-0.5 text-[11px] leading-snug opacity-80">
                Ficou a até ±{value.close_score_margin} pts do placar de pelo menos 1 time (conta 1x
                por jogo).
              </div>
            </button>
            <button
              type="button"
              onClick={() => update('tier3_mode', 'CLOSEST_POOL')}
              className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                value.tier3_mode === 'CLOSEST_POOL'
                  ? 'border-white/70 bg-[#181E2A] text-white'
                  : 'border-[#222936] bg-[#0D1017] text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="font-bold">Mais Próximo do Bolão</div>
              <div className="mt-0.5 text-[11px] leading-snug opacity-80">
                Se ninguém cravar nenhum time no jogo, quem tiver o menor erro leva o bônus.
              </div>
            </button>
          </div>

          {value.tier3_mode === 'FIXED_MARGIN' ? (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Margem máxima (± pts)
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={value.close_score_margin}
                  onChange={(e) =>
                    update(
                      'close_score_margin',
                      Math.max(1, parseNonNegativeInt(e.target.value, 20)),
                    )
                  }
                  className="tabular-nums-mono w-full rounded-lg border border-[#2A3344] bg-[#0B0D11] px-3 py-1.5 text-center text-sm font-bold text-white focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Pontos do bônus</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={value.points_close_score}
                  onChange={(e) =>
                    update('points_close_score', parseNonNegativeInt(e.target.value))
                  }
                  className="tabular-nums-mono w-full rounded-lg border border-[#2A3344] bg-[#0B0D11] px-3 py-1.5 text-center text-sm font-bold text-white focus:border-slate-400 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3">
              <label className="text-[11px] text-slate-400">
                Pontos para o(s) mais próximo(s) do bolão
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={value.points_closest_pool}
                  onChange={(e) =>
                    update('points_closest_pool', parseNonNegativeInt(e.target.value))
                  }
                  className="tabular-nums-mono w-16 rounded-lg border border-[#2A3344] bg-[#0B0D11] px-2 py-1.5 text-center text-sm font-bold text-white focus:border-slate-400 focus:outline-none"
                />
                <span className="font-mono text-[10px] text-slate-500">pts</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Quick Example */}
      <div className="mt-3 rounded-lg border border-[#222936] bg-[#0B0D11] px-3 py-2 text-[11px] text-slate-400">
        <strong className="text-slate-300">Exemplo prático:</strong> se o jogo terminar{' '}
        <span className="font-mono text-slate-200">27×24</span> e alguém palpitar{' '}
        <span className="font-mono text-slate-200">27×24</span>, ganha{' '}
        <span className="font-mono text-emerald-300">+{value.points_winner}</span> (vencedor){' '}
        <span className="font-mono text-amber-300">+{value.points_exact_score}</span> (cravado) ={' '}
        <strong className="font-mono text-white">{maxPoints} pts</strong>.
      </div>
    </div>
  );
};
