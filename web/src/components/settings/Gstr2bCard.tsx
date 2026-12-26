'use client';

import { useState } from 'react';
import { Upload, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';

interface ReconSummary {
  matched: number;
  mismatch: number;
  missing_in_books: number;
  missing_in_2b: number;
}

export function Gstr2bCard() {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<ReconSummary | null>(null);

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ ok: boolean; summary: ReconSummary }>('/ops/gst/gstr2b/reconcile', {
        method: 'POST',
        body: fd,
      });
      setSummary(res.summary);
      showToast('GSTR-2B reconciled in RAM — file discarded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reconciliation failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-sm font-bold text-[#111827] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#C85A32]" /> GSTR-2B ITC Reconciliation
          </h3>
          <p className="text-xs text-slate-500">
            Upload Govt GSTR-2B JSON to match supplier purchase bills (±₹2 rounding tolerance). Processed strictly in RAM.
          </p>
        </div>
        <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          {busy ? 'Checking…' : 'Upload GSTR-2B JSON'}
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleUpload(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-center">
            <div className="text-[10px] font-bold text-emerald-700 uppercase">Matched</div>
            <div className="text-lg font-bold text-emerald-800">{summary.matched}</div>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-center">
            <div className="text-[10px] font-bold text-amber-700 uppercase">Mismatch</div>
            <div className="text-lg font-bold text-amber-800">{summary.mismatch}</div>
          </div>
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-center">
            <div className="text-[10px] font-bold text-rose-700 uppercase">Missing in Books</div>
            <div className="text-lg font-bold text-rose-800">{summary.missing_in_books}</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-center">
            <div className="text-[10px] font-bold text-slate-600 uppercase">Missing in 2B</div>
            <div className="text-lg font-bold text-slate-800">{summary.missing_in_2b}</div>
          </div>
        </div>
      )}
    </div>
  );
}
