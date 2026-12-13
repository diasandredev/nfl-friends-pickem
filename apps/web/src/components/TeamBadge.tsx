import React, { useEffect, useState } from 'react';
import { getTeamByCode, getTeamLogoUrl } from '@nfl-pickem/shared';

interface TeamBadgeProps {
  code: string | null;
  seed?: number | null;
  align?: 'left' | 'right';
  compact?: boolean;
  isPickedWinner?: boolean;
  isActualWinner?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamBadge: React.FC<TeamBadgeProps> = ({
  code,
  seed,
  align = 'left',
  compact = false,
  isPickedWinner = false,
  isActualWinner = false,
  size = 'md',
}) => {
  const team = getTeamByCode(code);
  const logoUrl = getTeamLogoUrl(code);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const boxSize =
    size === 'lg'
      ? 'h-14 w-14 sm:h-16 sm:w-16'
      : size === 'sm'
        ? 'h-9 w-9'
        : 'h-12 w-12';

  if (!team) {
    return (
      <div
        className={`flex items-center gap-2.5 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}
      >
        <div
          className={`flex shrink-0 items-center justify-center rounded-xl border border-dashed border-[#2C3545] bg-[#181D27] font-display text-sm font-bold text-slate-500 ${boxSize}`}
        >
          TBD
        </div>
        <div className="min-w-0">
          <div className="font-display text-lg font-bold uppercase tracking-wide text-slate-400">
            A definir
          </div>
          {seed ? (
            <div className="font-mono text-[11px] text-slate-500">Seed #{seed}</div>
          ) : null}
        </div>
      </div>
    );
  }

  const tileBorder = isActualWinner
    ? 'border-amber-400/80'
    : isPickedWinner
      ? 'border-white/75'
      : 'border-[#262E3D]';

  return (
    <div
      className={`flex items-center gap-3 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}
    >
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-[#181D27] p-1.5 ${boxSize} ${tileBorder}`}
      >
        {/* Crisp 3px solid vertical team-color stripe */}
        <span
          className={`absolute inset-y-0 w-[3px] ${align === 'right' ? 'right-0' : 'left-0'}`}
          style={{ backgroundColor: team.primaryColor }}
          aria-hidden="true"
        />

        {logoUrl && !imgFailed ? (
          <img
            src={logoUrl}
            alt={`${team.city} ${team.name}`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="font-display text-sm font-extrabold tracking-wider text-white">
            {team.code}
          </span>
        )}

        {seed ? (
          <span
            className={`absolute bottom-0.5 rounded bg-[#0B0D11] px-1 font-mono text-[9px] font-bold text-slate-200 ${
              align === 'right' ? 'left-0.5' : 'right-0.5'
            }`}
          >
            #{seed}
          </span>
        ) : null}
      </div>

      <div className="min-w-0">
        <div className="truncate font-display text-lg font-extrabold uppercase leading-none tracking-wide text-white sm:text-xl">
          {compact ? team.code : team.name}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
          {align === 'right' ? (
            <>
              <span className="font-mono text-[10px] uppercase text-slate-500">
                {team.conference}
              </span>
              <span>•</span>
              <span className="truncate">{team.city}</span>
            </>
          ) : (
            <>
              <span className="truncate">{team.city}</span>
              <span>•</span>
              <span className="font-mono text-[10px] uppercase text-slate-500">
                {team.conference}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
