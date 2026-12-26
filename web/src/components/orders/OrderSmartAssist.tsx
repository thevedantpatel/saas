'use client';

import { useEffect, useState } from 'react';
import { Sparkles, AlertTriangle } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export function OrderSmartAssist({
  categories,
  orderTotal,
  onSearchHint,
}: {
  categories: string[];
  orderTotal: number;
  onSearchHint: (hint: string) => void;
}) {
  const [chips, setChips] = useState<Array<{ label: string; searchHint: string; reason: string }>>([]);
  const [flags, setFlags] = useState<Array<{ code: string; severity: 'danger' | 'warning'; message: string }>>([]);

  useEffect(() => {
    if (categories.length === 0) {
      setChips([]);
      setFlags([]);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<{
        ok: boolean;
        chips: Array<{ label: string; searchHint: string; reason: string }>;
        flags: Array<{ code: string; severity: 'danger' | 'warning'; message: string }>;
      }>('/ai/guardrails', {
        method: 'POST',
        body: JSON.stringify({ categories, orderTotal, lines: [] }),
      })
        .then((res) => {
          setChips(res.chips || []);
          setFlags(res.flags || []);
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [categories.join(','), orderTotal]);

  if (chips.length === 0 && flags.length === 0) return null;

  return (
    <div className="space-y-2 mb-3">
      {chips.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Sparkles className="w-3 h-3 text-[#C85A32]" /> Often paired:
          </span>
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => onSearchHint(c.searchHint)}
              className="rounded-full border border-[#F0D2C5] bg-[#FBF1EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C85A32] hover:bg-[#f6e4dc]"
            >
              + {c.label}
            </button>
          ))}
        </div>
      )}
      {flags.map((f) => (
        <div
          key={f.code + f.message}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            f.severity === 'danger'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{f.message}</span>
        </div>
      ))}
    </div>
  );
}
