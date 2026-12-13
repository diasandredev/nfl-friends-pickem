import React from 'react';

interface NflBrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const NflBrandMark: React.FC<NflBrandMarkProps> = ({ size = 'md', className = '' }) => {
  const dims =
    size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl border border-[#2B3445] bg-[#161B24] ${dims} ${className}`}
    >
      <svg viewBox="0 0 48 48" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
        <path
          d="M24 4L40 9.5V22.5C40 32.8 33.1 40.5 24 44C14.9 40.5 8 32.8 8 22.5V9.5L24 4Z"
          fill="#111621"
          stroke="#EAB308"
          strokeWidth="2.2"
        />
        <g transform="rotate(-32 24 24)">
          <ellipse
            cx="24"
            cy="24"
            rx="10.2"
            ry="6"
            fill="#8B3D16"
            stroke="#FDE68A"
            strokeWidth="1.4"
          />
          <line x1="18.5" y1="24" x2="29.5" y2="24" stroke="#FFFBEB" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="20.5" y1="22" x2="20.5" y2="26" stroke="#FFFBEB" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="24" y1="21.8" x2="24" y2="26.2" stroke="#FFFBEB" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="27.5" y1="22" x2="27.5" y2="26" stroke="#FFFBEB" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
};
