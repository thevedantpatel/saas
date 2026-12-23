'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { RotateCcw } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { DocumentRow } from '@/lib/types';

function ReturnsContent() {
  const { staff } = useStaff();
  const searchParams = useSearchParams();
  const preselectedDocId = searchParams.get('doc') || '';

  const [completedDocs, setCompletedDocs] = useState<DocumentRow[]>([]);
  const [returnHistory, setReturnHistory] = useState<DocumentRow[]>([]);
  const [selectedDocId, setSelectedDocId] = useState(preselectedDocId);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [condition, setCondition] = useState<'good' | 'damaged'>('good');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const [{ data: orders }, { data: returns }] = await Promise.all([
      supabase
        .from('documents')
        .select(
          '*, parties!documents_party_id_fkey(name, gstin, phone), document_items(*, client_items(item_name))'
        )
        .eq('client_id', staff.client_id)
        .in('doc_type', ['challan', 'invoice'])
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(25),
      supabase
        .from('documents')
        .select('*, parties!documents_party_id_fkey(name, gstin, phone)')
        .eq('client_id', staff.client_id)
        .eq('doc_type', 'return')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    setCompletedDocs((orders || []) as DocumentRow[]);
    setReturnHistory((returns || []) as DocumentRow[]);
  }, [staff.client_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedDoc = completedDocs.find((d) => d.id === selectedDocId) || null;

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !note.trim()) return;

    const returnItems = (selectedDoc.document_items || [])
      .filter((line) => (returnQtyMap[line.id] || 0) > 0 && line.batch_id)
      .map((line) => ({
        item_id: line.item_id,
        batch_id: line.batch_id!,
        qty: Number(returnQtyMap[line.id]),
        uom: line.uom,
        unit_rate: Number(line.unit_rate),
        gst_rate: Number(line.gst_rate),
        condition,
        note: note.trim(),
      }));

    if (returnItems.length === 0) {
      setStatusMsg('Enter a return quantity (> 0) for at least one line item.');
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; result: { doc_number: string } }>('/returns', {
        method: 'POST',
        body: JSON.stringify({
          parent_document_id: selectedDoc.id,
          return_note: note.trim(),
          items: returnItems,
        }),
      });
      setStatusMsg(
        `Return ${res.result?.doc_number || ''} processed! Stock updated (${
          condition === 'good' ? '+qty_available' : '+qty_damaged'
        }).`
      );
      setNote('');
      setReturnQtyMap({});
      await loadData();
    } catch (err) {
      setStatusMsg(`Return error: ${err instanceof Error ? err.message : 'Failed'}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Returns</h2>
        <p className="text-xs text-slate-500">
          Pick a completed Challan/Invoice, enter returned qty, add a note, and route to Good Stock
          or Damaged.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
          {statusMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmitReturn}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Select Completed Order
          </label>
          <select
            value={selectedDocId}
            onChange={(e) => {
              setSelectedDocId(e.target.value);
              setReturnQtyMap({});
            }}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          >
            <option value="">-- Pick Challan / Invoice --</option>
            {completedDocs.map((d) => {
              const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
              return (
                <option key={d.id} value={d.id}>
                  {d.doc_number} • {p?.name || 'Party'} (₹{Number(d.total_amount).toFixed(0)})
                </option>
              );
            })}
          </select>
        </div>

        {selectedDoc && (selectedDoc.document_items || []).length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-2">
            <p className="text-xs font-medium text-slate-700">Returned Quantities</p>
            {(selectedDoc.document_items || []).map((line) => {
              const ci = Array.isArray(line.client_items)
                ? line.client_items[0]
                : line.client_items;
              return (
                <div
                  key={line.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-800">
                      {ci?.item_name || 'Item'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Billed: {line.qty} {line.uom}
                      {line.shade_code ? ` • Shade ${line.shade_code}` : ''}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={line.qty}
                    step="any"
                    value={returnQtyMap[line.id] ?? ''}
                    onChange={(e) =>
                      setReturnQtyMap((prev) => ({
                        ...prev,
                        [line.id]: Number(e.target.value),
                      }))
                    }
                    placeholder="Qty"
                    className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-700">
          <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
          <span>Return Condition</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setCondition('good')}
            className={`rounded-lg border py-2 text-xs font-medium ${
              condition === 'good'
                ? 'border-emerald-700 bg-emerald-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Good Stock (+available)
          </button>
          <button
            type="button"
            onClick={() => setCondition('damaged')}
            className={`rounded-lg border py-2 text-xs font-medium ${
              condition === 'damaged'
                ? 'border-rose-700 bg-rose-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Damaged (+damaged)
          </button>
        </div>

        <textarea
          rows={2}
          required
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder='Return note (e.g. "Damaged in tempo", "Wrong shade")'
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />

        <button
          type="submit"
          disabled={submitting || !selectedDoc || !note.trim()}
          className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {submitting ? 'Processing Return...' : 'Process Atomic Return'}
        </button>
      </form>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Recent Returns ({returnHistory.length})
        </h3>
        {returnHistory.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 shadow-sm">
            No returns logged yet.
          </div>
        ) : (
          <div className="space-y-2">
            {returnHistory.map((r) => {
              const p = Array.isArray(r.parties) ? r.parties[0] : r.parties;
              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span>{r.doc_number || 'RET'}</span>
                    <span>₹{Number(r.total_amount).toFixed(2)}</span>
                  </div>
                  <p className="text-slate-600">{p?.name || 'Party'}</p>
                  {r.return_note && (
                    <p className="mt-1 text-[11px] text-rose-700">Note: {r.return_note}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function ReturnsPage() {
  return (
    <Suspense fallback={<p className="text-xs text-slate-500">Loading returns...</p>}>
      <ReturnsContent />
    </Suspense>
  );
}
