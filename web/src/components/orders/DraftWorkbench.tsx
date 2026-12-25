'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Sparkles,
  Plus,
  Lock,
  ShieldAlert,
  MessageSquare,
  Brain,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSupabaseBrowser } from '@/lib/supabase';
import {
  getPartyCommissionRulesMap,
  previewLinePricing,
  resolveLineCommissionPct,
} from '@/lib/pricing';
import { formatINR, getInitials } from '@/lib/format';
import { ClientItem, ClientRecord, Party, PartyPricingRule, WhatsAppDraft } from '@/lib/types';
import { MaterialSwatch } from '@/components/ui/MaterialSwatch';
import { LivePdfPreviewCard } from '@/components/orders/LivePdfPreviewCard';
import { ShareSheetPayload } from '@/components/orders/DualPdfShareModal';
import { useToast } from '@/components/ui/ToastContext';

const PARTY_ROLE_LABEL: Record<string, string> = {
  walk_in: 'Walk-In',
  architect: 'Architect',
  carpenter: 'Carpenter',
  dealer: 'Dealer',
  builder: 'Builder',
};

interface DraftWorkbenchProps {
  client: ClientRecord;
  drafts: WhatsAppDraft[];
  parties: Party[];
  items: ClientItem[];
  showPdfPreview: boolean;
  onOpenQuickParty: (draftId: string) => void;
  onOpenPasteModal: () => void;
  draftPartyMap: Record<string, string>;
  onSelectParty: (draftId: string, partyId: string) => void;
  partyCommissionMap: Record<string, number>;
  onApproved: (payload: ShareSheetPayload) => Promise<void>;
  onDismissed?: () => Promise<void>;
}

export function DraftWorkbench({
  client,
  drafts,
  parties,
  items,
  showPdfPreview,
  onOpenQuickParty,
  onOpenPasteModal,
  draftPartyMap,
  onSelectParty,
  partyCommissionMap,
  onApproved,
  onDismissed,
}: DraftWorkbenchProps) {
  const { showToast } = useToast();
  const [activeDraftId, setActiveDraftId] = useState<string>(drafts[0]?.id || '');
  const [skuOverrides, setSkuOverrides] = useState<Record<string, string>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [batchOverrides, setBatchOverrides] = useState<Record<string, string>>({});
  const [partyRules, setPartyRules] = useState<PartyPricingRule[]>([]);
  const [teachAiEnabled, setTeachAiEnabled] = useState(true);
  const [issueMode, setIssueMode] = useState<'challan' | 'invoice' | 'both'>('challan');
  const [dupWarning, setDupWarning] = useState(false);
  const [dupDismissed, setDupDismissed] = useState(false);
  const [approving, setApproving] = useState(false);
  const [dismissing, setDismissing] = useState(false);

  const activeDraft = drafts.find((d) => d.id === activeDraftId) || drafts[0] || null;

  const selectedPartyId = activeDraft ? draftPartyMap[activeDraft.id] || activeDraft.party_id || '' : '';
  const selectedParty = parties.find((p) => p.id === selectedPartyId) || null;
  const pricingEnabled = client.template_settings?.pricing_enabled !== false;
  const showPricesOnDc = pricingEnabled && client.template_settings?.show_prices_on_dc !== false;
  const einvoiceLocked = Boolean(
    client.einvoice_required && selectedParty?.gstin && selectedParty.gstin.trim().length > 0
  );
  const dcOnlyLocked = !pricingEnabled || einvoiceLocked;
  const effectiveMode: 'challan' | 'invoice' | 'both' = dcOnlyLocked ? 'challan' : issueMode;

  useEffect(() => {
    const loadRules = async () => {
      if (!selectedPartyId) {
        setPartyRules([]);
        return;
      }
      const supabase = getSupabaseBrowser();
      if (!supabase) return;
      const { data } = await supabase
        .from('party_pricing_rules')
        .select('*')
        .eq('client_id', client.id)
        .eq('party_id', selectedPartyId);
      setPartyRules((data || []) as PartyPricingRule[]);
    };
    loadRules();
  }, [selectedPartyId, client.id]);

  const parsedItems = useMemo(() => {
    if (!activeDraft) return [];
    return (activeDraft.parsed_json?.items || []).map((raw, idx) => {
      const key = `${activeDraft.id}:${idx}`;
      const effectiveItemId = skuOverrides[key] ?? raw.matched_item_id ?? '';
      const sku = items.find((i) => i.id === effectiveItemId) || null;
      const wasCorrected = Boolean(
        skuOverrides[key] && skuOverrides[key] !== raw.matched_item_id
      );
      const qty = qtyOverrides[key] !== undefined ? qtyOverrides[key] : Number(raw.qty) || 1;
      const batches = sku?.item_batches || [];
      const activeBatchId = batchOverrides[key] || batches[0]?.id || '';
      const activeBatch = batches.find((b) => b.id === activeBatchId) || batches[0] || null;
      const shadeSplitDanger = Boolean(
        sku?.track_batch_shade && activeBatch && qty > Number(activeBatch.qty_available)
      );

      const calc = sku
        ? previewLinePricing({
            item_id: sku.id,
            brand: sku.brand,
            category: sku.category,
            mrp: Number(sku.mrp ?? 0),
            min_selling_price: sku.min_selling_price,
            gst_rate: Number(sku.gst_rate ?? 18),
            qty,
            party_default_discount_pct: Number(selectedParty?.default_discount_pct ?? 0),
            party_rules: partyRules,
            is_interstate: false,
          })
        : null;

      return {
        key,
        raw,
        sku,
        wasCorrected,
        qty,
        batches,
        activeBatch,
        shadeSplitDanger,
        calc,
      };
    });
  }, [activeDraft, items, skuOverrides, qtyOverrides, batchOverrides, selectedParty, partyRules]);

  const selectedCommRules = useMemo(() => {
    if (!selectedParty) return [];
    const map = getPartyCommissionRulesMap(
      client.template_settings as Record<string, unknown> | null | undefined
    );
    return map[selectedParty.id] || [];
  }, [selectedParty, client.template_settings]);

  const totals = useMemo(() => {
    let taxable = 0;
    let gst = 0;
    let grand = 0;
    let totalCommAmt = 0;
    const fallbackCommPct = selectedParty ? partyCommissionMap[selectedParty.id] || 0 : 0;

    for (const row of parsedItems) {
      if (row.calc) {
        taxable += row.calc.taxable;
        gst += row.calc.tax;
        grand += row.calc.lineTotal;
        if (row.sku) {
          const lineComm = resolveLineCommissionPct({
            item_id: row.sku.id,
            brand: row.sku.brand,
            category: row.sku.category,
            party_commission_rules: selectedCommRules,
            fallback_pct: fallbackCommPct,
          });
          totalCommAmt += (row.calc.taxable * lineComm.pct) / 100;
        }
      }
    }
    const commAmt = Math.round(totalCommAmt * 100) / 100;
    const commPct = taxable > 0 ? Math.round((commAmt / taxable) * 10000) / 100 : 0;
    return {
      taxable: Math.round(taxable * 100) / 100,
      gst: Math.round(gst * 100) / 100,
      grand: Math.round(grand * 100) / 100,
      commPct,
      commAmt,
    };
  }, [parsedItems, selectedParty, partyCommissionMap, selectedCommRules]);

  if (drafts.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-200/80 bg-white p-10 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <MessageSquare className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-base font-bold text-slate-900">WhatsApp AI Inbox is Clear</h3>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
          Forward any buyer message to your company WhatsApp SIM — or paste a sample order right
          now to test AI parsing &amp; slang learning.
        </p>
        <button
          type="button"
          onClick={onOpenPasteModal}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/25"
        >
          <Sparkles className="h-3.5 w-3.5" /> Paste / Test WhatsApp AI Order
        </button>
      </div>
    );
  }

  const correctedCount = parsedItems.filter((r) => r.wasCorrected && r.sku).length;

  const handleApprove = async () => {
    if (!activeDraft || !selectedParty) return;
    const valid = parsedItems.filter((r) => r.sku && r.qty > 0);
    if (valid.length === 0) {
      showToast('Map at least one line item to a SKU above before approving', 'warning');
      return;
    }

    setApproving(true);
    try {
      if (!dupDismissed) {
        const dup = await apiFetch<{ hasDuplicateWarning: boolean }>('/orders/check-duplicate', {
          method: 'POST',
          body: JSON.stringify({
            party_id: selectedParty.id,
            items: valid.map((v) => ({ item_id: v.sku!.id, qty: v.qty })),
          }),
        });
        if (dup.hasDuplicateWarning) {
          setDupWarning(true);
          setApproving(false);
          return;
        }
      }

      // WhatsApp Slang Learner: teach AI any clerk-corrected or low-confidence phrases
      if (teachAiEnabled) {
        const toLearn = valid
          .filter((v) => v.wasCorrected || v.raw.confidence < 0.8)
          .map((v) => ({ item_id: v.sku!.id, phrase: v.raw.raw_text }));
        if (toLearn.length > 0) {
          const learnRes = await apiFetch<{
            ok: boolean;
            learned: Array<{ item_id: string; alias: string }>;
          }>('/whatsapp/learn', {
            method: 'POST',
            body: JSON.stringify({ mappings: toLearn }),
          }).catch(() => null);
          if (learnRes?.learned?.length) {
            showToast(
              `AI learned ${learnRes.learned.length} new slang alias(es): "${learnRes.learned[0].alias}"`,
              'success'
            );
          }
        }
      }

      const backendDocType = effectiveMode === 'challan' ? 'challan' : 'invoice';
      const created = await apiFetch<{ ok: boolean; document: { id: string; total_amount: number } }>(
        '/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            party_id: selectedParty.id,
            doc_type: backendDocType,
            idempotency_key: crypto.randomUUID(),
            wa_draft_id: activeDraft.id,
            items: valid.map((v) => ({
              item_id: v.sku!.id,
              batch_id: v.activeBatch?.id || null,
              shade_code: v.activeBatch?.batch_shade_code || null,
              qty: v.qty,
              uom: v.sku!.base_uom,
            })),
            commissions:
              totals.commPct > 0
                ? [
                    {
                      beneficiary_party_id: selectedParty.id,
                      beneficiary_role: 'buyer',
                      calc_mode: 'pct_taxable',
                      rate_value: totals.commPct,
                    },
                  ]
                : [],
          }),
        }
      );

      const approved = await apiFetch<{
        ok: boolean;
        result: { doc_number: string };
        pdf_url: string | null;
      }>('/orders/approve', {
        method: 'POST',
        body: JSON.stringify({ document_id: created.document.id }),
      });

      await onApproved({
        docNumber: approved.result?.doc_number || 'DC',
        partyName: selectedParty.name,
        totalAmount: totals.grand || created.document.total_amount,
        issueMode: effectiveMode,
        pdfUrl: approved.pdf_url,
        hasHiddenCommission: totals.commAmt > 0,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setApproving(false);
    }
  };

  const approveLabel = !selectedParty
    ? 'Pick Party Above to Approve'
    : approving
      ? 'Approving & Deducting...'
      : effectiveMode === 'both'
        ? 'Approve & Issue DC + GST Bill'
        : effectiveMode === 'invoice'
          ? 'Approve & Issue GST Bill'
          : 'Approve & Issue DC';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Pane: Clickable Draft Cards */}
      <div className="space-y-2.5 lg:col-span-4">
        {drafts.map((d, idx) => {
          const isSelected = activeDraft?.id === d.id;
          const assignedId = draftPartyMap[d.id] || d.party_id;
          const assignedParty = parties.find((p) => p.id === assignedId);
          const draftCode = `DR-${1040 + idx}`;

          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setActiveDraftId(d.id);
                setDupWarning(false);
                setDupDismissed(false);
              }}
              className={`w-full rounded-2xl border p-3.5 text-left transition ${
                isSelected
                  ? 'border-indigo-500 bg-white shadow-[0_4px_20px_rgba(79,70,229,0.1)] ring-2 ring-indigo-500/15'
                  : 'border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0B1221] text-xs font-bold text-white">
                    {getInitials(assignedParty?.name || d.sender_phone)}
                  </div>
                  <div>
                    <p className="tabular-nums text-xs font-bold text-slate-900">{draftCode}</p>
                    <p className="tabular-nums text-[11px] text-slate-400">+{d.sender_phone}</p>
                  </div>
                </div>
                <span className="tabular-nums text-[11px] text-slate-400">
                  {new Date(d.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <p className="mt-2.5 line-clamp-2 rounded-xl bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
                &ldquo;{d.raw_text || 'Forwarded photo order'}&rdquo;
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {assignedParty ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {assignedParty.name}
                  </span>
                ) : (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    Needs Party Pick
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Right Pane: Active Draft Triage Workbench */}
      {activeDraft && (
        <div className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.05)]">
            {dupWarning && !dupDismissed && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>30-Min Duplicate Warning: Same party + item + qty was just billed.</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDupWarning(false)}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={() => setDupDismissed(true)}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white"
                  >
                    Keep Anyway
                  </button>
                </div>
              </div>
            )}

            {/* WhatsApp Source Header */}
            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  <Sparkles className="h-3 w-3" /> AI Parsed WhatsApp Forward
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
                    <Brain className="h-3 w-3" />
                    <input
                      type="checkbox"
                      checked={teachAiEnabled}
                      onChange={(e) => setTeachAiEnabled(e.target.checked)}
                      className="h-3 w-3 rounded"
                    />
                    Auto-Learn Slang{correctedCount > 0 ? ` (${correctedCount})` : ''}
                  </label>
                  <button
                    type="button"
                    disabled={dismissing}
                    onClick={async () => {
                      const supabase = getSupabaseBrowser();
                      if (!supabase || !activeDraft) return;
                      setDismissing(true);
                      const { error } = await supabase
                        .from('whatsapp_drafts')
                        .update({ status: 'rejected' })
                        .eq('id', activeDraft.id)
                        .eq('client_id', client.id);
                      setDismissing(false);
                      if (error) {
                        showToast(error.message, 'error');
                        return;
                      }
                      showToast('WhatsApp draft dismissed', 'warning');
                      if (onDismissed) await onDismissed();
                    }}
                    title="Dismiss draft"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" /> Dismiss
                  </button>
                </div>
              </div>
              <p className="mt-2 text-sm font-medium text-slate-800">
                &ldquo;{activeDraft.raw_text || 'Forwarded order photo'}&rdquo;
              </p>
            </div>

            {/* Mandatory Party Assignment Strip */}
            <div className="border-b border-slate-100 px-5 py-4">
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Mandatory Party Assignment
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={selectedPartyId}
                  onChange={(e) => onSelectParty(activeDraft.id, e.target.value)}
                  className={`flex-1 rounded-2xl border px-3.5 py-2.5 text-sm font-medium transition focus:outline-none ${
                    !selectedPartyId
                      ? 'border-amber-400 bg-amber-50/60 text-amber-950 ring-2 ring-amber-400/25'
                      : 'border-slate-200 bg-white text-slate-900 focus:border-indigo-500'
                  }`}
                >
                  <option value="">-- Pick Buyer Party (Required before Approval) --</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({PARTY_ROLE_LABEL[p.party_type] || p.party_type})
                      {p.default_discount_pct ? ` • ${p.default_discount_pct}% off` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onOpenQuickParty(activeDraft.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Walk-In / Architect
                </button>
              </div>
            </div>

            {/* Inline-Editable Line Items + SKU Mapper for Slang Learning */}
            <div className="divide-y divide-slate-100 px-5">
              {parsedItems.map((row) => {
                const lowConfidence = !row.sku || row.raw.confidence < 0.8;
                return (
                  <div
                    key={row.key}
                    className={`py-4 ${lowConfidence ? '-mx-5 bg-amber-50/50 px-5' : ''}`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <MaterialSwatch category={row.sku?.category || 'laminates'} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-medium text-slate-500">
                              WhatsApp: &ldquo;{row.raw.raw_text}&rdquo;
                            </span>
                            {lowConfidence && (
                              <span className="tabular-nums rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Check AI ({Math.round(row.raw.confidence * 100)}%)
                              </span>
                            )}
                            {row.wasCorrected && teachAiEnabled && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                <Brain className="h-2.5 w-2.5" /> Will learn slang
                              </span>
                            )}
                          </div>

                          {/* SKU Mapper Dropdown */}
                          <select
                            value={row.sku?.id || ''}
                            onChange={(e) =>
                              setSkuOverrides((prev) => ({ ...prev, [row.key]: e.target.value }))
                            }
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          >
                            <option value="">-- Map to Catalog SKU (teaches AI!) --</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.item_name}
                                {pricingEnabled
                                  ? ` (${it.mrp != null ? formatINR(it.mrp) : 'No MRP'})`
                                  : ` (${it.base_uom})`}
                              </option>
                            ))}
                          </select>

                          {pricingEnabled && row.sku && (
                            <p className="tabular-nums mt-1 text-xs text-slate-500">
                              {row.sku.mrp != null ? `MRP ${formatINR(row.sku.mrp)}` : 'MRP not set'}
                              {row.calc ? ` → Net ${formatINR(row.calc.unitRate)}` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-3">
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          value={row.qty}
                          onChange={(e) =>
                            setQtyOverrides((prev) => ({
                              ...prev,
                              [row.key]: Math.max(0.01, Number(e.target.value) || 0.01),
                            }))
                          }
                          className="tabular-nums w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-right text-sm font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                        {pricingEnabled ? (
                          <div className="tabular-nums w-24 text-right text-sm font-extrabold text-slate-900">
                            {row.calc ? formatINR(row.calc.lineTotal) : '—'}
                          </div>
                        ) : (
                          <span className="w-16 text-right text-xs font-semibold text-slate-500">
                            {row.sku?.base_uom || row.raw.uom}
                          </span>
                        )}
                      </div>
                    </div>

                    {row.sku?.track_batch_shade && row.batches.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {row.batches.map((b) => {
                          const isCurrent = row.activeBatch?.id === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() =>
                                setBatchOverrides((prev) => ({ ...prev, [row.key]: b.id }))
                              }
                              className={`tabular-nums rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                                isCurrent
                                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {b.batch_shade_code} • {b.qty_available} avail
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {row.shadeSplitDanger && row.activeBatch && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                        <span className="tabular-nums">
                          Shade-Split Danger: Requested {row.qty}, but {row.activeBatch.batch_shade_code}{' '}
                          only has {row.activeBatch.qty_available} available. Do not mix shades!
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Checkout & 3-Way Issuance Footer */}
            <div className="border-t border-slate-200/80 bg-slate-50/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {pricingEnabled && selectedParty && selectedParty.default_discount_pct > 0 && (
                    <span className="tabular-nums rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      {selectedParty.default_discount_pct}% MRP Discount
                    </span>
                  )}
                  {pricingEnabled && totals.commAmt > 0 && (
                    <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-[#0B1221] px-2.5 py-1 text-xs font-semibold text-amber-300">
                      <Lock className="h-3 w-3" /> Private Comm: {formatINR(totals.commAmt)}
                    </span>
                  )}
                  {!pricingEnabled && (
                    <span className="rounded-full bg-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      Stock &amp; Challan-Only Mode
                    </span>
                  )}
                </div>

                {pricingEnabled ? (
                  <div className="tabular-nums text-right">
                    <p className="text-[11px] text-slate-500">
                      Taxable {formatINR(totals.taxable)} + GST {formatINR(totals.gst)}
                    </p>
                    <p className="text-xl font-extrabold text-slate-900">
                      {formatINR(totals.grand, true)}
                    </p>
                  </div>
                ) : (
                  <div className="tabular-nums text-right">
                    <p className="text-[11px] text-slate-500">Quantity-Only Dispatch</p>
                    <p className="text-base font-extrabold text-slate-900">
                      {parsedItems.filter((r) => r.sku).length} items •{' '}
                      {parsedItems.reduce((sum, r) => sum + (r.sku ? r.qty : 0), 0)} qty
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1">
                  {(
                    [
                      { id: 'challan', label: 'DC Only' },
                      ...(pricingEnabled
                        ? ([
                            { id: 'invoice', label: 'GST Bill' },
                            { id: 'both', label: 'Both (DC + Bill)' },
                          ] as const)
                        : []),
                    ] as const
                  ).map((opt) => {
                    const disabled = dcOnlyLocked && opt.id !== 'challan';
                    const active = effectiveMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setIssueMode(opt.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#0B1221] text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={!selectedParty || approving}
                  onClick={handleApprove}
                  className="rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-3 text-xs font-bold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none"
                >
                  {approveLabel}
                </button>
              </div>

              {einvoiceLocked && pricingEnabled && (
                <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                  Turnover &gt; ₹5 Cr active &amp; buyer has GSTIN — locked to DC Only so Tally
                  raises IRN invoice.
                </p>
              )}
            </div>
          </div>

          {showPdfPreview && (
            <LivePdfPreviewCard
              businessName={client.business_name}
              businessGstin={client.gstin}
              issueMode={effectiveMode}
              partyName={selectedParty?.name || null}
              partyGstin={selectedParty?.gstin}
              showPrices={pricingEnabled && (effectiveMode !== 'challan' || showPricesOnDc)}
              lines={parsedItems
                .filter((r) => r.sku && r.calc)
                .map((r) => ({
                  itemName: r.sku!.item_name,
                  shadeCode: r.activeBatch?.batch_shade_code || null,
                  qty: r.qty,
                  uom: r.sku!.base_uom,
                  unitRate: r.calc!.unitRate,
                  lineTotal: r.calc!.lineTotal,
                }))}
              taxableTotal={totals.taxable}
              gstTotal={totals.gst}
              grandTotal={totals.grand}
            />
          )}
        </div>
      )}
    </div>
  );
}
