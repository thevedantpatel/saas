'use client';

import React, { useId } from 'react';

interface TradeFlowLogoProps {
  variant?: 'full' | 'icon';
  theme?: 'light' | 'dark';
  size?: number;
  className?: string;
}

export const TradeFlowLogo: React.FC<TradeFlowLogoProps> = ({
  variant = 'full',
  theme = 'light',
  size,
  className = '',
}) => {
  const reactId = useId();
  const gradId = `tf-flow-grad-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const textColor = theme === 'dark' ? '#FFFFFF' : '#0F172A';
  const subTextColor = theme === 'dark' ? '#94A3B8' : '#64748B';
  const iconSize = size ?? (variant === 'icon' ? 40 : 38);

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Option 2: The Material Stack (TF Isometric Arrow Mark) */}
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="TradeFlow logo mark"
        className="shrink-0"
        style={{ width: iconSize, height: iconSize, display: 'block' }}
      >
        <defs>
          <linearGradient
            id={gradId}
            x1="28"
            y1="54"
            x2="58"
            y2="12"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Left T Stack (Deep Midnight Indigo) */}
        <path
          d="M8 18L30 6V16L22 20.5V54L14 49V25L8 28.5V18Z"
          fill={theme === 'dark' ? '#4338CA' : '#1E1B4B'}
        />
        <path
          d="M22 20.5L30 16V49L22 54V20.5Z"
          fill={theme === 'dark' ? '#6366F1' : '#312E81'}
        />

        {/* Right F Flow Arrow (Sky Blue -> Cyan) */}
        <path
          d="M32 24L49 14L44 8L60 8L58 24L53 19L38 28V35L51 27.5V36L38 43.5V55L32 58.5V24Z"
          fill={`url(#${gradId})`}
        />
      </svg>

      {variant === 'full' && (
        <div className="flex flex-col leading-none">
          <span
            className="text-xl font-extrabold tracking-tight"
            style={{ color: textColor, fontFamily: 'Plus Jakarta Sans, Inter, system-ui, sans-serif' }}
          >
            TradeFlow
          </span>
          <span
            className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em]"
            style={{ color: subTextColor, fontFamily: 'Plus Jakarta Sans, Inter, system-ui, sans-serif' }}
          >
            Inventory &amp; Dispatch
          </span>
        </div>
      )}
    </div>
  );
};
