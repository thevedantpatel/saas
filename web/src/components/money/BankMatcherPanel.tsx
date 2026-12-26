'use client';

import { useCallback, useEffect, useState } from 'react';
import { Upload, Check, X, AlertCircle, Sparkles } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useToast } from '@/components/ui/ToastContext';
import { BankAccount, Party } from '@/lib/types';

interface ReconLine {
  id: string;
  txn_date: string;
  description: string;
  utr_ref: string | null;
  amount: number;
  direction: 'credit' | 'debit';
  suggested_party_id: string | null;
  match_score: number;
  status: 'pending' | 'matched' | 'ignored';
  parties?: { name: string } | null;
}

export function BankMatcherPanel({
  accounts,
  parties,
  onMatched,
}: {
  accounts: BankAccount[];
  parties: Party[];
  onMatched: () => void;
}) {
  const { showToast } = useToast();
  const [lines, setLines] = useState<ReconLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);
  const [bankId, setBankId] = useState('');
  const [partyOverride, setPartyOverride] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; migrationPending?: boolean; lines: ReconLine[] }>(
        '/reconcile/lines'
      );
      setMigrationPending(Boolean(res.migrationPending));
      setLines(res.lines || []);
    } catch {
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (bankId) fd.append('bank_account_id', bankId);
      const res = await apiFetch<{ ok: boolean; count: number }>('/reconcile/upload', {
        method: 'POST',
        body: fd,
      });
      showToast(`Parsed & matched ${res.count} bank lines (RAM-only)`, 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = async (line: ReconLine) => {
    try {
      await apiFetch('/reconcile/confirm', {
        method: 'POST',
        body: JSON.stringify({
          line_id: line.id,
          party_id: partyOverride[line.id] || line.suggested_party_id || undefined,
          bank_account_id: bankId || undefined,
        }),
      });
      showToast('Matched & posted voucher!', 'success');
      void load();
      onMatched();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not confirm match', 'error');
    }
  };

  const handleIgnore = async (lineId: string) => {
    await apiFetch('/reconcile/ignore', {
      method: 'POST',
      body: JSON.stringify({ line_id: lineId }),
    });
    void load();
  };

  if (migrationPending) {
    return (
      <div className="rounded-2xl border border-[#C85A32]/30 bg-[#FBF1EC] p-5 text-sm text-slate-700 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#C85A32] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#111827]">Activate AI Bank Matcher</p>
          <p className="mt-1">
            Run <code className="bg-white px-1.5 py-0.5 rounded text-xs">ALL_PHASE2A_TO_4_MASTER.sql</code> in Supabase SQL Editor.
          </p>
        </div>
      </div>
    );
  }

  const pending = lines.filter((l) => l.status === 'pending');

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#111827]">
            <Sparkles className="w-4 h-4 text-[#C85A32]" /> AI Bank Statement Matcher
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload HDFC / ICICI / SBI / Axis CSV or XLSX statement. Parsed strictly in RAM — never stored.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={bankId}
            onChange={(e) => setBankId(e.target.value)}
            className="rounded-xl border border-[#E7E4DC] px-2.5 py-2 text-xs"
          >
            <option value="">Default Bank</option>
            {accounts.filter((a) => a.account_type !== 'cash').map((a) => (
              <option key={a.id} value={a.id}>{a.account_name}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Matching…' : 'Upload Statement'}
            <input
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={(e) => void handleUpload(e.target.files?.[0] || null)}
            />
          </label>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading statement matches…</div>
      ) : pending.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-8 text-center text-sm text-slate-500">
          No pending bank lines. Upload a CSV or XLSX statement to auto-match NEFT/UPI receipts in 1 tap.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white divide-y divide-[#F0EDE6] overflow-hidden">
          {pending.map((l) => (
            <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#111827]">{l.txn_date}</span>
                  <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                    l.match_score >= 0.8 ? 'bg-emerald-50 text-emerald-700' : l.match_score >= 0.45 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {Math.round(l.match_score * 100)}% match
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1 truncate">{l.description}</div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={partyOverride[l.id] ?? l.suggested_party_id ?? ''}
                  onChange={(e) => setPartyOverride((p) => ({ ...p, [l.id]: e.target.value }))}
                  className="rounded-lg border border-[#E7E4DC] px-2 py-1.5 text-xs max-w-[160px]"
                >
                  <option value="">Pick Party…</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <span className={`text-sm font-bold ${l.direction === 'credit' ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {l.direction === 'credit' ? '+' : '-'}{formatINR(l.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleConfirm(l)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#C85A32] text-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" /> Confirm
                </button>
                <button
                  type="button"
                  onClick={() => void handleIgnore(l.id)}
                  className="p-1.5 rounded-lg border border-[#E7E4DC] text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
