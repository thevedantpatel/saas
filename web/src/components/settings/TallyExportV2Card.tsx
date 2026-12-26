'use client';

import { useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { apiDownloadFile } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';

export function TallyExportV2Card() {
  const { showToast } = useToast();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [busy, setBusy] = useState(false);

  const handleDownload = async (format: 'xml' | 'csv') => {
    setBusy(true);
    try {
      const qs = new URLSearchParams({ format });
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const filename = format === 'xml' ? 'counterslate-tally-v2.xml' : 'counterslate-tally.csv';
      await apiDownloadFile(`/exports/tally?${qs.toString()}`, filename);
      showToast(`Downloaded ${filename} (GST / Pakka book only)`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-bold text-[#111827]">CA Export — Tally Prime XML v2</h3>
          <p className="text-xs text-slate-500">
            Includes Sales, Credit Note, Receipt &amp; Payment vouchers with double-entry zero-sum verification.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
          <ShieldCheck className="w-3 h-3" /> Strictly GST Book Only
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-xl border border-[#E7E4DC] px-3 py-1.5 text-xs"
        />
        <span className="text-xs text-slate-400">to</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-xl border border-[#E7E4DC] px-3 py-1.5 text-xs"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDownload('xml')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] text-white px-3.5 py-2 text-xs font-semibold"
        >
          <Download className="w-3.5 h-3.5" /> Tally XML v2
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDownload('csv')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-[#111827] px-3.5 py-2 text-xs font-semibold"
        >
          CSV
        </button>
      </div>
    </div>
  );
}
