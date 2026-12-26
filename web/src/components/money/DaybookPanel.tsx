'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calendar, AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { DaybookResponse } from '@/lib/types';

function istToday(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function DaybookPanel({ book }: { book: 'combined' | 'gst' | 'memo' }) {
  const [date, setDate] = useState(istToday());
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DaybookResponse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DaybookResponse>(`/khata/daybook?date=${date}&book=${book}`);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [date, book]);

  useEffect(() => {
    void load();
  }, [load]);

  const s = data?.summary || {
    totalSales: 0,
    totalReturns: 0,
    totalReceipts: 0,
    totalPayments: 0,
    totalExpenses: 0,
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <label className="inline-flex items-center gap-2 rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs font-semibold text-slate-700">
          <Calendar className="w-4 h-4 text-[#C85A32]" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="outline-none bg-transparent text-sm font-medium text-[#111827]"
          />
        </label>
        <div className="text-xs text-slate-500">
          {data?.entries.length || 0} entries on {date}
        </div>
      </div>

      {data?.migrationPending && (
        <div className="rounded-2xl border border-[#C85A32]/30 bg-[#FBF1EC] p-4 text-sm text-slate-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#C85A32]" />
          <span>Run the master SQL script in Supabase to activate full Daybook entries.</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {[
          { label: 'Sales', val: s.totalSales, cls: 'text-[#111827]' },
          { label: 'Money In', val: s.totalReceipts, cls: 'text-emerald-700' },
          { label: 'Returns', val: s.totalReturns, cls: 'text-amber-700' },
          { label: 'Payouts', val: s.totalPayments, cls: 'text-rose-600' },
          { label: 'Expenses', val: s.totalExpenses, cls: 'text-rose-600' },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-[#E7E4DC] bg-white p-3">
            <div className="text-[11px] text-slate-500">{card.label}</div>
            <div className={`text-sm font-bold mt-0.5 ${card.cls}`}>{formatINR(card.val)}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading daybook…</div>
      ) : (data?.entries || []).length === 0 ? (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-8 text-center text-sm text-slate-500">
          No entries recorded on {date}.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white divide-y divide-[#F0EDE6] overflow-hidden">
          {data!.entries.map((e) => (
            <div key={`${e.kind}-${e.id}`} className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#E7E4DC] text-slate-700">
                    {e.kind}
                  </span>
                  <span className="font-semibold text-sm text-[#111827] truncate">{e.party_name}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {e.ref_number || '—'} · {e.mode}
                  {e.narration ? ` · ${e.narration}` : ''}
                </div>
              </div>
              <div className="text-right shrink-0 text-sm font-bold">
                {e.credit > 0 ? (
                  <span className="text-emerald-700">+{formatINR(e.credit)}</span>
                ) : (
                  <span className="text-[#111827]">{formatINR(e.debit)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
