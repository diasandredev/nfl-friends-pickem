import React from 'react';
import { Sliders, Sparkles } from 'lucide-react';
import {
  DEFAULT_ROUND_MULTIPLIERS,
  PLAYOFF_ONLY_ROUNDS,
  PLAYOFF_ROUND_LABELS,
  SCORING_PRESETS,
  type CompetitionScope,
  type PlayoffRound,
  type ScoringConfig,
} from '@nfl-pickem/shared';

interface ScoringConfigFieldsProps {
  value: ScoringConfig;
  competitionScope?: CompetitionScope;
  onChange: (next: ScoringConfig) => void;
}

const MULTIPLIER_QUICK_OPTIONS = [1, 1.5, 2, 3];

function parseNonNegativeInt(raw: string, max = 100): number {
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n) || n < 0) return 0;
  return Math.min(max, n);
}

function parseMultiplier(raw: string): number {
  const n = Number.parseFloat(raw.replace(',', '.'));
  if (Number.isNaN(n) || n < 0.5) return 1;
  return Math.min(10, Math.round(n * 100) / 100);
}

function getVisibleRounds(scope?: CompetitionScope): PlayoffRound[] {
  if (scope === 'REGULAR_SEASON') return ['REGULAR_SEASON'];
  if (scope === 'PLAYOFFS') return PLAYOFF_ONLY_ROUNDS;
  return ['REGULAR_SEASON', ...PLAYOFF_ONLY_ROUNDS];
}

export const ScoringConfigFields: React.FC<ScoringConfigFieldsProps> = ({
  value,
  competitionScope = 'PLAYOFFS',
  onChange,
}) => {
  const multipliers = {
    ...DEFAULT_ROUND_MULTIPLIERS,
    ...(value.round_multipliers ?? {}),
  };

  const update = <K extends keyof ScoringConfig>(key: K, nextVal: ScoringConfig[K]) => {
    onChange({ ...value, [key]: nextVal });
  };

  const updateRoundMultiplier = (round: PlayoffRound, mult: number) => {
    onChange({
      ...value,
      round_multipliers: {
        ...multipliers,
        [round]: mult,
      },
    });
  };

  const visibleRounds = getVisibleRounds(competitionScope);
  const baseMaxPoints = value.points_winner + value.points_exact_score;
  const sbMultiplier = multipliers.SUPER_BOWL ?? 1;
  const sbMaxPoints = Math.round(baseMaxPoints * sbMultiplier * 100) / 100;

  const isBolao2026 =
    value.bonus_stacking_mode === 'PER_TEAM' &&
    multipliers.SUPER_BOWL === 2 &&
    value.points_winner === 3 &&
    value.points_exact_score === 4 &&
    value.points_one_team_exact === 2;

  const isClassic =
    value.bonus_stacking_mode === 'EXCLUSIVE_TIER' &&
    multipliers.SUPER_BOWL === 1 &&
    value.points_winner === 3 &&
    value.points_exact_score === 4 &&
    value.points_one_team_exact === 2;

  return (
    <div className="rounded-xl border border-[#222936] bg-[#0D1017] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
          <Sliders className="h-4 w-4" /> Regras de Pontuação
        </div>
        <span className="tabular-nums-mono rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300">
          Máx. base: {baseMaxPoints} pts
          {competitionScope !== 'REGULAR_SEASON' && sbMultiplier !== 1
            ? ` • SB (${sbMultiplier}x): ${sbMaxPoints} pts`
            : ''}
        </span>
      </div>

      {/* 1-Click Presets */}
      <div className="mt-3">
        <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <Sparkles className="h-3 w-3 text-amber-400" /> Modelos prontos (1 clique)
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                ...SCORING_PRESETS.BOLAO_2026,
                round_multipliers: { ...SCORING_PRESETS.BOLAO_2026.round_multipliers },
              })
            }
            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
              isBolao2026
                ? 'border-amber-400/70 bg-amber-500/10 text-amber-100'
                : 'border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
            }`}
          >
            <div className="font-bold">Bolão 2026 (Planilha da Turma)</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              3 / 4 / 2 / ±2 (+1) • Bônus por time • Super Bowl 2x
            </div>
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...SCORING_PRESETS.CLASSIC,
                round_multipliers: { ...SCORING_PRESETS.CLASSIC.round_multipliers },
              })
            }
            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
              isClassic
                ? 'border-white/70 bg-[#181E2A] text-white'
                : 'border-[#222936] bg-[#12161E] text-slate-300 hover:border-[#333E52]'
            }`}
          >
            <div className="font-bold">Clássico (Exclusivo 1x)</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              3 / 4 / 2 / ±2 (+1) • Só maior bônus • 1x em todas as fases
            </div>
          </button>
        </div>
      </div>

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

      {/* Critério B — Bônus de Placar */}
      <div className="mt-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Bônus de Placar
          </span>
          <div className="inline-flex rounded-lg border border-[#222936] bg-[#12161E] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => update('bonus_stacking_mode', 'PER_TEAM')}
              className={`rounded-md px-2.5 py-1 font-bold transition ${
                value.bonus_stacking_mode === 'PER_TEAM'
                  ? 'bg-white text-[#0B0D11]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Por Time
            </button>
            <button
              type="button"
              onClick={() => update('bonus_stacking_mode', 'EXCLUSIVE_TIER')}
              className={`rounded-md px-2.5 py-1 font-bold transition ${
                value.bonus_stacking_mode === 'EXCLUSIVE_TIER'
                  ? 'bg-white text-[#0B0D11]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Exclusivo
            </button>
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-400">
          {value.bonus_stacking_mode === 'PER_TEAM' ? (
            <>
              <strong className="text-slate-200">Modo Por Time:</strong> se não cravar os 2 times,
              cada time é avaliado separadamente (ex.: cravou 1 time{' '}
              <strong className="text-slate-200">+</strong> outro time dentro da margem, ou 2 times
              dentro da margem somam os bônus).
            </>
          ) : (
            <>
              <strong className="text-slate-200">Modo Exclusivo:</strong> aplica apenas o maior
              bônus atingido no jogo (cravar 1 time não soma com aproximação do outro).
            </>
          )}
        </p>

        {/* Tier 1: Placar Cravado */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#222936] border-l-2 border-l-amber-400 bg-[#12161E] p-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white">1. Placar Cravado (os 2 times)</div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Acertou o placar exato de ambos os times. Junto com o vencedor, totaliza{' '}
              <strong className="text-amber-300">{baseMaxPoints} pts</strong> (na fase 1x).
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
              Acertou a pontuação exata de um dos times — vale mesmo se errar o vencedor.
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

        {/* Tier 3: Aproximação */}
        <div className="rounded-xl border border-[#222936] bg-[#12161E] p-3">
          <div className="text-xs font-bold text-white">3. Bônus de Aproximação</div>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
            Escolha como premiar quem chegou perto do placar de um time:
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
                Ficou a até ±{value.close_score_margin} pts do placar real de um time.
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

      {/* Multiplicador por Etapa */}
      <div className="mt-4 rounded-xl border border-[#222936] bg-[#12161E] p-3">
        <div className="text-xs font-bold text-white">Multiplicador por Etapa</div>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
          Defina pesos diferentes por rodada (ex.: <strong className="text-amber-300">Super Bowl 2x</strong>{' '}
          dobra vencedor e todos os bônus na final).
        </p>

        <div className="mt-2.5 divide-y divide-[#222936] rounded-lg border border-[#222936] bg-[#0D1017]">
          {visibleRounds.map((round) => {
            const current = multipliers[round] ?? 1;
            const label =
              round === 'CONFERENCE' ? 'Conference' : PLAYOFF_ROUND_LABELS[round];
            return (
              <div
                key={round}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span
                  className={`text-xs font-semibold ${
                    round === 'SUPER_BOWL' ? 'text-amber-300' : 'text-slate-200'
                  }`}
                >
                  {label}
                </span>
                <div className="flex items-center gap-1.5">
                  {MULTIPLIER_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateRoundMultiplier(round, opt)}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] font-bold transition ${
                        current === opt
                          ? round === 'SUPER_BOWL' && opt > 1
                            ? 'bg-amber-400 text-[#0B0D11]'
                            : 'bg-white text-[#0B0D11]'
                          : 'border border-[#262E3D] bg-[#141923] text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt}x
                    </button>
                  ))}
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={10}
                    value={current}
                    onChange={(e) => updateRoundMultiplier(round, parseMultiplier(e.target.value))}
                    aria-label={`Multiplicador ${label}`}
                    className="tabular-nums-mono w-14 rounded-md border border-[#2A3344] bg-[#0B0D11] px-1.5 py-1 text-center text-xs font-bold text-white focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Quick Example */}
      <div className="mt-3 space-y-1 rounded-lg border border-[#222936] bg-[#0B0D11] px-3 py-2 text-[11px] text-slate-400">
        <div>
          <strong className="text-slate-300">Exemplo (1x):</strong> jogo{' '}
          <span className="font-mono text-slate-200">27×24</span>, palpite{' '}
          <span className="font-mono text-slate-200">27×24</span> →{' '}
          <span className="font-mono text-emerald-300">+{value.points_winner}</span> (vencedor){' '}
          <span className="font-mono text-amber-300">+{value.points_exact_score}</span> (cravado) ={' '}
          <strong className="font-mono text-white">{baseMaxPoints} pts</strong>.
        </div>
        {competitionScope !== 'REGULAR_SEASON' && sbMultiplier !== 1 ? (
          <div>
            <strong className="text-amber-300">Super Bowl ({sbMultiplier}x):</strong> vencedor{' '}
            <span className="font-mono text-slate-200">
              +{Math.round(value.points_winner * sbMultiplier * 100) / 100}
            </span>
            , cravado{' '}
            <span className="font-mono text-slate-200">
              +{Math.round(value.points_exact_score * sbMultiplier * 100) / 100}
            </span>
            , 1 time{' '}
            <span className="font-mono text-slate-200">
              +{Math.round(value.points_one_team_exact * sbMultiplier * 100) / 100}
            </span>{' '}
            → máx. <strong className="font-mono text-amber-300">{sbMaxPoints} pts</strong>.
          </div>
        ) : null}
      </div>
    </div>
  );
};
