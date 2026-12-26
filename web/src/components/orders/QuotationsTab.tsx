'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, ArrowRight, X, AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSupabaseBrowser } from '@/lib/supabase';
import { formatINR } from '@/lib/format';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, Party, QuotationRow } from '@/lib/types';

export function QuotationsTab({ onConverted }: { onConverted?: () => void }) {
  const { staff } = useStaff();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [quotes, setQuotes] = useState<QuotationRow[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [items, setItems] = useState<ClientItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const [partyId, setPartyId] = useState('');
  const [siteName, setSiteName] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ item_id: string; qty: number; rate: number; discount: number }>>([
    { item_id: '', qty: 1, rate: 0, discount: 0 },
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; migrationPending?: boolean; quotations: QuotationRow[] }>(
        '/quotations'
      );
      setMigrationPending(Boolean(res.migrationPending));
      setQuotes(res.quotations || []);
    } catch {
      setQuotes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMasters = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [{ data: p }, { data: it }] = await Promise.all([
      supabase.from('parties').select('*').eq('client_id', staff.client_id).eq('is_active', true).order('name'),
      supabase.from('client_items').select('*').eq('client_id', staff.client_id).eq('is_active', true).order('item_name'),
    ]);
    setParties((p || []) as Party[]);
    setItems((it || []) as ClientItem[]);
  }, [staff.client_id]);

  useEffect(() => {
    void load();
    void loadMasters();
  }, [load, loadMasters]);

  const handleCreate = async () => {
    if (!partyId) {
      showToast('Select a party first', 'warning');
      return;
    }
    const validLines = lines.filter((l) => l.item_id && l.qty > 0);
    if (validLines.length === 0) {
      showToast('Add at least one item', 'warning');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/quotations', {
        method: 'POST',
        body: JSON.stringify({
          party_id: partyId,
          site_name: siteName.trim() || null,
          notes: notes.trim() || null,
          items: validLines.map((l) => {
            const sku = items.find((i) => i.id === l.item_id);
            return {
              client_item_id: l.item_id,
              item_name: sku?.item_name || 'Item',
              hsn_code: sku?.hsn_code || null,
              quantity: l.qty,
              uom: sku?.base_uom || 'Nos',
              unit_rate: l.rate || Number(sku?.mrp || 0),
              discount_pct: l.discount,
              gst_rate: Number(sku?.gst_rate ?? 18),
            };
          }),
        }),
      });
      showToast('Quotation created', 'success');
      setModalOpen(false);
      setSiteName('');
      setNotes('');
      setLines([{ item_id: '', qty: 1, rate: 0, discount: 0 }]);
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create quote', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (quoteId: string, docType: 'challan' | 'invoice') => {
    setConvertingId(quoteId);
    try {
      await apiFetch(`/quotations/${quoteId}/convert`, {
        method: 'POST',
        body: JSON.stringify({ doc_type: docType }),
      });
      showToast(`Converted to ${docType === 'invoice' ? 'GST Invoice' : 'DC'} draft! Check Inbox.`, 'success');
      void load();
      onConverted?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conversion failed', 'error');
    } finally {
      setConvertingId(null);
    }
  };

  if (migrationPending) {
    return (
      <div className="rounded-2xl border border-[#C85A32]/30 bg-[#FBF1EC] p-5 text-sm text-slate-700 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#C85A32] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#111827]">Activate Quotations</p>
          <p className="mt-1">
            Run <code className="bg-white px-1.5 py-0.5 rounded text-xs">ALL_PHASE2A_TO_4_MASTER.sql</code> in Supabase SQL Editor to enable Quotations & 1-Click Order conversion.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Create estimates and convert to a Delivery Challan or GST Bill in 1 click.</p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C85A32] text-white px-3.5 py-2 text-xs font-semibold hover:bg-[#b14c27]"
        >
          <Plus className="w-3.5 h-3.5" /> New Quote
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading quotations…</div>
      ) : quotes.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-8 text-center text-sm text-slate-500">
          No quotations yet. Tap <strong>New Quote</strong> to send an estimate.
        </div>
      ) : (
        <div className="space-y-3">
          {quotes.map((q) => {
            const pObj = Array.isArray(q.parties) ? q.parties[0] : q.parties;
            return (
              <div key={q.id} className="rounded-2xl border border-[#E7E4DC] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#111827]">{q.quote_number}</span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      q.status === 'converted' ? 'bg-emerald-50 text-emerald-700' : 'bg-[#FBF1EC] text-[#C85A32]'
                    }`}>
                      {q.status}
                    </span>
                  </div>
                  <div className="text-sm text-slate-700 mt-0.5">
                    {pObj?.name || 'Party'} {q.site_name ? `· ${q.site_name}` : ''}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Date {q.quote_date} · Valid till {q.valid_until || '—'} · {(q.quotation_items || []).length} items
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <div className="text-right mr-2">
                    <div className="font-bold text-[#111827]">{formatINR(q.total_amount)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `Namaste ${pObj?.name || ''}, Quotation ${q.quote_number} total: ${formatINR(q.total_amount)}${q.valid_until ? ` (Valid till ${q.valid_until})` : ''}. Reply to confirm!`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    WhatsApp
                  </button>
                  {q.status !== 'converted' && (
                    <>
                      <button
                        type="button"
                        disabled={convertingId === q.id}
                        onClick={() => void handleConvert(q.id, 'challan')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-semibold text-[#111827] hover:bg-slate-100"
                      >
                        To DC <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={convertingId === q.id}
                        onClick={() => void handleConvert(q.id, 'invoice')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#111827] text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        To GST Bill <ArrowRight className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#111827]">New Quotation</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Party</label>
                <select
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E7E4DC] px-3 py-2 text-base"
                >
                  <option value="">Select Party…</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <input
                placeholder="Site / Project Name (optional)"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full rounded-xl border border-[#E7E4DC] px-3 py-2 text-base"
              />

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">Items</div>
                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={line.item_id}
                      onChange={(e) => {
                        const sku = items.find((i) => i.id === e.target.value);
                        setLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, item_id: e.target.value, rate: Number(sku?.mrp || 0) } : row
                          )
                        );
                      }}
                      className="col-span-6 rounded-xl border border-[#E7E4DC] px-2 py-2 text-sm"
                    >
                      <option value="">Item…</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>{it.item_name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, qty: Number(e.target.value) } : row))
                        )
                      }
                      placeholder="Qty"
                      className="col-span-2 rounded-xl border border-[#E7E4DC] px-2 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      value={line.rate}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, rate: Number(e.target.value) } : row))
                        )
                      }
                      placeholder="Rate"
                      className="col-span-3 rounded-xl border border-[#E7E4DC] px-2 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-rose-500 text-xs"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, { item_id: '', qty: 1, rate: 0, discount: 0 }])}
                  className="text-xs font-semibold text-[#C85A32]"
                >
                  + Add Item
                </button>
              </div>

              <textarea
                placeholder="Notes / Delivery terms"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-[#E7E4DC] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E7E4DC] text-sm font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCreate()}
                className="px-4 py-2 rounded-xl bg-[#C85A32] text-white text-sm font-semibold"
              >
                {saving ? 'Saving…' : 'Create Quote'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
