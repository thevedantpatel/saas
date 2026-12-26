'use client';

import React from 'react';

interface CounterSlateLogoProps {
  variant?: 'full' | 'icon';
  theme?: 'light' | 'dark';
  size?: number;
  className?: string;
}

export const CounterSlateLogo: React.FC<CounterSlateLogoProps> = ({
  variant = 'full',
  theme = 'light',
  size,
  className = '',
}) => {
  const isDark = theme === 'dark';
  const topFill = isDark ? '#F7F5F0' : '#111827';
  const midFill = isDark ? '#C85A32' : '#111827';
  const baseFill = '#C85A32';
  const textColor = isDark ? '#F7F5F0' : '#111827';
  const subTextColor = isDark ? '#94A3B8' : '#5C6470';
  const iconSize = size ?? (variant === 'icon' ? 40 : 38);

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* CounterSlate Dual-Book Stacked Slate Mark */}
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="CounterSlate logo mark"
        className="shrink-0"
        style={{ width: iconSize, height: iconSize, display: 'block' }}
      >
        <path d="M20 12H52L38 28H6L20 12Z" fill={topFill} />
        <path d="M13.7 32.2H39.1L49.8 20H58L39.6 41H6L13.7 32.2Z" fill={midFill} />
        <rect x="6" y="46" width="42" height="5.5" rx="0.8" fill={baseFill} />
      </svg>

      {variant === 'full' && (
        <div className="flex flex-col leading-none">
          <span
            className="text-xl font-extrabold tracking-tight"
            style={{ color: textColor, fontFamily: 'Plus Jakarta Sans, Inter, system-ui, sans-serif' }}
          >
            CounterSlate
          </span>
          <span
            className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: subTextColor, fontFamily: 'Plus Jakarta Sans, Inter, system-ui, sans-serif' }}
          >
            Orders · Stock · Accounts
          </span>
        </div>
      )}
    </div>
  );
};
