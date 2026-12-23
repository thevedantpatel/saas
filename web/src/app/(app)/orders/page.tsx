'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MessageSquare,
  FileText,
  Share2,
  ShieldAlert,
  Download,
  RotateCcw,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiDownloadFile, apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { DocumentRow, Party, WhatsAppDraft } from '@/lib/types';
import { QuickPartyDrawer } from '@/components/QuickPartyDrawer';

export default function OrdersPage() {
  const { staff } = useStaff();
  const [drafts, setDrafts] = useState<WhatsAppDraft[]>([]);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [draftPartyMap, setDraftPartyMap] = useState<Record<string, string>>({});
  const [drawerDraftId, setDrawerDraftId] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const [{ data: wa }, { data: d }, { data: p }] = await Promise.all([
      supabase
        .from('whatsapp_drafts')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('status', 'needs_review')
        .order('created_at', { ascending: false }),
      supabase
        .from('documents')
        .select('*, parties!documents_party_id_fkey(name, gstin, phone)')
        .eq('client_id', staff.client_id)
        .in('doc_type', ['challan', 'invoice'])
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('parties')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('name', { ascending: true }),
    ]);

    setDrafts((wa || []) as WhatsAppDraft[]);
    setDocs((d || []) as DocumentRow[]);
    setParties((p || []) as Party[]);
  }, [staff.client_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApproveDraft = async (draft: WhatsAppDraft) => {
    const partyId = draftPartyMap[draft.id] || draft.party_id;
    if (!partyId) return;

    const matchedItems = (draft.parsed_json?.items || []).filter((i) => i.matched_item_id);
    if (matchedItems.length === 0) {
      setStatusMsg(
        'No matched catalog SKUs in this draft yet. Use + New Order to pick items manually.'
      );
      return;
    }

    setBusyId(draft.id);
    setStatusMsg(null);
    try {
      const created = await apiFetch<{ ok: boolean; document: { id: string } }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          party_id: partyId,
          doc_type: 'challan',
          idempotency_key: crypto.randomUUID(),
          wa_draft_id: draft.id,
          items: matchedItems.map((i) => ({
            item_id: i.matched_item_id,
            shade_code: i.shade_hint || null,
            qty: i.qty,
            uom: i.uom || 'unit',
          })),
        }),
      });

      await apiFetch('/orders/approve', {
        method: 'POST',
        body: JSON.stringify({ document_id: created.document.id }),
      });

      setStatusMsg('Draft approved, stock deducted atomically & PDF generated!');
      await loadData();
    } catch (err) {
      setStatusMsg(`Approval error: ${err instanceof Error ? err.message : 'Failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSharePdf = async (doc: DocumentRow) => {
    setBusyId(doc.id);
    setStatusMsg(null);
    try {
      const { pdf_url, doc_number } = await apiFetch<{ pdf_url: string; doc_number: string }>(
        `/orders/${doc.id}/pdf`
      );
      const shareText = `${doc_number || 'Document'} — Rs ${Number(doc.total_amount).toFixed(2)}\n${pdf_url}`;

      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: doc_number || 'Order Document',
          text: shareText,
          url: pdf_url,
        });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
      }
    } catch (err) {
      setStatusMsg(`Share error: ${err instanceof Error ? err.message : 'PDF unavailable'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setStatusMsg(null);
    try {
      const params = new URLSearchParams({ format });
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      await apiDownloadFile(`/exports/tally?${params.toString()}`, `tally-export.${format}`);
    } catch (err) {
      setStatusMsg(`Export error: ${err instanceof Error ? err.message : 'Failed'}`);
    }
  };

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
          {statusMsg}
        </div>
      )}

      {/* 1-Click Tally CSV / Excel Export */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            1-Click Tally Export
          </h2>
          <Download className="h-3.5 w-3.5 text-slate-400" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="rounded-lg border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Download CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="rounded-lg bg-slate-900 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Download Excel (.xlsx)
          </button>
        </div>
      </section>

      {/* WhatsApp Draft Queue */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            WhatsApp Draft Queue ({drafts.length})
          </h2>
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            Party Mandatory
          </span>
        </div>

        {drafts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 shadow-sm">
            No pending WhatsApp drafts. Forward an order to your company bot or tap{' '}
            <strong>+ New</strong> below.
          </div>
        ) : (
          <div className="space-y-3">
            {drafts.map((draft) => {
              const selectedPartyId = draftPartyMap[draft.id] || draft.party_id || '';
              return (
                <div
                  key={draft.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <MessageSquare className="h-4 w-4 text-emerald-600" />
                      <span>From +{draft.sender_phone}</span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(draft.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  {draft.raw_text && (
                    <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                      &ldquo;{draft.raw_text}&rdquo;
                    </p>
                  )}

                  <div className="mt-3 flex gap-2">
                    <select
                      value={selectedPartyId}
                      onChange={(e) =>
                        setDraftPartyMap((prev) => ({ ...prev, [draft.id]: e.target.value }))
                      }
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">-- Select Party (Required) --</option>
                      {parties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.party_type})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setDrawerDraftId(draft.id)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      + New
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    {!selectedPartyId ? (
                      <p className="flex items-center gap-1 text-[11px] text-amber-700">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Select a party to enable approval
                      </p>
                    ) : (
                      <span className="text-[11px] text-emerald-700">Ready to approve</span>
                    )}
                    <button
                      type="button"
                      disabled={!selectedPartyId || busyId === draft.id}
                      onClick={() => handleApproveDraft(draft)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {busyId === draft.id ? 'Approving...' : 'Approve & Deduct'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Completed Challans & Invoices */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Completed Challans &amp; Invoices ({docs.length})
        </h2>
        {docs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 shadow-sm">
            No approved documents yet. Create one in <strong>+ New</strong>.
          </div>
        ) : (
          <div className="space-y-2.5">
            {docs.map((doc) => {
              const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
              return (
                <div
                  key={doc.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <FileText className="mt-0.5 h-4 w-4 text-slate-500" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {doc.doc_number || 'Approved'} •{' '}
                          <span className="uppercase text-xs text-slate-500">{doc.doc_type}</span>
                        </p>
                        <p className="text-xs text-slate-600">{party?.name || 'Party'}</p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(doc.created_at).toLocaleDateString()} • ₹
                          {Number(doc.total_amount).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === doc.id}
                        onClick={() => handleSharePdf(doc)}
                        className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share PDF
                      </button>
                      <Link
                        href={`/returns?doc=${doc.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        title="Return Items"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <QuickPartyDrawer
        open={drawerDraftId !== null}
        onClose={() => setDrawerDraftId(null)}
        onCreated={(party) => {
          setParties((prev) => [party, ...prev]);
          if (drawerDraftId) {
            setDraftPartyMap((prev) => ({ ...prev, [drawerDraftId]: party.id }));
          }
        }}
      />
    </div>
  );
}
