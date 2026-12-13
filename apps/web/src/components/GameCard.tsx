import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  PLAYOFF_ROUND_LABELS,
  type GameDTO,
  type SavePredictionInput,
  type ScoreTier,
} from '@nfl-pickem/shared';
import { TeamBadge } from './TeamBadge';

interface GameCardProps {
  game: GameDTO;
  totalMembers: number;
  currentUserId: string;
  isAdmin?: boolean;
  draft?: { away: number; home: number };
  onDraftChange?: (gameId: string, next: { away: number; home: number } | null) => void;
  onSavePrediction: (gameId: string, input: SavePredictionInput) => Promise<void>;
  onToggleReveal?: (gameId: string, reveal: boolean) => Promise<void>;
}

function formatKickoff(kickoffAt: string | null): string {
  if (!kickoffAt) return 'Data a definir';
  const d = new Date(kickoffAt);
  if (Number.isNaN(d.getTime())) return 'Data a definir';
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function getCountdownLabel(kickoffAt: string | null): string | null {
  if (!kickoffAt) return null;
  const diff = Date.parse(kickoffAt) - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return null;
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  if (days >= 1) return `${days}d ${hours % 24}h`;
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours >= 1) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

const TIER_BADGES: Record<ScoreTier, { label: string; className: string }> = {
  EXACT_SCORE: {
    label: 'Placar Cravado',
    className: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  },
  ONE_TEAM_EXACT: {
    label: '1 Time Cravado',
    className: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  },
  CLOSE_MARGIN: {
    label: 'Margem Próxima',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  CLOSEST_POOL: {
    label: 'Mais Próximo',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  NONE: {
    label: 'Sem bônus',
    className: 'border-[#262E3D] bg-[#181D27] text-slate-400',
  },
};

export const GameCard: React.FC<GameCardProps> = ({
  game,
  totalMembers,
  currentUserId,
  isAdmin = false,
  draft,
  onDraftChange,
  onSavePrediction,
  onToggleReveal,
}) => {
  const defaultAway = game.my_prediction?.predicted_away_score ?? 0;
  const defaultHome = game.my_prediction?.predicted_home_score ?? 0;

  const [localAway, setLocalAway] = useState<number>(draft?.away ?? defaultAway);
  const [localHome, setLocalHome] = useState<number>(draft?.home ?? defaultHome);
  const [saving, setSaving] = useState(false);
  const [togglingReveal, setTogglingReveal] = useState(false);
  const [showRevealed, setShowRevealed] = useState(
    game.status === 'FINISHED' || game.status === 'IN_PROGRESS',
  );

  useEffect(() => {
    if (draft) {
      setLocalAway(draft.away);
      setLocalHome(draft.home);
    } else {
      setLocalAway(game.my_prediction?.predicted_away_score ?? 0);
      setLocalHome(game.my_prediction?.predicted_home_score ?? 0);
    }
  }, [
    draft,
    game.my_prediction?.predicted_away_score,
    game.my_prediction?.predicted_home_score,
  ]);

  const awayScore = draft ? draft.away : localAway;
  const homeScore = draft ? draft.home : localHome;

  const updateScores = (nextAway: number, nextHome: number) => {
    setLocalAway(nextAway);
    setLocalHome(nextHome);
    if (onDraftChange) {
      const matchesSaved =
        (game.my_prediction !== null &&
          game.my_prediction.predicted_away_score === nextAway &&
          game.my_prediction.predicted_home_score === nextHome) ||
        (game.my_prediction === null && nextAway === 0 && nextHome === 0);
      onDraftChange(game.id, matchesSaved ? null : { away: nextAway, home: nextHome });
    }
  };

  const isTie = awayScore === homeScore;
  const hasSavedPrediction = game.my_prediction !== null;
  const isDirty =
    !hasSavedPrediction ||
    game.my_prediction?.predicted_away_score !== awayScore ||
    game.my_prediction?.predicted_home_score !== homeScore;

  const countdown = game.can_predict ? getCountdownLabel(game.kickoff_at) : null;

  const actualWinner: 'AWAY' | 'HOME' | 'TIE' | null =
    game.status === 'FINISHED' &&
    game.actual_away_score !== null &&
    game.actual_home_score !== null
      ? game.actual_away_score > game.actual_home_score
        ? 'AWAY'
        : game.actual_home_score > game.actual_away_score
          ? 'HOME'
          : 'TIE'
      : null;

  const pickedWinner: 'AWAY' | 'HOME' | null = game.can_predict
    ? awayScore > homeScore
      ? 'AWAY'
      : homeScore > awayScore
        ? 'HOME'
        : null
    : game.my_prediction
      ? game.my_prediction.predicted_away_score > game.my_prediction.predicted_home_score
        ? 'AWAY'
        : 'HOME'
      : null;

  const handleStep = (side: 'away' | 'home', delta: number) => {
    if (side === 'away') {
      updateScores(Math.max(0, Math.min(150, awayScore + delta)), homeScore);
    } else {
      updateScores(awayScore, Math.max(0, Math.min(150, homeScore + delta)));
    }
  };

  const handleSave = async () => {
    if (isTie || !game.can_predict) return;
    setSaving(true);
    try {
      await onSavePrediction(game.id, {
        predicted_away_score: awayScore,
        predicted_home_score: homeScore,
      });
      onDraftChange?.(game.id, null);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReveal = async () => {
    if (!onToggleReveal || !game.has_started) return;
    setTogglingReveal(true);
    try {
      await onToggleReveal(game.id, !game.is_revealed);
    } finally {
      setTogglingReveal(false);
    }
  };

  const tieMessage =
    game.round === 'REGULAR_SEASON'
      ? 'Escolha um vencedor (empates não são aceitos no palpite).'
      : 'Sem empate nos playoffs da NFL — escolha um vencedor!';

  return (
    <article
      className={`animate-fade-up broadcast-card broadcast-card-hover overflow-hidden rounded-2xl ${
        game.round === 'SUPER_BOWL' ? 'border-amber-500/45' : ''
      }`}
    >
      {/* Top Scoreboard Metadata Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222936] bg-[#0D1017] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
              game.round === 'SUPER_BOWL'
                ? 'bg-amber-500/15 text-amber-300'
                : 'bg-[#1A2130] text-slate-300'
            }`}
          >
            {game.round === 'REGULAR_SEASON'
              ? `Semana ${game.week_number}`
              : PLAYOFF_ROUND_LABELS[game.round]}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {formatKickoff(game.kickoff_at)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {game.status === 'OPEN' && game.can_predict ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <Clock className="h-3 w-3" />
              {countdown ? `Fecha em ${countdown}` : 'Aberto'}
            </span>
          ) : null}

          {game.status === 'OPEN' && !game.can_predict ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Lock className="h-3 w-3" /> Travado
            </span>
          ) : null}

          {game.status === 'LOCKED' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#2A3344] bg-[#181D27] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Lock className="h-3 w-3" /> A definir
            </span>
          ) : null}

          {game.status === 'IN_PROGRESS' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Clock className="h-3 w-3" /> Em andamento
            </span>
          ) : null}

          {game.status === 'FINISHED' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#2C3545] bg-[#181D27] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-200">
              <Check className="h-3 w-3" /> Final
            </span>
          ) : null}
        </div>
      </div>

      {/* Matchup Stage */}
      <div className="p-4 sm:p-5">
        <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-slate-500">
          <span>Visitante</span>
          <span>Mandante</span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
          <TeamBadge
            code={game.away_team}
            seed={game.away_seed}
            align="left"
            isPickedWinner={pickedWinner === 'AWAY'}
            isActualWinner={actualWinner === 'AWAY'}
          />

          <div className="flex flex-col items-center justify-center px-1">
            {game.status === 'FINISHED' &&
            game.actual_away_score !== null &&
            game.actual_home_score !== null ? (
              <div className="rounded-xl border border-[#283142] bg-[#0D1017] px-3 py-1.5 text-center">
                <div className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">
                  Final
                </div>
                <div className="mt-0.5 font-display text-xl font-extrabold text-white tabular-nums sm:text-2xl">
                  <span className={actualWinner === 'AWAY' ? 'text-amber-300' : 'text-slate-400'}>
                    {game.actual_away_score}
                  </span>
                  <span className="mx-1 text-slate-600">-</span>
                  <span className={actualWinner === 'HOME' ? 'text-amber-300' : 'text-slate-400'}>
                    {game.actual_home_score}
                  </span>
                </div>
              </div>
            ) : (
              <span className="font-display text-sm font-bold tracking-widest text-slate-500">
                VS
              </span>
            )}
          </div>

          <TeamBadge
            code={game.home_team}
            seed={game.home_seed}
            align="right"
            isPickedWinner={pickedWinner === 'HOME'}
            isActualWinner={actualWinner === 'HOME'}
          />
        </div>

        {/* Interactive Score Input (OPEN & before kickoff) */}
        {game.can_predict ? (
          <div className="mt-4 rounded-xl border border-[#222936] bg-[#0D1017] p-3.5 sm:p-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
              {/* Away Score Controls */}
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStep('away', -1)}
                    className="flex h-11 w-10 items-center justify-center rounded-lg border border-[#262E3D] bg-[#161B24] text-slate-200 transition hover:bg-[#1E2532] active:scale-95"
                    aria-label="Diminuir placar visitante"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    value={awayScore}
                    onChange={(e) =>
                      updateScores(
                        Math.max(0, Math.min(150, parseInt(e.target.value || '0', 10) || 0)),
                        homeScore,
                      )
                    }
                    className={`h-11 w-14 rounded-lg border bg-[#0B0D11] text-center font-display text-2xl font-extrabold text-white tabular-nums focus:outline-none ${
                      pickedWinner === 'AWAY'
                        ? 'border-white/75'
                        : 'border-[#262E3D] focus:border-slate-400'
                    }`}
                    aria-label="Placar visitante"
                  />
                  <button
                    type="button"
                    onClick={() => handleStep('away', 1)}
                    className="flex h-11 w-10 items-center justify-center rounded-lg border border-[#262E3D] bg-[#161B24] text-slate-200 transition hover:bg-[#1E2532] active:scale-95"
                    aria-label="Aumentar placar visitante"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep('away', -3)}
                    className="rounded border border-[#222936] bg-[#141923] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-400 hover:border-[#333E52] hover:text-slate-200"
                  >
                    -3
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep('away', 3)}
                    className="rounded border border-[#222936] bg-[#141923] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300 hover:border-[#333E52] hover:text-white"
                  >
                    +3 FG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep('away', 7)}
                    className="rounded border border-[#222936] bg-[#141923] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300 hover:border-[#333E52] hover:text-white"
                  >
                    +7 TD
                  </button>
                </div>
              </div>

              <span className="font-mono text-xs font-bold text-slate-600">X</span>

              {/* Home Score Controls */}
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStep('home', -1)}
                    className="flex h-11 w-10 items-center justify-center rounded-lg border border-[#262E3D] bg-[#161B24] text-slate-200 transition hover:bg-[#1E2532] active:scale-95"
                    aria-label="Diminuir placar mandante"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    value={homeScore}
                    onChange={(e) =>
                      updateScores(
                        awayScore,
                        Math.max(0, Math.min(150, parseInt(e.target.value || '0', 10) || 0)),
                      )
                    }
                    className={`h-11 w-14 rounded-lg border bg-[#0B0D11] text-center font-display text-2xl font-extrabold text-white tabular-nums focus:outline-none ${
                      pickedWinner === 'HOME'
                        ? 'border-white/75'
                        : 'border-[#262E3D] focus:border-slate-400'
                    }`}
                    aria-label="Placar mandante"
                  />
                  <button
                    type="button"
                    onClick={() => handleStep('home', 1)}
                    className="flex h-11 w-10 items-center justify-center rounded-lg border border-[#262E3D] bg-[#161B24] text-slate-200 transition hover:bg-[#1E2532] active:scale-95"
                    aria-label="Aumentar placar mandante"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep('home', -3)}
                    className="rounded border border-[#222936] bg-[#141923] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-400 hover:border-[#333E52] hover:text-slate-200"
                  >
                    -3
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep('home', 3)}
                    className="rounded border border-[#222936] bg-[#141923] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300 hover:border-[#333E52] hover:text-white"
                  >
                    +3 FG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep('home', 7)}
                    className="rounded border border-[#222936] bg-[#141923] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300 hover:border-[#333E52] hover:text-white"
                  >
                    +7 TD
                  </button>
                </div>
              </div>
            </div>

            {isTie && (awayScore > 0 || Boolean(draft)) ? (
              <p className="mt-3 rounded-lg border border-red-500/35 bg-red-500/10 py-1.5 text-center text-xs font-semibold text-red-300">
                {tieMessage}
              </p>
            ) : null}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#222936] pt-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                <span>
                  Oculto até o kickoff •{' '}
                  <strong className="font-mono text-slate-200">
                    {game.submitted_count}/{totalMembers}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                disabled={isTie || saving || !isDirty}
                onClick={handleSave}
                className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                  hasSavedPrediction && !isDirty
                    ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'bg-white text-[#0B0D11] hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-45'
                }`}
              >
                {saving
                  ? 'Salvando...'
                  : hasSavedPrediction && !isDirty
                    ? 'Palpite Salvo ✓'
                    : hasSavedPrediction
                      ? 'Atualizar Palpite'
                      : 'Confirmar Palpite'}
              </button>
            </div>
          </div>
        ) : null}

        {/* Locked placeholder */}
        {game.status === 'LOCKED' ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#262E3D] bg-[#0D1017] px-4 py-3 text-center text-xs text-slate-400">
            Confronto aguardando definição oficial dos times pela NFL.
          </div>
        ) : null}

        {/* My Prediction summary, points & visibility after game starts */}
        {game.has_started ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#222936] bg-[#0D1017] px-3.5 py-2.5">
              <div className="text-xs">
                <span className="text-slate-400">Seu palpite: </span>
                {game.my_prediction ? (
                  <strong className="font-display text-sm text-white tabular-nums">
                    {game.away_team} {game.my_prediction.predicted_away_score} x{' '}
                    {game.my_prediction.predicted_home_score} {game.home_team}
                  </strong>
                ) : (
                  <span className="italic text-slate-500">Não enviado</span>
                )}
              </div>

              {game.status === 'FINISHED' &&
              game.my_prediction?.points_total !== null &&
              game.my_prediction ? (
                <div className="flex items-center gap-2">
                  {game.my_prediction.score_tier ? (
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        TIER_BADGES[game.my_prediction.score_tier].className
                      }`}
                    >
                      {TIER_BADGES[game.my_prediction.score_tier].label}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300 tabular-nums">
                    <Sparkles className="h-3.5 w-3.5" /> +{game.my_prediction.points_total} pts
                  </span>
                </div>
              ) : null}
            </div>

            {game.my_prediction?.reasons && game.my_prediction.reasons.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {game.my_prediction.reasons.map((r, idx) => (
                  <span
                    key={`${r.code}-${idx}`}
                    className="rounded-lg border border-[#222936] bg-[#161B24] px-2.5 py-1 text-[11px] text-slate-300"
                  >
                    {r.label}
                  </span>
                ))}
              </div>
            ) : null}

            {isAdmin && onToggleReveal ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2B3445] bg-[#161B24] px-3.5 py-2 text-xs">
                <span className="text-slate-300">
                  {game.is_revealed
                    ? 'Palpites liberados para todos'
                    : 'Palpites aguardando sua liberação'}
                </span>
                <button
                  type="button"
                  disabled={togglingReveal}
                  onClick={handleToggleReveal}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                    game.is_revealed
                      ? 'border border-[#333E52] bg-[#1E2532] text-slate-200 hover:bg-[#273041]'
                      : 'bg-white text-[#0B0D11] hover:bg-slate-200'
                  }`}
                >
                  {game.is_revealed ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      {togglingReveal ? 'Salvando...' : 'Ocultar Palpites'}
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      {togglingReveal ? 'Liberando...' : 'Liberar Palpites'}
                    </>
                  )}
                </button>
              </div>
            ) : null}

            {!game.is_revealed ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#222936] bg-[#0D1017] px-3.5 py-2.5 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                  Palpites dos outros participantes aguardando liberação do comissário.
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {game.submitted_count}/{totalMembers}
                </span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowRevealed((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-[#222936] bg-[#161B24] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-[#1B212C]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                    Palpites da Galera ({game.revealed_predictions.length})
                  </span>
                  {showRevealed ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {showRevealed ? (
                  <div className="divide-y divide-[#222936] overflow-hidden rounded-xl border border-[#222936] bg-[#0D1017]">
                    {game.revealed_predictions.length === 0 ? (
                      <div className="px-4 py-3 text-center text-xs text-slate-500">
                        Nenhum palpite registrado neste jogo.
                      </div>
                    ) : (
                      game.revealed_predictions.map((pred) => {
                        const isMe = pred.user_id === currentUserId;
                        return (
                          <div
                            key={pred.id}
                            className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs ${
                              isMe ? 'bg-[#171E2B]' : ''
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2B3445] bg-[#181D27] font-bold text-slate-200">
                                {pred.user_name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-slate-100">
                                  {pred.user_name}{' '}
                                  {isMe ? <span className="text-emerald-400">(você)</span> : null}
                                </div>
                                {pred.reasons.length > 0 ? (
                                  <div className="truncate text-[10px] text-slate-400">
                                    {pred.reasons.map((r) => r.label).join(' • ')}
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <span className="rounded-lg border border-[#222936] bg-[#141923] px-2.5 py-1 text-xs font-bold text-slate-100 tabular-nums">
                                {pred.predicted_away_score} x {pred.predicted_home_score}
                              </span>
                              {pred.points_total !== null ? (
                                <span
                                  className={`min-w-[52px] text-right font-bold tabular-nums ${
                                    pred.points_total > 0 ? 'text-amber-300' : 'text-slate-500'
                                  }`}
                                >
                                  +{pred.points_total} pts
                                </span>
                              ) : null}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>
    </article>
  );
};
