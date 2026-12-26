'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, AlertCircle, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useToast } from '@/components/ui/ToastContext';
import { BankAccount, Party } from '@/lib/types';

interface PdcRow {
  id: string;
  cheque_number: string;
  drawer_bank: string | null;
  cheque_date: string;
  amount: number;
  book_type: 'gst' | 'memo';
  status: 'held' | 'deposited' | 'cleared' | 'bounced';
  bounce_charges: number;
  parties?: { name: string } | null;
}

export function PdcChequesPanel({ parties, accounts }: { parties: Party[]; accounts: BankAccount[] }) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<PdcRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [partyId, setPartyId] = useState('');
  const [bankId, setBankId] = useState('');
  const [chqNo, setChqNo] = useState('');
  const [drawerBank, setDrawerBank] = useState('');
  const [chqDate, setChqDate] = useState('');
  const [amount, setAmount] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; migrationPending?: boolean; pdcs: PdcRow[] }>('/ops/pdc');
      setMigrationPending(Boolean(res.migrationPending));
      setRows(res.pdcs || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async () => {
    if (!partyId || !chqNo.trim() || Number(amount) <= 0) {
      showToast('Fill party, cheque number, and amount', 'warning');
      return;
    }
    try {
      await apiFetch('/ops/pdc', {
        method: 'POST',
        body: JSON.stringify({
          party_id: partyId,
          bank_account_id: bankId || null,
          cheque_number: chqNo.trim(),
          drawer_bank: drawerBank.trim() || null,
          cheque_date: chqDate || undefined,
          amount: Number(amount),
        }),
      });
      showToast('PDC cheque added', 'success');
      setModalOpen(false);
      setChqNo('');
      setAmount('');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save PDC', 'error');
    }
  };

  const updateStatus = async (id: string, status: 'deposited' | 'cleared' | 'bounced') => {
    const bounce_charges = status === 'bounced' ? 500 : 0;
    try {
      await apiFetch(`/ops/pdc/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, bounce_charges }),
      });
      showToast(status === 'bounced' ? 'Cheque bounced — ledger & bank reversed!' : `Marked ${status}`, 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  if (migrationPending) {
    return (
      <div className="rounded-2xl border border-[#C85A32]/30 bg-[#FBF1EC] p-5 text-sm text-slate-700 flex items-center gap-3">
        <AlertCircle className="w-5 h-5 text-[#C85A32]" />
        <span>Run <code className="bg-white px-1.5 py-0.5 rounded text-xs">ALL_PHASE2A_TO_4_MASTER.sql</code> in Supabase to activate PDC Cheques.</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Track Post-Dated Cheques: Held → Deposited → Cleared / Bounced (auto-reverses bank &amp; adds fee).</p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1 rounded-xl bg-[#111827] text-white px-3.5 py-2 text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Add PDC
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading PDC cheques…</div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-8 text-center text-sm text-slate-500">No PDC cheques recorded yet.</div>
      ) : (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white divide-y divide-[#F0EDE6] overflow-hidden">
          {rows.map((r) => (
            <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#111827]">#{r.cheque_number}</span>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    r.status === 'cleared' ? 'bg-emerald-50 text-emerald-700' : r.status === 'bounced' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                  }`}>
                    {r.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {r.parties?.name || 'Party'} · {r.drawer_bank || 'Bank'} · Date {r.cheque_date}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-[#111827] mr-2">{formatINR(r.amount)}</span>
                {r.status === 'held' && (
                  <button type="button" onClick={() => void updateStatus(r.id, 'deposited')} className="rounded-lg border border-[#E7E4DC] px-2.5 py-1 text-xs font-semibold">Deposit</button>
                )}
                {(r.status === 'held' || r.status === 'deposited') && (
                  <button type="button" onClick={() => void updateStatus(r.id, 'cleared')} className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold">Clear</button>
                )}
                {r.status !== 'bounced' && (
                  <button type="button" onClick={() => void updateStatus(r.id, 'bounced')} className="rounded-lg bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 text-xs font-semibold">Bounce</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#111827]">Add PDC Cheque</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <select value={partyId} onChange={(e) => setPartyId(e.target.value)} className="w-full rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm">
              <option value="">Select Party…</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={bankId} onChange={(e) => setBankId(e.target.value)} className="w-full rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm">
              <option value="">Deposit Bank (optional)</option>
              {accounts.filter((a) => a.account_type !== 'cash').map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Cheque No." value={chqNo} onChange={(e) => setChqNo(e.target.value)} className="rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm" />
              <input type="date" value={chqDate} onChange={(e) => setChqDate(e.target.value)} className="rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Drawer Bank" value={drawerBank} onChange={(e) => setDrawerBank(e.target.value)} className="rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm" />
              <input type="number" placeholder="Amount ₹" value={amount} onChange={(e) => setAmount(e.target.value)} className="rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E7E4DC] text-xs font-semibold">Cancel</button>
              <button type="button" onClick={() => void handleAdd()} className="px-4 py-2 rounded-xl bg-[#C85A32] text-white text-xs font-semibold">Save PDC</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
