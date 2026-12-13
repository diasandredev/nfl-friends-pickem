import React from 'react';
import { Award, CheckCircle2, Flame, Target, Trophy } from 'lucide-react';
import {
  PLAYOFF_ROUND_LABELS,
  PLAYOFF_ROUNDS,
  type PredictionsVisibilityMode,
  type ScoringConfig,
} from '@nfl-pickem/shared';

interface ScoringRulesCardProps {
  config: ScoringConfig;
  visibilityMode?: PredictionsVisibilityMode;
}

export const ScoringRulesCard: React.FC<ScoringRulesCardProps> = ({
  config,
  visibilityMode = 'AUTO_ON_KICKOFF',
}) => {
  const maxPointsPerGame = config.points_winner + config.points_exact_score;
  const isPerTeam = config.bonus_stacking_mode === 'PER_TEAM';
  const nonDefaultMultipliers = PLAYOFF_ROUNDS.filter(
    (r) => (config.round_multipliers?.[r] ?? 1) !== 1,
  );

  return (
    <div className="space-y-4">
      <div className="broadcast-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222936] pb-4">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Motor de Pontuação
            </p>
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white sm:text-3xl">
              Regras &amp; Precedência
            </h2>
          </div>
          <div className="rounded-xl border border-[#2B3445] bg-[#0D1017] px-4 py-2 text-right">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Máximo por Jogo
            </div>
            <div className="tabular-nums-mono text-2xl font-extrabold text-amber-300">
              {maxPointsPerGame} pts
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {/* Critério A */}
          <div className="rounded-xl border border-[#222936] border-l-2 border-l-emerald-400 bg-[#0D1017] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-emerald-400" />
                <span className="font-display text-lg font-bold uppercase tracking-wide text-white">
                  Critério A — Vencedor (Base)
                </span>
              </div>
              <span className="tabular-nums-mono rounded-lg bg-emerald-500/15 px-2.5 py-1 text-sm font-bold text-emerald-300">
                +{config.points_winner} pts
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              O time que você apontou com maior placar venceu o jogo. Soma de forma independente
              com o bônus de placar abaixo.
            </p>
          </div>

          {/* Exclusão mútua */}
          <div className="rounded-xl border border-[#222936] border-l-2 border-l-amber-400 bg-[#0D1017] p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-amber-400" />
              <span className="font-display text-lg font-bold uppercase tracking-wide text-white">
                Critério B — Bônus de Placar
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {isPerTeam ? (
                <>
                  Modo <strong className="text-slate-200">Por Time</strong>: se não cravar ambos os
                  times, cada time é avaliado separadamente (ex.: 1 time cravado + outro na margem,
                  ou 2 times na margem somam os bônus).
                </>
              ) : (
                <>
                  Os tiers abaixo são <strong className="text-slate-200">mutuamente exclusivos</strong>:
                  você recebe apenas o maior tier atingido naquele jogo (não acumulam entre si).
                </>
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {/* Tier 1 */}
          <div className="rounded-xl border border-[#222936] border-l-2 border-l-amber-400 bg-[#0D1017] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-amber-300">
                <Flame className="h-4 w-4" /> Tier 1
              </span>
              <span className="tabular-nums-mono rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-200">
                +{config.points_exact_score} pts
              </span>
            </div>
            <h3 className="mt-2 font-display text-lg font-bold uppercase text-white">
              Placar Cravado (Exato)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Acertou exatamente o placar de ambos os times. Com o vencedor, totaliza{' '}
              <strong className="text-amber-300">{maxPointsPerGame} pontos</strong>.
            </p>
          </div>

          {/* Tier 2 */}
          <div className="rounded-xl border border-[#222936] border-l-2 border-l-sky-400 bg-[#0D1017] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-sky-300">
                <Target className="h-4 w-4" /> Tier 2
              </span>
              <span className="tabular-nums-mono rounded-md bg-sky-500/15 px-2 py-0.5 text-xs font-bold text-sky-200">
                +{config.points_one_team_exact} pts
              </span>
            </div>
            <h3 className="mt-2 font-display text-lg font-bold uppercase text-white">
              Cravou 1 Time
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Não cravou os dois, mas acertou o placar exato de um dos times — vale mesmo se errou
              o vencedor do jogo.
            </p>
          </div>

          {/* Tier 3 */}
          <div className="rounded-xl border border-[#222936] border-l-2 border-l-emerald-400 bg-[#0D1017] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-emerald-300">
                <Award className="h-4 w-4" /> Tier 3 (Fallback)
              </span>
              <span className="tabular-nums-mono rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">
                +
                {config.tier3_mode === 'FIXED_MARGIN'
                  ? config.points_close_score
                  : config.points_closest_pool}{' '}
                pt
              </span>
            </div>
            <h3 className="mt-2 font-display text-lg font-bold uppercase text-white">
              {config.tier3_mode === 'FIXED_MARGIN'
                ? `Margem Fixa (±${config.close_score_margin})`
                : 'Mais Próximo do Bolão'}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {config.tier3_mode === 'FIXED_MARGIN'
                ? `Avaliado só se não atingiu Tier 1/2. Diferença de até ±${config.close_score_margin} pontos em pelo menos um time (conta apenas 1x).`
                : 'Se ninguém do bolão cravou nenhum time no jogo, quem tiver a menor diferença absoluta para qualquer um dos times ganha o bônus.'}
            </p>
          </div>
        </div>
      </div>

      {nonDefaultMultipliers.length > 0 ? (
        <div className="broadcast-card rounded-2xl p-5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-widest text-amber-300">
            Multiplicadores por Etapa
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Fases especiais multiplicam tanto o acerto do vencedor quanto os bônus de placar:
          </p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {nonDefaultMultipliers.map((round) => {
              const mult = config.round_multipliers?.[round] ?? 1;
              const roundMax = Math.round(maxPointsPerGame * mult * 100) / 100;
              return (
                <div
                  key={round}
                  className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs"
                >
                  <span className="font-bold text-white">{PLAYOFF_ROUND_LABELS[round]}</span>
                  <span className="font-mono font-extrabold text-amber-300">{mult}x</span>
                  <span className="text-slate-400">(máx. {roundMax} pts)</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="broadcast-card rounded-2xl p-4 text-xs leading-relaxed text-slate-400">
        <strong className="text-slate-200">Regra anti-cópia e revelação dos palpites:</strong>{' '}
        {visibilityMode === 'MANUAL_BY_ADMIN'
          ? 'Os palpites ficam ocultos antes do kickoff e após o início só são revelados quando o comissário liberar jogo a jogo.'
          : 'Palpites dos adversários ficam ocultos até o horário oficial de kickoff e são revelados automaticamente quando o jogo começa (salvo ajuste individual do comissário).'}
        {' '}Empates não são permitidos em jogos eliminatórios dos playoffs da NFL.
      </div>
    </div>
  );
};
