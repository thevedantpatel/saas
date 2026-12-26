'use client';

import { useEffect, useState } from 'react';
import { Download, Lock, ShieldCheck } from 'lucide-react';
import { apiDownloadFile, apiFetch } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';

export function TallyExportV2Card() {
  const { showToast } = useToast();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [lockUntil, setLockUntil] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<{ settings?: { gst_lock_until?: string | null } }>('/settings/template')
      .then((res) => setLockUntil(res.settings?.gst_lock_until || ''))
      .catch(() => {});
  }, []);

  const handleSaveLock = async () => {
    setBusy(true);
    try {
      await apiFetch('/settings/template', {
        method: 'PUT',
        body: JSON.stringify({ gst_lock_until: lockUntil || null }),
      });
      showToast(
        lockUntil ? `GST period locked through ${lockUntil}` : 'GST period lock cleared',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update GST lock', 'error');
    } finally {
      setBusy(false);
    }
  };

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

  const handleGstr1 = async () => {
    setBusy(true);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      await apiDownloadFile(`/exports/gstr1?${qs.toString()}`, 'counterslate-gstr1.xlsx');
      showToast('Downloaded counterslate-gstr1.xlsx (B2B, B2CS, CDNR, HSN)', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'GSTR-1 export failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-bold text-[#111827]">CA Export — Tally Prime XML v2 &amp; GSTR-1</h3>
          <p className="text-xs text-slate-500">
            Includes Tally Ledger Masters, Sales, Credit Notes, Receipts, Payments &amp; Contra vouchers — zero-sum verified.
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
          onClick={() => void handleGstr1()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C85A32] text-white px-3.5 py-2 text-xs font-semibold hover:bg-[#B24D28]"
        >
          <Download className="w-3.5 h-3.5" /> GSTR-1 Excel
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EDE6] pt-3.5">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
            <Lock className="h-3.5 w-3.5 text-[#C85A32]" /> GST Period Lock (After Filing)
          </p>
          <p className="text-[11px] text-slate-500">
            Blocks creating, cancelling, or posting GST entries on or before this date. Memo/DC stays unlocked.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={lockUntil}
            onChange={(e) => setLockUntil(e.target.value)}
            className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveLock()}
            className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#FAF9F6]"
          >
            {lockUntil ? 'Save Lock' : 'Clear Lock'}
          </button>
        </div>
      </div>
    </div>
  );
}
