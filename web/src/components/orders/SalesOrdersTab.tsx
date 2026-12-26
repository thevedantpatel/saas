'use client';

import { useCallback, useEffect, useState } from 'react';
import { Truck, AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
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
  const { showToast } = useToast();
  const [rows, setRows] = useState<SoRow[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);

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
  }, [load]);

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
