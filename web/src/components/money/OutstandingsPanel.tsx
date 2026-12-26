'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, AlertCircle, Phone } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { OutstandingsResponse } from '@/lib/types';

export function OutstandingsPanel({ book }: { book: 'combined' | 'gst' | 'memo' }) {
  const [bucket, setBucket] = useState<'all' | 'overdue' | '0-15' | '16-30' | '31-60' | '60+'>('all');
  const [viewMode, setViewMode] = useState<'parties' | 'bills'>('parties');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OutstandingsResponse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<OutstandingsResponse>(
        `/khata/outstandings?book=${book}&bucket=${bucket}`
      );
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [book, bucket]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading outstandings…</div>;
  }

  if (data?.migrationPending) {
    return (
      <div className="rounded-2xl border border-[#C85A32]/30 bg-[#FBF1EC] p-5 text-sm text-slate-700 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#C85A32] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#111827]">Activate Phase 2B Tables</p>
          <p className="mt-1">
            Run <code className="bg-white px-1.5 py-0.5 rounded text-xs">ALL_PHASE2A_TO_4_MASTER.sql</code> in Supabase SQL Editor to enable live bill-wise aging and DC conversion offsets.
          </p>
        </div>
      </div>
    );
  }

  const buckets = data?.buckets || { current: 0, '0-15': 0, '16-30': 0, '31-60': 0, '60+': 0, total: 0 };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
        {[
          { key: 'all', label: 'Total Due', val: buckets.total },
          { key: 'overdue', label: 'Not Due', val: buckets.current, static: true },
          { key: '0-15', label: '0–15 Days', val: buckets['0-15'] },
          { key: '16-30', label: '16–30 Days', val: buckets['16-30'] },
          { key: '31-60', label: '31–60 Days', val: buckets['31-60'] },
          { key: '60+', label: '60+ Days', val: buckets['60+'] },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            onClick={() => !b.static && setBucket(b.key as typeof bucket)}
            className={`rounded-xl border p-3 text-left transition ${
              bucket === b.key && !b.static
                ? 'border-[#C85A32] bg-[#FBF1EC]'
                : 'border-[#E7E4DC] bg-white hover:bg-[#FAF9F6]'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-500">{b.label}</div>
            <div className={`text-sm font-bold mt-0.5 ${b.key === '60+' ? 'text-rose-600' : 'text-[#111827]'}`}>
              {formatINR(b.val)}
            </div>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-xl border border-[#E7E4DC] bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('parties')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'parties' ? 'bg-[#111827] text-white' : 'text-slate-600'
            }`}
          >
            Party-wise ({data?.parties.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('bills')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'bills' ? 'bg-[#111827] text-white' : 'text-slate-600'
            }`}
          >
            Bill-wise ({data?.bills.length || 0})
          </button>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E7E4DC] bg-white text-xs font-semibold text-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {viewMode === 'parties' ? (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white divide-y divide-[#F0EDE6] overflow-hidden">
          {(data?.parties || []).length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">All clear — no pending receivables in this bucket.</div>
          ) : (
            data!.parties.map((p) => (
              <div key={p.party_id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#111827] truncate">{p.party_name}</div>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>{p.bill_count} open bill{p.bill_count === 1 ? '' : 's'}</span>
                    {p.max_days_overdue > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-medium">
                        {p.max_days_overdue}d overdue
                      </span>
                    )}
                    {p.party_phone && (
                      <a href={`tel:${p.party_phone}`} className="inline-flex items-center gap-1 text-[#C85A32]">
                        <Phone className="w-3 h-3" /> {p.party_phone}
                      </a>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-[#111827]">{formatINR(p.total_due)}</div>
                  {book === 'combined' && (
                    <div className="text-[11px] text-slate-500">
                      GST {formatINR(p.gst_due)} · Memo {formatINR(p.memo_due)}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white divide-y divide-[#F0EDE6] overflow-hidden">
          {(data?.bills || []).length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No unpaid bills in this bucket.</div>
          ) : (
            data!.bills.map((b) => (
              <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#111827]">{b.doc_number || 'DOC'}</span>
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        b.book_type === 'gst' ? 'bg-slate-100 text-slate-700' : 'bg-[#FBF1EC] text-[#C85A32]'
                      }`}
                    >
                      {b.book_type === 'gst' ? 'GST' : 'Memo'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {b.party_name} · Due {b.due_date}
                    {b.days_overdue > 0 ? ` · ${b.days_overdue}d overdue` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-[#111827]">{formatINR(b.balance_due)}</div>
                  <div className="text-[11px] text-slate-500">of {formatINR(b.total_amount)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
