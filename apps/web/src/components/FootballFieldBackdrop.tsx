import React, { useEffect, useRef, useState } from 'react';

const YARD_SECTIONS = [
  { x: 140, label: null },
  { x: 256, label: '10', arrow: 'left' as const },
  { x: 372, label: '20', arrow: 'left' as const },
  { x: 488, label: '30', arrow: 'left' as const },
  { x: 604, label: '40', arrow: 'left' as const },
  { x: 720, label: '50', arrow: null },
  { x: 836, label: '40', arrow: 'right' as const },
  { x: 952, label: '30', arrow: 'right' as const },
  { x: 1068, label: '20', arrow: 'right' as const },
  { x: 1184, label: '10', arrow: 'right' as const },
  { x: 1300, label: null },
];

// 100 yards between x=140 and x=1300 => 11.6px per yard
const HASH_MARKS = Array.from({ length: 99 }, (_, i) => i + 1).filter((y) => y % 5 !== 0);
const FIVE_YARD_LINES = Array.from({ length: 19 }, (_, i) => (i + 1) * 5).filter((y) => y % 10 !== 0);

interface TacticalPlay {
  id: string;
  qb: { x: number; y: number };
  offense: Array<{ x: number; y: number }>;
  defense: Array<{ x: number; y: number }>;
  decoyRoute?: string;
  primaryRoute: string;
  passArc: string;
  target: { x: number; y: number };
  pointsLabel: string;
  subLabel: string;
  accent: string;
  badgePos: { x: number; y: number };
}

// Staged inside the safe visible left & right flanks around the centered login card
const TACTICAL_PLAYS: TacticalPlay[] = [
  {
    id: 'left-deep-post',
    qb: { x: 455, y: 540 },
    offense: [
      { x: 430, y: 310 },
      { x: 430, y: 660 },
      { x: 448, y: 590 },
    ],
    defense: [
      { x: 340, y: 326 },
      { x: 295, y: 465 },
      { x: 345, y: 635 },
    ],
    decoyRoute: 'M 430 660 L 330 660 L 285 710',
    primaryRoute: 'M 430 310 L 300 310 L 185 405',
    passArc: 'M 455 540 Q 320 260 185 405',
    target: { x: 185, y: 405 },
    pointsLabel: '+6 PTS',
    subLabel: 'TOUCHDOWN',
    accent: '#F59E0B',
    badgePos: { x: 255, y: 345 },
  },
  {
    id: 'right-corner-fade',
    qb: { x: 985, y: 560 },
    offense: [
      { x: 1015, y: 315 },
      { x: 1015, y: 675 },
      { x: 998, y: 605 },
    ],
    defense: [
      { x: 1098, y: 332 },
      { x: 1142, y: 468 },
      { x: 1102, y: 645 },
    ],
    decoyRoute: 'M 1015 675 L 1110 675 L 1160 620',
    primaryRoute: 'M 1015 315 L 1145 315 L 1255 235',
    passArc: 'M 985 560 Q 1125 220 1255 235',
    target: { x: 1255, y: 235 },
    pointsLabel: '+6 PTS',
    subLabel: 'TOUCHDOWN',
    accent: '#34D399',
    badgePos: { x: 1185, y: 182 },
  },
  {
    id: 'left-clutch-fg',
    qb: { x: 430, y: 470 },
    offense: [
      { x: 398, y: 440 },
      { x: 398, y: 470 },
      { x: 398, y: 500 },
    ],
    defense: [
      { x: 364, y: 434 },
      { x: 364, y: 470 },
      { x: 364, y: 506 },
    ],
    primaryRoute: 'M 430 470 L 398 470',
    passArc: 'M 430 470 Q 285 280 156 450',
    target: { x: 156, y: 450 },
    pointsLabel: '+3 PTS',
    subLabel: 'FIELD GOAL',
    accent: '#38BDF8',
    badgePos: { x: 245, y: 386 },
  },
  {
    id: 'right-slant-redzone',
    qb: { x: 990, y: 420 },
    offense: [
      { x: 1020, y: 640 },
      { x: 1020, y: 290 },
      { x: 1002, y: 475 },
    ],
    defense: [
      { x: 1105, y: 610 },
      { x: 1135, y: 470 },
      { x: 1100, y: 315 },
    ],
    decoyRoute: 'M 1020 290 L 1140 290 L 1185 250',
    primaryRoute: 'M 1020 640 L 1110 640 L 1235 510',
    passArc: 'M 990 420 Q 1120 400 1235 510',
    target: { x: 1235, y: 510 },
    pointsLabel: '+2 PTS',
    subLabel: '2-PT CONVERSION',
    accent: '#F59E0B',
    badgePos: { x: 1180, y: 445 },
  },
];

const PLAY_DURATION_MS = 4800;

interface BallPose {
  x: number;
  y: number;
  angle: number;
  visible: boolean;
}

export const FootballFieldBackdrop: React.FC = () => {
  const [playIndex, setPlayIndex] = useState(0);
  const [phase, setPhase] = useState(0); // 0..1 progress through current play
  const [ballPose, setBallPose] = useState<BallPose>({ x: 0, y: 0, angle: 0, visible: false });
  const [routeLen, setRouteLen] = useState(320);
  const [decoyLen, setDecoyLen] = useState(180);
  const [passLen, setPassLen] = useState(380);

  const passPathRef = useRef<SVGPathElement | null>(null);
  const routePathRef = useRef<SVGPathElement | null>(null);
  const decoyPathRef = useRef<SVGPathElement | null>(null);

  const play = TACTICAL_PLAYS[playIndex];

  useEffect(() => {
    if (passPathRef.current) setPassLen(passPathRef.current.getTotalLength());
    if (routePathRef.current) setRouteLen(routePathRef.current.getTotalLength());
    if (decoyPathRef.current) setDecoyLen(decoyPathRef.current.getTotalLength());

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= PLAY_DURATION_MS) {
        setPlayIndex((prev) => (prev + 1) % TACTICAL_PLAYS.length);
        return;
      }

      const p = elapsed / PLAY_DURATION_MS;
      setPhase(p);

      // Football flies from p = 0.22 to p = 0.56
      const pathEl = passPathRef.current;
      if (pathEl && p >= 0.22 && p <= 0.6) {
        const total = pathEl.getTotalLength();
        const rawT = Math.min(1, Math.max(0, (p - 0.22) / 0.34));
        // Smooth ease-out curve
        const t = 1 - Math.pow(1 - rawT, 2.2);
        const dist = t * total;
        const pt = pathEl.getPointAtLength(dist);
        const ahead = pathEl.getPointAtLength(Math.min(total, dist + 2));
        const angle = (Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180) / Math.PI;
        setBallPose({ x: pt.x, y: pt.y, angle, visible: true });
      } else {
        setBallPose((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playIndex]);

  // Derived animation opacities & dash offsets driven cleanly by `phase` (0..1)
  const sceneOpacity =
    phase < 0.08 ? phase / 0.08 : phase > 0.88 ? Math.max(0, (1 - phase) / 0.12) : 1;

  const routeProgress = Math.min(1, Math.max(0, (phase - 0.04) / 0.36));
  const passProgress = Math.min(1, Math.max(0, (phase - 0.22) / 0.34));
  const passEased = 1 - Math.pow(1 - passProgress, 2.2);

  const ringProgress = Math.min(1, Math.max(0, (phase - 0.55) / 0.26));
  const ringOpacity = ringProgress > 0 && ringProgress < 1 ? (1 - ringProgress) * 0.9 : 0;
  const ringRadius = 10 + ringProgress * 30;

  const badgeProgress = Math.min(1, Math.max(0, (phase - 0.56) / 0.12));
  const badgeOpacity =
    phase < 0.56 ? 0 : phase > 0.88 ? Math.max(0, (1 - phase) / 0.12) : badgeProgress;
  const badgeOffsetY = (1 - badgeProgress) * 12;

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden bg-[#08100D]"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full select-none"
      >
        <defs>
          <radialGradient id="field-vignette" cx="50%" cy="50%" r="76%">
            <stop offset="0%" stopColor="#08100D" stopOpacity="0.08" />
            <stop offset="72%" stopColor="#070D0B" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#050807" stopOpacity="0.72" />
          </radialGradient>

          <pattern
            id="endzone-hatch"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="18"
              stroke="rgba(255,255,255,0.05)"
              strokeWidth="2"
            />
          </pattern>

          <marker
            id="route-arrow"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="rgba(255,255,255,0.75)" />
          </marker>

          <mask
            id={`pass-mask-${play.id}`}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="1440"
            height="900"
          >
            <path
              d={play.passArc}
              fill="none"
              stroke="white"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={passLen}
              strokeDashoffset={passLen * (1 - passEased)}
            />
          </mask>
        </defs>

        {/* Base Turf */}
        <rect x="0" y="0" width="1440" height="900" fill="#0B1612" />

        {/* Alternating 10-yard mowed turf bands */}
        {Array.from({ length: 10 }, (_, i) => {
          const x = 140 + i * 116;
          return (
            <rect
              key={`band-${i}`}
              x={x}
              y={54}
              width={116}
              height={792}
              fill={i % 2 === 0 ? '#0E1D17' : '#0B1612'}
            />
          );
        })}

        {/* Left & Right End Zones */}
        <rect x="24" y="54" width="116" height="792" fill="#091310" />
        <rect x="24" y="54" width="116" height="792" fill="url(#endzone-hatch)" />
        <rect x="1300" y="54" width="116" height="792" fill="#091310" />
        <rect x="1300" y="54" width="116" height="792" fill="url(#endzone-hatch)" />

        {/* End Zone Typography */}
        <text
          x="82"
          y="450"
          textAnchor="middle"
          dominantBaseline="central"
          transform="rotate(-90 82 450)"
          fill="rgba(255,255,255,0.08)"
          fontFamily="'Barlow Condensed', sans-serif"
          fontWeight="800"
          fontSize="74"
          letterSpacing="16"
        >
          PICK&apos;EM
        </text>
        <text
          x="1358"
          y="450"
          textAnchor="middle"
          dominantBaseline="central"
          transform="rotate(90 1358 450)"
          fill="rgba(255,255,255,0.08)"
          fontFamily="'Barlow Condensed', sans-serif"
          fontWeight="800"
          fontSize="74"
          letterSpacing="16"
        >
          NFL
        </text>

        {/* Outer Field Boundary */}
        <rect
          x="24"
          y="54"
          width="1392"
          height="792"
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="3"
        />

        {/* 5-yard intermediate lines */}
        {FIVE_YARD_LINES.map((yard) => {
          const x = 140 + yard * 11.6;
          return (
            <line
              key={`five-${yard}`}
              x1={x}
              y1={54}
              x2={x}
              y2={846}
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Goal lines & 10-yard lines */}
        {YARD_SECTIONS.map(({ x, label, arrow }) => {
          const isGoal = label === null;
          const isMidfield = label === '50';
          return (
            <g key={`yard-${x}`}>
              <line
                x1={x}
                y1={54}
                x2={x}
                y2={846}
                stroke={
                  isGoal
                    ? 'rgba(255,255,255,0.28)'
                    : isMidfield
                      ? 'rgba(255,255,255,0.22)'
                      : 'rgba(255,255,255,0.13)'
                }
                strokeWidth={isGoal || isMidfield ? 2.5 : 1.75}
              />

              {label ? (
                <>
                  <text
                    x={x}
                    y={152}
                    textAnchor="middle"
                    fill="rgba(255,255,255,0.16)"
                    fontFamily="'Barlow Condensed', sans-serif"
                    fontWeight="800"
                    fontSize="44"
                    letterSpacing="4"
                  >
                    {label}
                  </text>
                  <text
                    x={x}
                    y={776}
                    textAnchor="middle"
                    fill="rgba(255,255,255,0.16)"
                    fontFamily="'Barlow Condensed', sans-serif"
                    fontWeight="800"
                    fontSize="44"
                    letterSpacing="4"
                  >
                    {label}
                  </text>

                  {arrow === 'left' ? (
                    <>
                      <polygon
                        points={`${x - 36},137 ${x - 27},132 ${x - 27},142`}
                        fill="rgba(255,255,255,0.14)"
                      />
                      <polygon
                        points={`${x - 36},761 ${x - 27},756 ${x - 27},766`}
                        fill="rgba(255,255,255,0.14)"
                      />
                    </>
                  ) : null}
                  {arrow === 'right' ? (
                    <>
                      <polygon
                        points={`${x + 36},137 ${x + 27},132 ${x + 27},142`}
                        fill="rgba(255,255,255,0.14)"
                      />
                      <polygon
                        points={`${x + 36},761 ${x + 27},756 ${x + 27},766`}
                        fill="rgba(255,255,255,0.14)"
                      />
                    </>
                  ) : null}
                </>
              ) : null}
            </g>
          );
        })}

        {/* Authentic 1-yard hash marks */}
        {HASH_MARKS.map((yard) => {
          const x = 140 + yard * 11.6;
          return (
            <g key={`hash-${yard}`} stroke="rgba(255,255,255,0.13)" strokeWidth="1.5">
              <line x1={x} y1={62} x2={x} y2={74} />
              <line x1={x} y1={340} x2={x} y2={352} />
              <line x1={x} y1={548} x2={x} y2={560} />
              <line x1={x} y1={826} x2={x} y2={838} />
            </g>
          );
        })}

        {/* 2-yard conversion ticks */}
        <line x1={163.2} y1={438} x2={163.2} y2={462} stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />
        <line x1={1276.8} y1={438} x2={1276.8} y2={462} stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />

        {/* Subtle Midfield Center Ring */}
        <circle
          cx="720"
          cy="450"
          r="92"
          fill="rgba(11, 22, 18, 0.45)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="2"
        />
        <circle
          cx="720"
          cy="450"
          r="78"
          fill="none"
          stroke="rgba(245,158,11,0.16)"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />

        {/* Stadium Vignette (placed BELOW the animated playbook so plays stay crisp) */}
        <rect x="0" y="0" width="1440" height="900" fill="url(#field-vignette)" />

        {/* Animated Tactical Playbook Layer */}
        <g opacity={sceneOpacity}>
          {/* Hidden measurement path for exact SVG point sampling */}
          <path ref={passPathRef} d={play.passArc} fill="none" stroke="none" />

          {/* Decoy Route */}
          {play.decoyRoute ? (
            <path
              ref={decoyPathRef}
              d={play.decoyRoute}
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={decoyLen}
              strokeDashoffset={decoyLen * (1 - routeProgress)}
            />
          ) : null}

          {/* Primary Receiver Route */}
          <path
            ref={routePathRef}
            d={play.primaryRoute}
            fill="none"
            stroke="rgba(255,255,255,0.62)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            markerEnd={routeProgress > 0.92 ? 'url(#route-arrow)' : undefined}
            strokeDasharray={routeLen}
            strokeDashoffset={routeLen * (1 - routeProgress)}
          />

          {/* Ball Trajectory Dashed Arc (progressively revealed behind flying ball) */}
          <path
            d={play.passArc}
            fill="none"
            stroke={play.accent}
            strokeOpacity="0.9"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="8 8"
            mask={`url(#pass-mask-${play.id})`}
          />

          {/* Offense Markers (O) */}
          <circle
            cx={play.qb.x}
            cy={play.qb.y}
            r="10"
            fill="#0A1310"
            stroke={play.accent}
            strokeWidth="2.8"
          />
          {play.offense.map((pt, idx) => (
            <circle
              key={`off-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="8"
              fill="#0A1310"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="2.2"
            />
          ))}

          {/* Defense Markers (X) */}
          {play.defense.map((pt, idx) => (
            <g
              key={`def-${idx}`}
              stroke="rgba(255,255,255,0.38)"
              strokeWidth="2.4"
              strokeLinecap="round"
            >
              <line x1={pt.x - 7} y1={pt.y - 7} x2={pt.x + 7} y2={pt.y + 7} />
              <line x1={pt.x + 7} y1={pt.y - 7} x2={pt.x - 7} y2={pt.y + 7} />
            </g>
          ))}

          {/* Flying Football (exact SVG viewBox coordinates) */}
          {ballPose.visible ? (
            <g transform={`translate(${ballPose.x}, ${ballPose.y}) rotate(${ballPose.angle})`}>
              <ellipse
                cx="0"
                cy="0"
                rx="13"
                ry="7.5"
                fill="#A15326"
                stroke="#FDE68A"
                strokeWidth="1.6"
              />
              <line x1="-5" y1="0" x2="5" y2="0" stroke="#FFFBEB" strokeWidth="1.4" />
              <line x1="-2.5" y1="-2.8" x2="-2.5" y2="2.8" stroke="#FFFBEB" strokeWidth="1.2" />
              <line x1="0" y1="-2.8" x2="0" y2="2.8" stroke="#FFFBEB" strokeWidth="1.2" />
              <line x1="2.5" y1="-2.8" x2="2.5" y2="2.8" stroke="#FFFBEB" strokeWidth="1.2" />
            </g>
          ) : null}

          {/* Target Catch Impact Ring */}
          {ringOpacity > 0 ? (
            <circle
              cx={play.target.x}
              cy={play.target.y}
              r={ringRadius}
              fill="none"
              stroke={play.accent}
              strokeOpacity={ringOpacity}
              strokeWidth="2.8"
            />
          ) : null}
          {badgeOpacity > 0 ? (
            <circle
              cx={play.target.x}
              cy={play.target.y}
              r="5.5"
              fill={play.accent}
              opacity={badgeOpacity}
            />
          ) : null}

          {/* Score Callout Tag */}
          {badgeOpacity > 0 ? (
            <g transform={`translate(0, ${badgeOffsetY})`} opacity={badgeOpacity}>
              <rect
                x={play.badgePos.x - 70}
                y={play.badgePos.y - 28}
                width="140"
                height="48"
                rx="10"
                fill="#0C1118"
                fillOpacity="0.94"
                stroke={play.accent}
                strokeOpacity="0.85"
                strokeWidth="1.8"
              />
              <text
                x={play.badgePos.x}
                y={play.badgePos.y - 7}
                textAnchor="middle"
                fill={play.accent}
                fontFamily="'Barlow Condensed', sans-serif"
                fontWeight="800"
                fontSize="22"
                letterSpacing="1.5"
              >
                {play.pointsLabel}
              </text>
              <text
                x={play.badgePos.x}
                y={play.badgePos.y + 11}
                textAnchor="middle"
                fill="rgba(226,232,240,0.88)"
                fontFamily="'JetBrains Mono', monospace"
                fontWeight="700"
                fontSize="9.5"
                letterSpacing="1"
              >
                {play.subLabel}
              </text>
            </g>
          ) : null}
        </g>
      </svg>
    </div>
  );
};
