'use client';

import { useState, useEffect } from 'react';
import { X, Minus, Plus, CheckCircle2, AlertOctagon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';
import { DocumentRow } from '@/lib/types';
import { formatINR } from '@/lib/format';

const QUICK_CHIPS = ['Damaged in tempo', 'Leftover from site', 'Wrong shade', 'Cancelled'];

interface ReturnItemsModalProps {
  open: boolean;
  onClose: () => void;
  completedDocs: DocumentRow[];
  initialDocId?: string;
  onProcessed: () => Promise<void>;
}

export function ReturnItemsModal({
  open,
  onClose,
  completedDocs,
  initialDocId = '',
  onProcessed,
}: ReturnItemsModalProps) {
  const { showToast } = useToast();
  const [selectedDocId, setSelectedDocId] = useState(initialDocId);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [condition, setCondition] = useState<'good' | 'damaged'>('good');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialDocId) setSelectedDocId(initialDocId);
  }, [initialDocId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedDoc = completedDocs.find((d) => d.id === selectedDocId) || null;

  const adjustQty = (lineId: string, maxQty: number, delta: number) => {
    setQtyMap((prev) => {
      const next = Math.round(Math.min(maxQty, Math.max(0, (prev[lineId] || 0) + delta)) * 100) / 100;
      return { ...prev, [lineId]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !note.trim()) return;

    const returnItems = (selectedDoc.document_items || [])
      .filter((line) => (qtyMap[line.id] || 0) > 0 && line.batch_id)
      .map((line) => ({
        item_id: line.item_id,
        batch_id: line.batch_id!,
        qty: Number(qtyMap[line.id]),
        uom: line.uom,
        unit_rate: Number(line.unit_rate),
        gst_rate: Number(line.gst_rate),
        condition,
        note: note.trim(),
      }));

    if (returnItems.length === 0) {
      showToast('Set return qty > 0 for at least one item', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; result: { doc_number: string } }>('/returns', {
        method: 'POST',
        body: JSON.stringify({
          parent_document_id: selectedDoc.id,
          return_note: note.trim(),
          items: returnItems,
        }),
      });
      showToast(
        `${res.result?.doc_number || 'Return'} logged (${
          condition === 'good' ? 'Added to Good Stock' : 'Marked as Damaged'
        })`,
        condition === 'good' ? 'success' : 'warning'
      );
      setNote('');
      setQtyMap({});
      await onProcessed();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Return failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Log Return / Damage</h2>
            <p className="text-xs text-slate-500">Automatically updates Good or Damaged stock</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Original Challan / Invoice
            </label>
            <select
              required
              value={selectedDocId}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
                setQtyMap({});
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs font-medium"
            >
              <option value="">-- Select Dispatched Document --</option>
              {completedDocs.map((d) => {
                const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
                return (
                  <option key={d.id} value={d.id}>
                    {d.doc_number} • {p?.name || 'Party'} ({formatINR(d.total_amount)})
                  </option>
                );
              })}
            </select>
          </div>

          {selectedDoc && (selectedDoc.document_items || []).length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600">Select Return Qty</label>
              {(selectedDoc.document_items || []).map((line) => {
                const ci = Array.isArray(line.client_items)
                  ? line.client_items[0]
                  : line.client_items;
                const val = qtyMap[line.id] || 0;
                const missingBatch = !line.batch_id;
                return (
                  <div
                    key={line.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      missingBatch
                        ? 'border-amber-200 bg-amber-50/50'
                        : 'border-slate-200/80 bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {ci?.item_name || 'Item'}
                      </p>
                      <p className="tabular-nums text-[11px] text-slate-500">
                        Billed: {line.qty} {line.uom}
                        {line.shade_code ? ` • ${line.shade_code}` : ''}
                      </p>
                      {missingBatch && (
                        <p className="mt-0.5 text-[10px] font-medium text-amber-700">
                          No batch linked — restock manually via Stock-In
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={missingBatch}
                        onClick={() => adjustQty(line.id, Number(line.qty), -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        max={Number(line.qty)}
                        disabled={missingBatch}
                        value={val}
                        onChange={(e) => {
                          const raw = Math.min(Number(line.qty), Math.max(0, Number(e.target.value) || 0));
                          setQtyMap((prev) => ({ ...prev, [line.id]: raw }));
                        }}
                        className="tabular-nums w-12 rounded-lg border border-slate-200 bg-white py-1 text-center text-sm font-bold text-slate-900 disabled:opacity-40"
                      />
                      <button
                        type="button"
                        disabled={missingBatch}
                        onClick={() => adjustQty(line.id, Number(line.qty), 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2-Way Visual Toggle */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCondition('good')}
              className={`flex items-center justify-center gap-2 rounded-2xl border p-3 text-xs font-semibold transition ${
                condition === 'good'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Add to Good Stock
            </button>
            <button
              type="button"
              onClick={() => setCondition('damaged')}
              className={`flex items-center justify-center gap-2 rounded-2xl border p-3 text-xs font-semibold transition ${
                condition === 'damaged'
                  ? 'border-rose-600 bg-rose-50 text-rose-800 ring-2 ring-rose-500/20'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <AlertOctagon className="h-4 w-4 text-rose-600" />
              Mark as Damaged
            </button>
          </div>

          {/* Note + 1-tap Quick Chips */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Return Note *
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setNote(chip)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    note === chip
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
            <input
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder='Type reason (e.g. "Damaged in tempo")'
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedDoc || !note.trim()}
            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 disabled:opacity-40"
          >
            {submitting ? 'Processing Return...' : 'Confirm Return'}
          </button>
        </form>
      </div>
    </div>
  );
}
