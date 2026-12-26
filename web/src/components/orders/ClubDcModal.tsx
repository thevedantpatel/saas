'use client';

import { useState } from 'react';
import { X, FileCheck2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';
import { DocumentRow } from '@/lib/types';

export function ClubDcModal({
  selectedDcs,
  onClose,
  onSuccess,
}: {
  selectedDcs: DocumentRow[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [notes, setNotes] = useState('');

  const partyId = selectedDcs[0]?.party_id || '';
  const allRows = selectedDcs.flatMap((dc) =>
    (dc.document_items || []).map((item) => {
      const ci = Array.isArray(item.client_items) ? item.client_items[0] : item.client_items;
      const converted = Number((item as { converted_qty?: number }).converted_qty || 0);
      const pending = Math.max(0, Number(item.qty || 0) - converted);
      return {
        dc_number: dc.doc_number || 'DC',
        dc_item_id: item.id,
        item_name: ci?.item_name || 'Item',
        uom: item.uom,
        pending,
        unit_rate: Number(item.unit_rate || 0),
      };
    })
  );

  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    for (const r of allRows) m[r.dc_item_id] = r.pending;
    return m;
  });

  const handleConvert = async () => {
    const dc_items = allRows
      .filter((r) => (qtyMap[r.dc_item_id] || 0) > 0)
      .map((r) => ({
        dc_item_id: r.dc_item_id,
        qty: Math.min(r.pending, Number(qtyMap[r.dc_item_id])),
        unit_rate: r.unit_rate > 0 ? r.unit_rate : undefined,
      }));

    if (dc_items.length === 0) {
      showToast('Enter quantity > 0 for at least one item', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; result: { invoice_number: string } }>(
        '/orders/club-to-invoice',
        {
          method: 'POST',
          body: JSON.stringify({
            party_id: partyId,
            notes: notes.trim() || undefined,
            dc_items,
          }),
        }
      );
      showToast(`Created GST Invoice ${res.result.invoice_number} (Memo offset automatically)`, 'success');
      onSuccess();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not club DCs', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#C85A32]" />
            <h3 className="font-bold text-[#111827]">Club {selectedDcs.length} DC(s) into 1 GST Bill</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          Adjust quantities for <strong>partial billing</strong>. The Memo ledger is automatically credited so your Combined Khata never double-counts.
        </p>

        <div className="space-y-2">
          {allRows.map((row) => (
            <div key={row.dc_item_id} className="rounded-xl border border-[#E7E4DC] p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111827] truncate">{row.item_name}</div>
                <div className="text-xs text-slate-500">
                  {row.dc_number} · Pending: {row.pending} {row.uom}
                </div>
              </div>
              <input
                type="number"
                min={0}
                max={row.pending}
                step="any"
                value={qtyMap[row.dc_item_id] ?? 0}
                onChange={(e) =>
                  setQtyMap((prev) => ({
                    ...prev,
                    [row.dc_item_id]: Math.max(0, Math.min(row.pending, Number(e.target.value) || 0)),
                  }))
                }
                className="w-24 rounded-lg border border-[#E7E4DC] px-2 py-1.5 text-sm text-right"
              />
            </div>
          ))}
        </div>

        <input
          placeholder="Invoice notes / PO ref (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm"
        />

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E7E4DC] text-sm font-semibold">
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConvert()}
            className="px-4 py-2 rounded-xl bg-[#111827] text-white text-sm font-semibold"
          >
            {submitting ? 'Creating Bill…' : 'Create 1 GST Bill'}
          </button>
        </div>
      </div>
    </div>
  );
}
