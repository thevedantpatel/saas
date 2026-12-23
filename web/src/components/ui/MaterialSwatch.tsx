'use client';

import React from 'react';

interface MaterialSwatchProps {
  category: string;
  size?: 'sm' | 'md';
}

const SWATCH_MAP: Record<
  string,
  { bg: string; dot: string; label: string }
> = {
  tiles: {
    bg: 'bg-gradient-to-br from-slate-50 via-white to-stone-200 border-stone-300',
    dot: 'bg-stone-500',
    label: 'TL',
  },
  plywood: {
    bg: 'bg-gradient-to-br from-amber-200 via-orange-100 to-amber-300 border-amber-300',
    dot: 'bg-amber-700',
    label: 'PW',
  },
  glue: {
    bg: 'bg-gradient-to-br from-blue-600 via-blue-500 to-indigo-600 border-blue-700 text-white',
    dot: 'bg-white',
    label: 'GL',
  },
  laminates: {
    bg: 'bg-gradient-to-br from-zinc-100 via-slate-50 to-indigo-50 border-slate-300',
    dot: 'bg-indigo-500',
    label: 'LM',
  },
  doors: {
    bg: 'bg-gradient-to-br from-orange-200 via-amber-100 to-stone-300 border-amber-400',
    dot: 'bg-orange-800',
    label: 'DR',
  },
  panels: {
    bg: 'bg-gradient-to-br from-slate-700 via-slate-600 to-slate-800 border-slate-700 text-white',
    dot: 'bg-amber-400',
    label: 'PN',
  },
  tapes: {
    bg: 'bg-gradient-to-br from-yellow-100 via-amber-50 to-yellow-200 border-amber-200',
    dot: 'bg-amber-500',
    label: 'TP',
  },
};

export function MaterialSwatch({ category, size = 'md' }: MaterialSwatchProps) {
  const key = (category || '').toLowerCase().trim();
  const matched = SWATCH_MAP[key];
  const fallbackLabel = key
    ? key
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || key.slice(0, 2).toUpperCase()
    : 'IT';
  const style = matched || {
    bg: 'bg-gradient-to-br from-indigo-50 via-white to-slate-200 border-indigo-200',
    dot: 'bg-indigo-500',
    label: fallbackLabel,
  };
  const dims = size === 'sm' ? 'h-8 w-8 rounded-lg text-[10px]' : 'h-10 w-10 rounded-xl text-[11px]';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center border font-bold tracking-tight shadow-sm ${dims} ${style.bg}`}
      title={category}
    >
      <span className={key === 'glue' || key === 'panels' ? 'text-white/95' : 'text-slate-700/80'}>
        {style.label}
      </span>
      {size === 'md' && (
        <span
          className={`absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full ring-1 ring-white/80 ${style.dot}`}
        />
      )}
    </div>
  );
}
