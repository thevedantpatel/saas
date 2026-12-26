'use client';

import { useCallback, useEffect, useState } from 'react';
import { Warehouse, AlertTriangle, Plus, ReceiptText, ArrowRightLeft } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSupabaseBrowser } from '@/lib/supabase';
import { useStaff } from '@/components/AuthGate';
import { formatINR } from '@/lib/format';
import { useToast } from '@/components/ui/ToastContext';

interface Godown {
  id: string;
  name: string;
  address: string | null;
  is_default: boolean;
}

interface DeadItem {
  id: string;
  item_name: string;
  brand: string | null;
  uom: string;
  qty: number;
  est_value: number;
}

interface BatchOption {
  id: string;
  batch_shade_code: string | null;
  qty_available: number;
  client_items?: { item_name?: string } | Array<{ item_name?: string }> | null;
}

export function GodownsAndDeadStockPanel() {
  const { staff } = useStaff();
  const { showToast } = useToast();
  const [godowns, setGodowns] = useState<Godown[]>([]);
  const [deadItems, setDeadItems] = useState<DeadItem[]>([]);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [newName, setNewName] = useState('');
  const [trBatchId, setTrBatchId] = useState('');
  const [trToGodownId, setTrToGodownId] = useState('');
  const [trQty, setTrQty] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [openSection, setOpenSection] = useState<'none' | 'godowns' | 'dead' | 'purchase'>('none');
  const [supName, setSupName] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supInv, setSupInv] = useState('');
  const [supTaxable, setSupTaxable] = useState('');
  const [supGstPct, setSupGstPct] = useState('18');
  const [savingPur, setSavingPur] = useState(false);

  const load = useCallback(async () => {
    apiFetch<{ ok: boolean; godowns: Godown[] }>('/ops/godowns').then((r) => setGodowns(r.godowns || [])).catch(() => {});
    apiFetch<{ ok: boolean; items: DeadItem[] }>('/ops/stock/dead-stock?days=90').then((r) => setDeadItems(r.items || [])).catch(() => {});
    const supabase = getSupabaseBrowser();
    if (supabase) {
      const { data } = await supabase
        .from('item_batches')
        .select('id, batch_shade_code, qty_available, client_items(item_name)')
        .eq('client_id', staff.client_id)
        .gt('qty_available', 0)
        .limit(100);
      setBatches((data || []) as BatchOption[]);
    }
  }, [staff.client_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddGodown = async () => {
    if (!newName.trim()) return;
    try {
      await apiFetch('/ops/godowns', { method: 'POST', body: JSON.stringify({ name: newName.trim() }) });
      setNewName('');
      showToast('Godown added', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add godown', 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trBatchId || !trToGodownId || Number(trQty) <= 0) return;
    setTransferring(true);
    try {
      await apiFetch('/ops/godowns/transfer', {
        method: 'POST',
        body: JSON.stringify({
          from_batch_id: trBatchId,
          to_godown_id: trToGodownId,
          qty: Number(trQty),
        }),
      });
      showToast(`Transferred ${trQty} units!`, 'success');
      setTrQty('');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transfer failed', 'error');
    } finally {
      setTransferring(false);
    }
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const taxable = Math.max(0, Number(supTaxable) || 0);
    const gst = Math.round(((taxable * Number(supGstPct || 18)) / 100) * 100) / 100;
    const cgst = Math.round((gst / 2) * 100) / 100;
    const sgst = Math.round((gst - cgst) * 100) / 100;
    setSavingPur(true);
    try {
      await apiFetch('/ops/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplier_name: supName.trim(),
          supplier_gstin: supGstin.trim() || null,
          supplier_inv_no: supInv.trim(),
          taxable_amount: taxable,
          cgst_amount: cgst,
          sgst_amount: sgst,
          total_amount: Math.round((taxable + gst) * 100) / 100,
        }),
      });
      showToast(`Saved Purchase Bill ${supInv} (ready for GSTR-2B match!)`, 'success');
      setSupName('');
      setSupGstin('');
      setSupInv('');
      setSupTaxable('');
      setOpenSection('none');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save purchase bill', 'error');
    } finally {
      setSavingPur(false);
    }
  };

  return (
    <div className="space-y-3 mb-4">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === 'godowns' ? 'none' : 'godowns'))}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
            openSection === 'godowns' ? 'border-[#C85A32] bg-[#FBF1EC] text-[#C85A32]' : 'border-[#E7E4DC] bg-white text-[#111827]'
          }`}
        >
          <Warehouse className="w-3.5 h-3.5" /> Godowns ({godowns.length})
        </button>
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === 'dead' ? 'none' : 'dead'))}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
            openSection === 'dead' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-[#E7E4DC] bg-white text-[#111827]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" /> Dead Stock Radar ({deadItems.length})
        </button>
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === 'purchase' ? 'none' : 'purchase'))}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
            openSection === 'purchase' ? 'border-[#111827] bg-[#111827] text-white' : 'border-[#E7E4DC] bg-white text-[#111827]'
          }`}
        >
          <ReceiptText className="w-3.5 h-3.5" /> + Add Purchase Bill
        </button>
      </div>

      {openSection === 'godowns' && (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-3">
          <div className="flex gap-2">
            <input
              placeholder="New godown name (e.g. Ring Road Yard)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 rounded-xl border border-[#E7E4DC] px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleAddGodown()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#111827] text-white px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {godowns.map((g) => (
              <span key={g.id} className="rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#111827]">
                {g.name} {g.is_default ? '· Main' : ''}
              </span>
            ))}
          </div>
          {godowns.length >= 2 && batches.length > 0 && (
            <form onSubmit={handleTransfer} className="grid grid-cols-1 sm:grid-cols-4 gap-2 border-t border-[#F0EDE6] pt-3">
              <select required value={trBatchId} onChange={(e) => setTrBatchId(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs">
                <option value="">Source Batch / Item…</option>
                {batches.map((b) => {
                  const ci = Array.isArray(b.client_items) ? b.client_items[0] : b.client_items;
                  return (
                    <option key={b.id} value={b.id}>
                      {ci?.item_name || 'Item'} {b.batch_shade_code ? `(${b.batch_shade_code})` : ''} · {b.qty_available}
                    </option>
                  );
                })}
              </select>
              <select required value={trToGodownId} onChange={(e) => setTrToGodownId(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs">
                <option value="">To Godown…</option>
                {godowns.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <input required type="number" min={1} placeholder="Qty" value={trQty} onChange={(e) => setTrQty(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs" />
              <button type="submit" disabled={transferring} className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#C85A32] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#B24D28]">
                <ArrowRightLeft className="h-3.5 w-3.5" /> {transferring ? 'Moving…' : 'Transfer'}
              </button>
            </form>
          )}
        </div>
      )}

      {openSection === 'dead' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-900">Items older than 90 days with zero sales (capital stuck in racks):</p>
          {deadItems.length === 0 ? (
            <p className="text-xs text-slate-600">All clear — no items are idle past 90 days (new items are excluded).</p>
          ) : (
            <div className="divide-y divide-amber-200/70">
              {deadItems.slice(0, 10).map((it) => (
                <div key={it.id} className="py-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#111827]">{it.item_name} ({it.qty} {it.uom})</span>
                  <span className="font-bold text-amber-900">{formatINR(it.est_value)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {openSection === 'purchase' && (
        <form onSubmit={handleSavePurchase} className="rounded-2xl border border-[#F2D5C8] bg-[#FBF1EC] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <input required placeholder="Supplier Name" value={supName} onChange={(e) => setSupName(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs" />
          <input placeholder="Supplier GSTIN" value={supGstin} onChange={(e) => setSupGstin(e.target.value.toUpperCase())} className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs uppercase" />
          <input required placeholder="Bill / Inv No." value={supInv} onChange={(e) => setSupInv(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs" />
          <div className="flex gap-1.5">
            <input required type="number" min={1} placeholder="Taxable ₹" value={supTaxable} onChange={(e) => setSupTaxable(e.target.value)} className="flex-1 min-w-0 rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs" />
            <select value={supGstPct} onChange={(e) => setSupGstPct(e.target.value)} className="w-16 rounded-xl border border-[#E7E4DC] bg-white px-1.5 py-2 text-xs">
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>
          <button type="submit" disabled={savingPur} className="rounded-xl bg-[#C85A32] px-3 py-2 text-xs font-bold text-white hover:bg-[#B24D28]">
            {savingPur ? 'Saving…' : 'Save Purchase'}
          </button>
        </form>
      )}
    </div>
  );
}
