'use client';

import { AskBusinessBar } from '@/components/orders/AskBusinessBar';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MessageSquare,
  IndianRupee,
  AlertTriangle,
  ShieldCheck,
  Eye,
  EyeOff,
  Share2,
  RotateCcw,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { readFastCache, writeFastCache } from '@/lib/fastCache';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, DocumentRow, Party, WhatsAppDraft } from '@/lib/types';
import { formatINR, getInitials } from '@/lib/format';
import { DraftWorkbench } from '@/components/orders/DraftWorkbench';
import { DualPdfShareModal, ShareSheetPayload } from '@/components/orders/DualPdfShareModal';
import { QuickPartyDrawer } from '@/components/modals/QuickPartyDrawer';
import { PasteWhatsAppModal } from '@/components/modals/PasteWhatsAppModal';

export default function OrdersPage() {
  const { staff, client, pricingEnabled, showPricesOnDc, missingMrpCount, refreshShellCounts } =
    useStaff();
  const { showToast } = useToast();

  const [view, setView] = useState<'drafts' | 'saved_drafts' | 'dispatched'>('drafts');
  const [showPdfPreview, setShowPdfPreview] = useState(true);
  const [drafts, setDrafts] = useState<WhatsAppDraft[]>(
    () => readFastCache<WhatsAppDraft[]>(`wa_drafts:${staff.client_id}`) || []
  );
  const [savedDraftDocs, setSavedDraftDocs] = useState<DocumentRow[]>(
    () => readFastCache<DocumentRow[]>(`saved_drafts:${staff.client_id}`) || []
  );
  const [docs, setDocs] = useState<DocumentRow[]>(
    () => readFastCache<DocumentRow[]>(`dispatched:${staff.client_id}`) || []
  );
  const [parties, setParties] = useState<Party[]>(
    () => readFastCache<Party[]>(`parties:${staff.client_id}`) || []
  );
  const [items, setItems] = useState<ClientItem[]>(
    () => readFastCache<ClientItem[]>(`items:${staff.client_id}`) || []
  );

  const [draftPartyMap, setDraftPartyMap] = useState<Record<string, string>>({});
  const [partyCommissionMap, setPartyCommissionMap] = useState<Record<string, number>>({});
  const [drawerDraftId, setDrawerDraftId] = useState<string | null>(null);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [approvingDocId, setApprovingDocId] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<ShareSheetPayload | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const [{ data: wa }, { data: sd }, { data: d }, { data: p }, { data: ci }] = await Promise.all([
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
        .eq('status', 'draft')
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('documents')
        .select('*, parties!documents_party_id_fkey(name, gstin, phone)')
        .eq('client_id', staff.client_id)
        .in('doc_type', ['challan', 'invoice'])
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('parties')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('name', { ascending: true }),
      supabase
        .from('client_items')
        .select('*, item_batches(*)')
        .eq('client_id', staff.client_id)
        .eq('is_active', true),
    ]);

    const nextDrafts = (wa || []) as WhatsAppDraft[];
    const nextSaved = (sd || []) as DocumentRow[];
    const nextDocs = (d || []) as DocumentRow[];
    const nextParties = (p || []) as Party[];
    const nextItems = (ci || []) as ClientItem[];

    setDrafts(nextDrafts);
    setSavedDraftDocs(nextSaved);
    setDocs(nextDocs);
    setParties(nextParties);
    setItems(nextItems);

    writeFastCache(`wa_drafts:${staff.client_id}`, nextDrafts);
    writeFastCache(`saved_drafts:${staff.client_id}`, nextSaved);
    writeFastCache(`dispatched:${staff.client_id}`, nextDocs);
    writeFastCache(`parties:${staff.client_id}`, nextParties);
    writeFastCache(`items:${staff.client_id}`, nextItems);

    void refreshShellCounts();
  }, [staff.client_id, refreshShellCounts]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const dispatchedValue = useMemo(
    () => docs.reduce((sum, d) => sum + Number(d.total_amount || 0), 0),
    [docs]
  );

  const handleApproveSavedDraft = async (doc: DocumentRow) => {
    const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
    setApprovingDocId(doc.id);
    try {
      const approved = await apiFetch<{
        ok: boolean;
        result: { doc_number: string };
        pdf_url: string | null;
      }>('/orders/approve', {
        method: 'POST',
        body: JSON.stringify({ document_id: doc.id }),
      });

      setSharePayload({
        docNumber: approved.result?.doc_number || 'DOC',
        partyName: party?.name || 'Buyer',
        totalAmount: Number(doc.total_amount),
        issueMode: doc.doc_type === 'invoice' ? 'invoice' : 'challan',
        pdfUrl: approved.pdf_url,
        hidePrice: !pricingEnabled || (doc.doc_type === 'challan' && !showPricesOnDc),
      });
      showToast(`Approved ${approved.result?.doc_number || 'Draft'}`, 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setApprovingDocId(null);
    }
  };

  const handleDiscardDraft = async (doc: DocumentRow) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { error } = await supabase
      .from('documents')
      .update({ status: 'cancelled' })
      .eq('id', doc.id)
      .eq('client_id', staff.client_id);
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    showToast('Draft discarded', 'warning');
    await loadData();
  };

  const handleOpenShare = async (doc: DocumentRow) => {
    const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
    const hidePrice = !pricingEnabled || (doc.doc_type === 'challan' && !showPricesOnDc);
    try {
      const res = await apiFetch<{ pdf_url: string; doc_number: string }>(`/orders/${doc.id}/pdf`);
      setSharePayload({
        docNumber: res.doc_number || doc.doc_number || 'DOC',
        partyName: party?.name || 'Buyer',
        totalAmount: Number(doc.total_amount),
        issueMode: doc.doc_type === 'invoice' ? 'invoice' : 'challan',
        pdfUrl: res.pdf_url,
        hidePrice,
      });
    } catch {
      setSharePayload({
        docNumber: doc.doc_number || 'DOC',
        partyName: party?.name || 'Buyer',
        totalAmount: Number(doc.total_amount),
        issueMode: doc.doc_type === 'invoice' ? 'invoice' : 'challan',
        pdfUrl: null,
        hidePrice,
      });
    }
  };

  return (
    <div className="space-y-6">
      <AskBusinessBar />
      {/* Calm Minimal Status Bar (replaces 4 noisy KPI cards) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            WhatsApp Bot Live
          </span>
          <span className="tabular-nums text-slate-500">
            <strong className="font-semibold text-slate-900">{docs.length}</strong>{' '}
            {docs.length === 1 ? 'order' : 'orders'} dispatched
            {pricingEnabled && dispatchedValue > 0 ? ` (${formatINR(dispatchedValue)})` : ''}
          </span>
          {pricingEnabled && missingMrpCount > 0 && (
            <Link
              href="/stock?filter=missing_mrp"
              className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {missingMrpCount} missing MRP →
            </Link>
          )}
        </div>
        <Link
          href="/history"
          className="font-semibold text-indigo-600 transition hover:text-indigo-700"
        >
          View Order History →
        </Link>
      </div>

      {/* Clean Tab Switcher + Paste AI Order */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-3 rounded-xl border border-slate-200/80 bg-white p-1 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setView('drafts')}
            className={`tabular-nums rounded-lg px-2.5 py-2 text-center text-xs font-semibold transition sm:px-4 sm:py-1.5 ${
              view === 'drafts'
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">AI ({drafts.length})</span>
            <span className="hidden sm:inline">WhatsApp AI ({drafts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setView('saved_drafts')}
            className={`tabular-nums rounded-lg px-2.5 py-2 text-center text-xs font-semibold transition sm:px-4 sm:py-1.5 ${
              view === 'saved_drafts'
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Drafts ({savedDraftDocs.length})</span>
            <span className="hidden sm:inline">Saved Drafts ({savedDraftDocs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setView('dispatched')}
            className={`tabular-nums rounded-lg px-2.5 py-2 text-center text-xs font-semibold transition sm:px-4 sm:py-1.5 ${
              view === 'dispatched'
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Sent ({docs.length})</span>
            <span className="hidden sm:inline">Dispatched ({docs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPasteModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            Paste / Test AI Order
          </button>

          {view === 'drafts' && (
            <button
              type="button"
              onClick={() => setShowPdfPreview((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                showPdfPreview
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {showPdfPreview ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Live PDF: {showPdfPreview ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      </div>

      {/* Main View */}
      {view === 'drafts' && (
        <DraftWorkbench
          client={client}
          drafts={drafts}
          parties={parties}
          items={items}
          showPdfPreview={showPdfPreview}
          onOpenQuickParty={(draftId) => setDrawerDraftId(draftId)}
          onOpenPasteModal={() => setPasteModalOpen(true)}
          draftPartyMap={draftPartyMap}
          onSelectParty={(draftId, partyId) =>
            setDraftPartyMap((prev) => ({ ...prev, [draftId]: partyId }))
          }
          partyCommissionMap={partyCommissionMap}
          onApproved={async (payload) => {
            setSharePayload(payload);
            showToast(`Approved ${payload.docNumber}`, 'success');
            await loadData();
          }}
          onDismissed={loadData}
        />
      )}

      {view === 'saved_drafts' && (
        <div className="space-y-2.5">
          {savedDraftDocs.length === 0 ? (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-10 text-center text-xs text-slate-500">
              No saved DC/Bill drafts yet. Use <strong>Save as Draft</strong> on the{' '}
              <Link href="/new-order" className="font-semibold text-indigo-600 underline">
                New Direct Order
              </Link>{' '}
              screen to hold orders without deducting stock yet.
            </div>
          ) : (
            savedDraftDocs.map((doc) => {
              const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-xs font-bold text-amber-800">
                      {getInitials(party?.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                          DRAFT {doc.doc_type}
                        </span>
                        <span className="tabular-nums text-[11px] text-slate-400">
                          {new Date(doc.created_at).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                        {party?.name || 'Buyer'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {pricingEnabled && (
                      <span className="tabular-nums mr-1 text-base font-extrabold text-slate-900">
                        {formatINR(doc.total_amount, true)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDiscardDraft(doc)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      disabled={approvingDocId === doc.id}
                      onClick={() => handleApproveSavedDraft(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {approvingDocId === doc.id ? 'Approving...' : 'Approve & Deduct'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {view === 'dispatched' && (
        <div className="space-y-2.5">
          {docs.length === 0 ? (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-10 text-center text-xs text-slate-500">
              No dispatched orders yet. Create one in <strong>New Direct Order</strong>.
            </div>
          ) : (
            docs.map((doc) => {
              const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-700">
                      {getInitials(party?.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="tabular-nums text-sm font-bold text-slate-900">
                          {doc.doc_number || 'DOC'}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            doc.doc_type === 'invoice'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {doc.doc_type === 'invoice' ? 'INVOICE' : 'DC'}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-600">{party?.name || 'Buyer'}</p>
                      <p className="tabular-nums text-[11px] text-slate-400">
                        {new Date(doc.created_at).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {pricingEnabled && Number(doc.total_amount) > 0 && (
                      <span className="tabular-nums text-base font-extrabold text-slate-900">
                        {formatINR(doc.total_amount, true)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenShare(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Share
                    </button>
                    <Link
                      href={`/returns?doc=${doc.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Return
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <QuickPartyDrawer
        open={drawerDraftId !== null}
        onClose={() => setDrawerDraftId(null)}
        onCreated={(party, meta) => {
          setParties((prev) => [party, ...prev]);
          if (meta && meta.commissionPct > 0) {
            setPartyCommissionMap((prev) => ({ ...prev, [party.id]: meta.commissionPct }));
          }
          if (drawerDraftId) {
            setDraftPartyMap((prev) => ({ ...prev, [drawerDraftId]: party.id }));
          }
        }}
      />

      <PasteWhatsAppModal
        open={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        onIngested={async () => {
          setView('drafts');
          await loadData();
        }}
      />

      <DualPdfShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  );
}
