'use client';

import { useCallback, useEffect, useState } from 'react';
import { Truck, AlertCircle, Plus, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSupabaseBrowser } from '@/lib/supabase';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';

interface SoItem {
  id: string;
  item_name: string;
  uom: string;
  ordered_qty: number;
  dispatched_qty: number;
}

interface SoRow {
  id: string;
  so_number: string;
  site_name: string | null;
  status: string;
  order_date: string;
  parties?: { name: string } | null;
  sales_order_items?: SoItem[];
}

export function SalesOrdersTab() {
  const { staff } = useStaff();
  const { showToast } = useToast();
  const [rows, setRows] = useState<SoRow[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [parties, setParties] = useState<Array<{ id: string; name: string }>>([]);
  const [items, setItems] = useState<Array<{ id: string; item_name: string; base_uom: string; mrp: number | null }>>([]);
  const [partyId, setPartyId] = useState('');
  const [siteName, setSiteName] = useState('');
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('10');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ ok: boolean; migrationPending?: boolean; salesOrders: SoRow[] }>('/ops/sales-orders');
      setMigrationPending(Boolean(res.migrationPending));
      setRows(res.salesOrders || []);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    supabase.from('parties').select('id, name').eq('client_id', staff.client_id).eq('is_active', true).order('name').then(({ data }) => setParties(data || []));
    supabase.from('client_items').select('id, item_name, base_uom, mrp').eq('client_id', staff.client_id).eq('is_active', true).order('item_name').then(({ data }) => setItems(data || []));
  }, [load, staff.client_id]);

  const createSo = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = items.find((i) => i.id === itemId);
    if (!partyId || !item || Number(qty) <= 0) {
      showToast('Pick a party, item & quantity', 'warning');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/ops/sales-orders', {
        method: 'POST',
        body: JSON.stringify({
          party_id: partyId,
          site_name: siteName.trim() || null,
          items: [{ client_item_id: item.id, item_name: item.item_name, uom: item.base_uom, ordered_qty: Number(qty), unit_rate: Number(item.mrp || 0) }],
        }),
      });
      showToast('Sales Order created!', 'success');
      setShowCreate(false);
      setSiteName('');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create Sales Order', 'error');
    } finally {
      setSaving(false);
    }
  };

  const dispatchPart = async (soId: string, item: SoItem) => {
    const pending = Math.max(0, Number(item.ordered_qty) - Number(item.dispatched_qty));
    if (pending <= 0) return;
    try {
      await apiFetch(`/ops/sales-orders/${soId}/dispatch`, {
        method: 'POST',
        body: JSON.stringify({ sales_order_item_id: item.id, qty: pending }),
      });
      showToast(`Dispatched ${pending} ${item.uom} of ${item.item_name}`, 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispatch update failed', 'error');
    }
  };

  if (migrationPending) {
    return (
      <div className="rounded-2xl border border-[#C85A32]/30 bg-[#FBF1EC] p-5 text-sm text-slate-700 flex items-center gap-3">
        <AlertCircle className="w-5 h-5 text-[#C85A32]" />
        <span>Run <code className="bg-white px-1.5 py-0.5 rounded text-xs">ALL_PHASE2A_TO_4_MASTER.sql</code> in Supabase to activate Sales Orders.</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C85A32]"
        >
          {showCreate ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showCreate ? 'Cancel' : '+ New Sales Order'}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={createSo} className="rounded-2xl border border-[#F2D5C8] bg-[#FBF1EC] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <select required value={partyId} onChange={(e) => setPartyId(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs">
            <option value="">Select Buyer / Party…</option>
            {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select required value={itemId} onChange={(e) => setItemId(e.target.value)} className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs">
            <option value="">Select Item…</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.item_name}</option>)}
          </select>
          <input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs" />
          <div className="flex gap-2">
            <input value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="Site (optional)" className="flex-1 min-w-0 rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs" />
            <button type="submit" disabled={saving} className="rounded-xl bg-[#C85A32] px-3 py-2 text-xs font-bold text-white shrink-0">Save</button>
          </div>
        </form>
      )}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-8 text-center text-sm text-slate-500">
          No open Sales Orders yet. Track partial multi-trip dispatches for large builder sites here.
        </div>
      ) : (
        rows.map((so) => (
          <div key={so.id} className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-[#111827]">{so.so_number}</span>
                <span className="text-xs text-slate-500 ml-2">{so.parties?.name || 'Party'} {so.site_name ? `· ${so.site_name}` : ''}</span>
              </div>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FBF1EC] text-[#C85A32]">{so.status}</span>
            </div>
            <div className="divide-y divide-[#F0EDE6]">
              {(so.sales_order_items || []).map((it) => {
                const pending = Math.max(0, Number(it.ordered_qty) - Number(it.dispatched_qty));
                return (
                  <div key={it.id} className="py-2 flex items-center justify-between text-xs gap-2">
                    <span>{it.item_name} — Dispatched {it.dispatched_qty}/{it.ordered_qty} {it.uom}</span>
                    {pending > 0 && (
                      <button
                        type="button"
                        onClick={() => void dispatchPart(so.id, it)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#111827] text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Truck className="w-3 h-3" /> Dispatch {pending}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
