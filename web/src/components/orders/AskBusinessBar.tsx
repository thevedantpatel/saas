'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, ArrowRight, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useStaff } from '@/components/AuthGate';

interface PulseData {
  todaySales: number;
  moneyInToday: number;
  pendingDrafts: number;
  pendingHandovers: number;
  lowStockCount: number;
}

interface AskResult {
  title: string;
  rows: Array<{ label: string; value: string }>;
  ctaRoute: string;
}

export function AskBusinessBar() {
  const { staff } = useStaff();
  const [pulse, setPulse] = useState<PulseData | null>(null);
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<AskResult | null>(null);

  useEffect(() => {
    apiFetch<{ ok: boolean } & PulseData>('/ops/dashboard/today')
      .then((r) => setPulse(r))
      .catch(() => {});
  }, []);

  const runAsk = async (q: string) => {
    if (!q.trim()) return;
    setAsking(true);
    try {
      const res = await apiFetch<{ ok: boolean } & AskResult>('/ops/ask', {
        method: 'POST',
        body: JSON.stringify({ query: q }),
      });
      setAnswer({ title: res.title, rows: res.rows || [], ctaRoute: res.ctaRoute || '/orders' });
    } catch {
      setAnswer(null);
    } finally {
      setAsking(false);
    }
  };

  if (staff.role === 'godown') return null;

  return (
    <div className="space-y-3 mb-5">
      {pulse && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-2xl border border-[#E7E4DC] bg-white p-3">
            <div className="text-[11px] text-slate-500">Today&apos;s Sales</div>
            <div className="text-base font-bold text-[#111827] mt-0.5">{formatINR(pulse.todaySales)}</div>
          </div>
          <Link href="/money" className="rounded-2xl border border-[#E7E4DC] bg-white p-3 hover:border-[#C85A32]">
            <div className="text-[11px] text-slate-500">Money In Today</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">{formatINR(pulse.moneyInToday)}</div>
          </Link>
          <Link href="/money" className="rounded-2xl border border-[#E7E4DC] bg-white p-3 hover:border-[#C85A32]">
            <div className="text-[11px] text-slate-500">Pending Handovers</div>
            <div className="text-base font-bold text-[#C85A32] mt-0.5">{pulse.pendingHandovers}</div>
          </Link>
          <Link href="/stock" className="rounded-2xl border border-[#E7E4DC] bg-white p-3 hover:border-[#C85A32]">
            <div className="text-[11px] text-slate-500">Low Stock SKUs</div>
            <div className="text-base font-bold text-amber-700 mt-0.5">{pulse.lowStockCount}</div>
          </Link>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAsk(query);
        }}
        className="flex items-center gap-2 rounded-2xl border border-[#E7E4DC] bg-white px-3.5 py-2 shadow-sm"
      >
        <Sparkles className="w-4 h-4 text-[#C85A32] shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Ask your business… e.g. "overdue parties", "low stock", "dead stock", "brand sales"'
          className="flex-1 bg-transparent text-sm text-[#111827] placeholder:text-slate-400 outline-none"
        />
        <button
          type="submit"
          disabled={asking}
          className="rounded-xl bg-[#111827] text-white px-3 py-1.5 text-xs font-semibold shrink-0"
        >
          {asking ? 'Checking…' : 'Ask'}
        </button>
      </form>

      {answer && (
        <div className="rounded-2xl border border-[#F0D2C5] bg-[#FBF1EC] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-[#C85A32] uppercase tracking-wider">{answer.title}</div>
            <button type="button" onClick={() => setAnswer(null)} className="text-slate-500 hover:text-slate-800">
              <X className="w-4 h-4" />
            </button>
          </div>
          {answer.rows.length === 0 ? (
            <p className="text-xs text-slate-600">Nothing matching right now.</p>
          ) : (
            <div className="divide-y divide-[#ebd3c8]">
              {answer.rows.map((r, i) => (
                <div key={i} className="py-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#111827]">{r.label}</span>
                  <span className="font-bold text-[#111827]">{r.value}</span>
                </div>
              ))}
            </div>
          )}
          <Link href={answer.ctaRoute} className="inline-flex items-center gap-1 text-xs font-bold text-[#C85A32] pt-1">
            Open Details <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      )}
    </div>
  );
}
