'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, PlusCircle, AlertTriangle, X, ArrowRight } from 'lucide-react';
import { ClientItem } from '@/lib/types';
import { MaterialSwatch } from '@/components/ui/MaterialSwatch';
import { formatINR } from '@/lib/format';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: ClientItem[];
}

export function CommandPalette({ open, onClose, items }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 6);
    return items
      .filter((it) => {
        const aliasHit = (it.ai_aliases || []).some((a) => a.toLowerCase().includes(q));
        return (
          it.item_name.toLowerCase().includes(q) ||
          (it.brand || '').toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q) ||
          aliasHit
        );
      })
      .slice(0, 8);
  }, [items, query]);

  if (!open) return null;

  const go = (path: string) => {
    onClose();
    router.push(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-start sm:pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200/80 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKU, brand, or slang..."
            className="min-w-0 flex-1 bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 sm:max-h-[65vh]">
          <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Actions
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => go('/new-order')}
              className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/60"
            >
              <span className="flex items-center gap-2">
                <PlusCircle className="h-4 w-4 text-indigo-600" />
                Create New Direct Order
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => go('/stock?filter=missing_mrp')}
              className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 text-left text-xs font-semibold text-amber-900 transition hover:bg-amber-100/70"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Open Missing MRP Grid
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
            </button>
          </div>

          <p className="mt-4 px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Live SKU &amp; Slang Matches ({matches.length})
          </p>
          {matches.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500">No matching SKUs found.</p>
          ) : (
            <div className="space-y-1">
              {matches.map((it) => {
                const avail = (it.item_batches || []).reduce(
                  (sum, b) => sum + Number(b.qty_available),
                  0
                );
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => go(`/stock?q=${encodeURIComponent(it.item_name)}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl px-2.5 py-2 text-left transition hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MaterialSwatch category={it.category} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {it.item_name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {it.brand || it.category}
                          {(it.ai_aliases || []).length > 0
                            ? ` • slang: ${(it.ai_aliases || []).slice(0, 2).join(', ')}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="tabular-nums shrink-0 text-right">
                      <p className="text-xs font-bold text-slate-900">
                        {it.mrp != null ? formatINR(it.mrp) : 'Set MRP'}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        {avail} {it.base_uom}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
