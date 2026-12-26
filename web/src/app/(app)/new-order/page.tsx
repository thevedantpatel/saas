'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Plus,
  Minus,
  ArrowRight,
  Lock,
  ShieldAlert,
  AlertTriangle,
  ChevronUp,
  X,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { readFastCache, writeFastCache } from '@/lib/fastCache';
import {
  getPartyCommissionRulesMap,
  previewLinePricing,
  resolveLineCommissionPct,
} from '@/lib/pricing';
import { formatINR } from '@/lib/format';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, Party, PartyPricingRule } from '@/lib/types';
import { MaterialSwatch } from '@/components/ui/MaterialSwatch';
import { QuickPartyDrawer } from '@/components/modals/QuickPartyDrawer';
import { DualPdfShareModal, ShareSheetPayload } from '@/components/orders/DualPdfShareModal';
import { OrderSmartAssist } from '@/components/orders/OrderSmartAssist';

const CATEGORY_LABELS: Record<string, string> = {
  tiles: 'Tiles & Flooring',
  plywood: 'Boards & Ply',
  laminates: 'Laminates',
  panels: 'Panels & Louvers',
  doors: 'Doors & Frames',
  glue: 'Glue & Chem',
  tapes: 'Tapes & Guard',
};

export default function NewOrderPage() {
  const { staff, client, pricingEnabled, showPricesOnDc, refreshShellCounts } = useStaff();
  const { showToast } = useToast();

  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'pending'
  );
  const cachedParties = readFastCache<Party[]>(`parties:${staff.client_id}`);
  const cachedItems = readFastCache<ClientItem[]>(`items:${staff.client_id}`);
  const [parties, setParties] = useState<Party[]>(() => cachedParties || []);
  const [items, setItems] = useState<ClientItem[]>(() => cachedItems || []);
  const [rules, setRules] = useState<PartyPricingRule[]>([]);
  const [loaded, setLoaded] = useState(() => Boolean(cachedParties || cachedItems));

  const [partyId, setPartyId] = useState('');
  const [partyCommissions, setPartyCommissions] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showAllItems, setShowAllItems] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedBatchMap, setSelectedBatchMap] = useState<Record<string, string>>({});
  const [issueMode, setIssueMode] = useState<'challan' | 'invoice' | 'both'>('challan');
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [lineRateOverrides, setLineRateOverrides] = useState<Record<string, string>>({});
  const [lineDiscOverrides, setLineDiscOverrides] = useState<Record<string, string>>({});
  const [freight, setFreight] = useState('');
  const [hamali, setHamali] = useState('');
  const [cutting, setCutting] = useState('');
  const [autoRoundOff, setAutoRoundOff] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [checkoutSheetOpen, setCheckoutSheetOpen] = useState(false);
  const [dupWarning, setDupWarning] = useState(false);
  const [dupPendingApprove, setDupPendingApprove] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareSheetPayload | null>(null);
  const [instantPaid, setInstantPaid] = useState(false);
  const [instantMode, setInstantMode] = useState<'cash' | 'upi'>('cash');
  const [cashAccountId, setCashAccountId] = useState('');
  const [upiAccountId, setUpiAccountId] = useState('');

  const loadMasterData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [{ data: p }, { data: ci }] = await Promise.all([
      supabase
        .from('parties')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('client_items')
        .select('*, item_batches(*)')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('item_name', { ascending: true }),
    ]);
    const nextParties = (p || []) as Party[];
    const nextItems = (ci || []) as ClientItem[];
    setParties(nextParties);
    setItems(nextItems);
    writeFastCache(`parties:${staff.client_id}`, nextParties);
    writeFastCache(`items:${staff.client_id}`, nextItems);
    setLoaded(true);
  }, [staff.client_id]);

  useEffect(() => {
    loadMasterData();
    apiFetch<{ accounts?: Array<{ id: string; account_type: string }> }>('/accounts/summary')
      .then((res) => {
        const list = res.accounts || [];
        const cash = list.find((a) => a.account_type === 'cash');
        const upi = list.find((a) => a.account_type === 'upi') || list.find((a) => a.account_type === 'bank');
        if (cash) setCashAccountId(cash.id);
        if (upi) setUpiAccountId(upi.id);
      })
      .catch(() => {});
  }, [loadMasterData]);

  useEffect(() => {
    const loadRules = async () => {
      if (!partyId) {
        setRules([]);
        return;
      }
      const supabase = getSupabaseBrowser();
      if (!supabase) return;
      const { data } = await supabase
        .from('party_pricing_rules')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('party_id', partyId);
      setRules((data || []) as PartyPricingRule[]);
    };
    loadRules();
  }, [partyId, staff.client_id]);

  const selectedParty = useMemo(
    () => parties.find((p) => p.id === partyId) || null,
    [parties, partyId]
  );

  const einvoiceLocked = Boolean(
    client.einvoice_required && selectedParty?.gstin && selectedParty.gstin.trim().length > 0
  );
  const dcOnlyLocked = !pricingEnabled || einvoiceLocked;
  const effectiveMode: 'challan' | 'invoice' | 'both' = dcOnlyLocked ? 'challan' : issueMode;

  const availableCategories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category.toLowerCase()))),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== 'all' && it.category.toLowerCase() !== categoryFilter) return false;
      if (!q) return true;
      const slangHit = (it.ai_aliases || []).some((a) => a.toLowerCase().includes(q));
      return (
        it.item_name.toLowerCase().includes(q) ||
        (it.brand || '').toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        slangHit
      );
    });
  }, [items, searchQuery, categoryFilter]);

  const visibleItems = useMemo(() => {
    // Always keep items currently in cart visible, plus up to 5 others unless searching or expanded
    const inCart = filteredItems.filter((i) => (cart[i.id] || 0) > 0);
    const others = filteredItems.filter((i) => !(cart[i.id] || 0));
    if (searchQuery.trim() || showAllItems) return [...inCart, ...others];
    return [...inCart, ...others.slice(0, 5)];
  }, [filteredItems, cart, searchQuery, showAllItems]);

  const selectedCommRules = useMemo(() => {
    if (!selectedParty) return [];
    const map = getPartyCommissionRulesMap(
      client.template_settings as Record<string, unknown> | null | undefined
    );
    return map[selectedParty.id] || [];
  }, [selectedParty, client.template_settings]);

  const cartSummary = useMemo(() => {
    const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
    let grandTotal = 0;
    let totalTaxable = 0;
    let totalTax = 0;
    let totalUnits = 0;
    let totalCommAmount = 0;
    const fallbackCommPct = selectedParty ? partyCommissions[selectedParty.id] || 0 : 0;

    for (const [itemId, qty] of entries) {
      const sku = items.find((i) => i.id === itemId);
      if (!sku) continue;
      const ovRate = lineRateOverrides[itemId];
      const ovDisc = lineDiscOverrides[itemId];
      const calc = previewLinePricing({
        item_id: sku.id,
        brand: sku.brand,
        category: sku.category,
        mrp: Number(sku.mrp ?? 0),
        min_selling_price: sku.min_selling_price,
        gst_rate: Number(sku.gst_rate ?? 18),
        qty,
        party_default_discount_pct: Number(selectedParty?.default_discount_pct ?? 0),
        party_rules: rules,
        manual_unit_rate: ovRate && ovRate.trim() !== '' ? Number(ovRate) : null,
        manual_discount_pct: ovDisc && ovDisc.trim() !== '' ? Number(ovDisc) : null,
        is_interstate: false,
        tax_inclusive: taxInclusive,
      });
      grandTotal += calc.lineTotal;
      totalTaxable += calc.taxable;
      totalTax += calc.tax;
      totalUnits += qty;

      const lineComm = resolveLineCommissionPct({
        item_id: sku.id,
        brand: sku.brand,
        category: sku.category,
        party_commission_rules: selectedCommRules,
        fallback_pct: fallbackCommPct,
      });
      totalCommAmount += (calc.taxable * lineComm.pct) / 100;
    }

    const freightNum = Math.max(0, Number(freight) || 0);
    const hamaliNum = Math.max(0, Number(hamali) || 0);
    const cuttingNum = Math.max(0, Number(cutting) || 0);
    const preRound = Math.round((grandTotal + freightNum + hamaliNum + cuttingNum) * 100) / 100;
    const roundOff = autoRoundOff ? Math.round((Math.round(preRound) - preRound) * 100) / 100 : 0;
    const finalTotal = Math.round((preRound + roundOff) * 100) / 100;

    const commAmount = Math.round(totalCommAmount * 100) / 100;
    const commPct =
      totalTaxable > 0 ? Math.round((commAmount / totalTaxable) * 10000) / 100 : 0;

    return {
      lineCount: entries.length,
      totalUnits,
      totalTaxable: Math.round(totalTaxable * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      freightNum,
      hamaliNum,
      cuttingNum,
      roundOff,
      grandTotal: finalTotal,
      commPct,
      commAmount,
    };
  }, [cart, items, selectedParty, rules, partyCommissions, selectedCommRules, taxInclusive, lineRateOverrides, lineDiscOverrides, freight, hamali, cutting, autoRoundOff]);

  const updateCart = (itemId: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[itemId] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const handleSubmitOrder = async (approveNow: boolean, bypassDup = false) => {
    if (!selectedParty || cartSummary.lineCount === 0) return;

    const linePayload = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const sku = items.find((i) => i.id === itemId)!;
        const batches = sku.item_batches || [];
        const pickedId = selectedBatchMap[sku.id];
        const batch =
          (pickedId ? batches.find((b) => b.id === pickedId) : null) ||
          batches.find((b) => Number(b.qty_available) > 0) ||
          batches[0] ||
          null;
        const ovRate = lineRateOverrides[sku.id];
        const ovDisc = lineDiscOverrides[sku.id];
        return {
          item_id: sku.id,
          batch_id: batch?.id || null,
          shade_code: batch?.batch_shade_code || null,
          qty,
          uom: sku.base_uom,
          manual_unit_rate: ovRate && ovRate.trim() !== '' ? Number(ovRate) : null,
          manual_discount_pct: ovDisc && ovDisc.trim() !== '' ? Number(ovDisc) : null,
        };
      });

    setSubmitting(true);
    try {
      if (approveNow && !bypassDup) {
        const dupRes = await apiFetch<{ hasDuplicateWarning: boolean }>('/orders/check-duplicate', {
          method: 'POST',
          body: JSON.stringify({
            party_id: selectedParty.id,
            items: linePayload.map((l) => ({ item_id: l.item_id, qty: l.qty })),
          }),
        });
        if (dupRes.hasDuplicateWarning) {
          setDupWarning(true);
          setDupPendingApprove(approveNow);
          setSubmitting(false);
          return;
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
            idempotency_key: idempotencyKey,
            tax_inclusive: taxInclusive,
            extra_charges: {
              freight: cartSummary.freightNum,
              hamali: cartSummary.hamaliNum,
              cutting: cartSummary.cuttingNum,
              round_off: cartSummary.roundOff,
            },
            items: linePayload,
            commissions:
              cartSummary.commPct > 0
                ? [
                    {
                      beneficiary_party_id: selectedParty.id,
                      beneficiary_role: 'buyer',
                      calc_mode: 'pct_taxable',
                      rate_value: cartSummary.commPct,
                    },
                  ]
                : [],
          }),
        }
      );

      if (approveNow) {
        const chosenAccountId = instantMode === 'cash' ? cashAccountId : upiAccountId || cashAccountId;
        const approved = await apiFetch<{
          ok: boolean;
          result: { doc_number: string };
          pdf_url: string | null;
          instant_cash_voucher?: { voucher_number?: string } | null;
        }>('/orders/approve', {
          method: 'POST',
          body: JSON.stringify({
            document_id: created.document.id,
            ...(instantPaid && chosenAccountId
              ? {
                  instant_cash: {
                    bank_account_id: chosenAccountId,
                    payment_mode: instantMode,
                  },
                }
              : {}),
          }),
        });

        setSharePayload({
          docNumber: approved.result?.doc_number || 'DOC',
          partyName: selectedParty.name,
          totalAmount: pricingEnabled ? cartSummary.grandTotal || created.document.total_amount : 0,
          issueMode: effectiveMode,
          pdfUrl: approved.pdf_url,
          hasHiddenCommission: pricingEnabled && cartSummary.commAmount > 0,
          hidePrice: !pricingEnabled || (effectiveMode === 'challan' && !showPricesOnDc),
        });
        const paidNote = approved.instant_cash_voucher?.voucher_number
          ? ` + Receipt ${approved.instant_cash_voucher.voucher_number}`
          : '';
        showToast(`Issued ${approved.result?.doc_number || 'Order'}${paidNote}`, 'success');
        setInstantPaid(false);
      } else {
        showToast('Saved as Draft (stock not deducted yet) — view in Inbox → Saved Drafts', 'warning');
      }

      setCart({});
      setDupWarning(false);
      setDupPendingApprove(null);
      setIdempotencyKey(crypto.randomUUID());
      void loadMasterData();
      void refreshShellCounts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-8">
      {/* Step 1 — Select Buyer */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Step 1</p>
            <h2 className="text-sm font-semibold text-slate-900">Select Buyer</h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Walk-In / Architect
          </button>
        </div>

        {!loaded ? (
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-9 w-28 animate-pulse rounded-full bg-slate-100" />
            ))}
          </div>
        ) : parties.length === 0 ? (
          <p className="text-xs text-slate-500">
            No parties yet — tap <strong>+ Walk-In / Architect</strong> to create your first buyer.
          </p>
        ) : (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {parties.map((p) => {
              const active = partyId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPartyId(p.id);
                    setDupWarning(false);
                    setDupPendingApprove(null);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-[#C85A32] bg-[#C85A32] text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <span>{p.name}</span>
                  {p.default_discount_pct > 0 && (
                    <span
                      className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {p.default_discount_pct}% off
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 2 — Material Picker */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
        <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A32]">Step 2</p>
            <h2 className="text-sm font-bold text-slate-900">Material Picker</h2>
          </div>
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search brand, SKU, or slang (e.g. "balti")...'
              className="w-full rounded-full border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-4 text-xs focus:border-[#C85A32] focus:bg-white focus:outline-none sm:py-2"
            />
          </div>
        </div>

        <OrderSmartAssist
          categories={Object.keys(cart)
            .filter((id) => cart[id] > 0)
            .map((id) => items.find((i) => i.id === id)?.category || '')
            .filter(Boolean)}
          orderTotal={cartSummary.grandTotal}
          onSearchHint={(hint) => {
            setCategoryFilter('all');
            setSearchQuery(hint);
          }}
        />

        {availableCategories.length > 1 && (
          <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setShowAllItems(false);
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition sm:py-1 ${
                categoryFilter === 'all'
                  ? 'border-[#0B1221] bg-[#0B1221] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              All ({items.length})
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setShowAllItems(false);
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold capitalize transition sm:py-1 ${
                  categoryFilter === cat
                    ? 'border-[#0B1221] bg-[#0B1221] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {CATEGORY_LABELS[cat] || cat}
              </button>
            ))}
          </div>
        )}

        {!loaded ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-100" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-40 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-9 w-16 animate-pulse rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            {items.length > 0 ? (
              <>
                No SKUs match <strong>&ldquo;{searchQuery}&rdquo;</strong>. Try another keyword or
                clear your filter.
              </>
            ) : (
              <>
                No SKUs yet. Add stock in the <strong>Stock &amp; MRP Grid</strong> tab.
              </>
            )}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {visibleItems.map((it) => {
                const batches = it.item_batches || [];
                const avail = batches.reduce((s, b) => s + Number(b.qty_available), 0);
                const activeBatchId =
                  selectedBatchMap[it.id] ||
                  batches.find((b) => Number(b.qty_available) > 0)?.id ||
                  batches[0]?.id ||
                  '';
                const qtyInCart = cart[it.id] || 0;
                const missingMrp = pricingEnabled && it.mrp === null;

                return (
                  <div key={it.id} className="py-3">
                    <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <MaterialSwatch category={it.category} size="sm" />
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-[13px] font-bold leading-snug text-slate-900 sm:text-sm">
                            {it.item_name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                            {pricingEnabled && (
                              <span className="tabular-nums font-semibold text-slate-700">
                                {missingMrp ? 'MRP Missing' : `MRP ${formatINR(it.mrp)}`}
                              </span>
                            )}
                            <span
                              className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                avail > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {avail} {it.base_uom}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {missingMrp ? (
                          <Link
                            href="/stock?filter=missing_mrp"
                            className="inline-flex h-9 items-center rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800"
                          >
                            Set MRP
                          </Link>
                        ) : qtyInCart === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateCart(it.id, 1)}
                            className="inline-flex h-9 items-center whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-900 shadow-sm transition hover:border-[#C85A32] hover:text-[#C85A32] active:scale-[0.97]"
                          >
                            + Add
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1 rounded-xl border border-[#F2D5C8] bg-[#FBF1EC] p-1">
                            <button
                              type="button"
                              onClick={() => updateCart(it.id, -1)}
                              aria-label="Decrease quantity"
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm active:scale-95"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={qtyInCart}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setCart((prev) => {
                                  if (val === 0) {
                                    const copy = { ...prev };
                                    delete copy[it.id];
                                    return copy;
                                  }
                                  return { ...prev, [it.id]: val };
                                });
                              }}
                              aria-label="Quantity"
                              className="tabular-nums h-8 w-14 rounded-lg border border-[#F2D5C8] bg-white px-1 text-center text-xs font-extrabold text-[#111827] focus:border-[#C85A32] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateCart(it.id, 1)}
                              aria-label="Increase quantity"
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C85A32] text-white shadow-sm active:scale-95"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {pricingEnabled && qtyInCart > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 pl-11 text-[11px]">
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2 py-1 text-slate-600">
                          <span>Rate ₹</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="Auto"
                            value={lineRateOverrides[it.id] || ''}
                            onChange={(e) =>
                              setLineRateOverrides((prev) => ({ ...prev, [it.id]: e.target.value }))
                            }
                            className="w-16 bg-transparent font-bold text-[#111827] focus:outline-none"
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2 py-1 text-slate-600">
                          <span>Disc %</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="any"
                            placeholder="Auto"
                            value={lineDiscOverrides[it.id] || ''}
                            onChange={(e) =>
                              setLineDiscOverrides((prev) => ({ ...prev, [it.id]: e.target.value }))
                            }
                            className="w-12 bg-transparent font-bold text-[#111827] focus:outline-none"
                          />
                        </label>
                      </div>
                    )}

                    {it.track_batch_shade && batches.length > 1 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 pl-11">
                        {batches.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              setSelectedBatchMap((prev) => ({ ...prev, [it.id]: b.id }))
                            }
                            className={`tabular-nums rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition ${
                              activeBatchId === b.id
                                ? 'border-[#C85A32] bg-[#FBF1EC] text-[#C85A32]'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {b.batch_shade_code} • {b.qty_available} avail
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!searchQuery.trim() && (filteredItems.length > visibleItems.length || showAllItems) && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  Showing {visibleItems.length} of {filteredItems.length} SKUs
                </span>
                {showAllItems ? (
                  <button
                    type="button"
                    onClick={() => setShowAllItems(false)}
                    className="font-semibold text-[#C85A32] hover:text-[#9A3F1F]"
                  >
                    Show less
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAllItems(true)}
                    className="font-semibold text-[#C85A32] hover:text-[#9A3F1F]"
                  >
                    Show all ({filteredItems.length})
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Step 3A — Compact Mobile/Tablet Checkout Bar (leaves full screen for picking materials) */}
      <div className="sticky bottom-[80px] z-20 lg:hidden">
        <button
          type="button"
          onClick={() => setCheckoutSheetOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-slate-900 shadow-lg shadow-slate-900/10 active:scale-[0.99]"
        >
          <div className="min-w-0">
            <p className="tabular-nums truncate text-[11px] font-medium text-slate-500">
              {cartSummary.lineCount} {cartSummary.lineCount === 1 ? 'item' : 'items'}
              {selectedParty ? ` · ${selectedParty.name}` : ' · Pick a buyer'}
            </p>
            <p className="tabular-nums text-base font-bold tracking-tight text-slate-900">
              {pricingEnabled
                ? formatINR(cartSummary.grandTotal, true)
                : `${cartSummary.totalUnits} ${cartSummary.totalUnits === 1 ? 'unit' : 'units'} · A5 DC`}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#C85A32] px-3.5 py-2.5 text-xs font-semibold text-white">
            Review &amp; Issue
            <ChevronUp className="h-4 w-4" />
          </span>
        </button>
      </div>

      {/* Mobile/Tablet Slide-Up Checkout Sheet */}
      {(checkoutSheetOpen || dupWarning) && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/35 backdrop-blur-sm lg:hidden"
          onClick={() => {
            if (!dupWarning) setCheckoutSheetOpen(false);
          }}
        >
          <div
            className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border-t border-white/10 bg-[#0B1221] px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#F2D5C8]">
                  Step 3 • Checkout
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-slate-400">
                  {cartSummary.lineCount} {cartSummary.lineCount === 1 ? 'item' : 'items'} (
                  {cartSummary.totalUnits} {cartSummary.totalUnits === 1 ? 'unit' : 'units'})
                  {selectedParty
                    ? pricingEnabled
                      ? ` • ${selectedParty.name} (${selectedParty.default_discount_pct}% disc)`
                      : ` • ${selectedParty.name}`
                    : ' • Pick a buyer above'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutSheetOpen(false)}
                aria-label="Close checkout sheet"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pricingEnabled ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/10 p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setTaxInclusive(true)}
                    className={`rounded-lg py-1.5 transition ${
                      taxInclusive ? 'bg-[#C85A32] text-white' : 'text-slate-300'
                    }`}
                  >
                    Rates include GST
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxInclusive(false)}
                    className={`rounded-lg py-1.5 transition ${
                      !taxInclusive ? 'bg-[#C85A32] text-white' : 'text-slate-300'
                    }`}
                  >
                    + GST Extra
                  </button>
                </div>
                <div className="space-y-1 rounded-xl bg-white/5 px-3 py-2 text-xs text-slate-300 tabular-nums">
                  <div className="flex justify-between">
                    <span>Taxable Value</span>
                    <span>{formatINR(cartSummary.totalTaxable, true)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>CGST + SGST</span>
                    <span>{formatINR(cartSummary.totalTax, true)}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-1 text-base font-extrabold text-white">
                    <span>Total</span>
                    <span>{formatINR(cartSummary.grandTotal, true)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="tabular-nums text-2xl font-extrabold tracking-tight text-white">
                {`${cartSummary.totalUnits} ${cartSummary.totalUnits === 1 ? 'unit' : 'units'} (DC Only)`}
              </p>
            )}

            {pricingEnabled && cartSummary.commAmount > 0 && (
              <p className="tabular-nums mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                <Lock className="h-3 w-3" /> Hidden referral commission:{' '}
                {formatINR(cartSummary.commAmount)} (off-bill)
              </p>
            )}
            {pricingEnabled && einvoiceLocked && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-300">
                <ShieldAlert className="h-3.5 w-3.5" /> &gt;₹5 Cr B2B lock active (DC Only)
              </p>
            )}

            {dupWarning && (
              <div className="mt-3 rounded-2xl border border-amber-300/40 bg-amber-500/15 p-3 text-xs text-amber-200">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>Same party, item &amp; qty was billed in the last 30 mins.</span>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDupWarning(false);
                      setDupPendingApprove(null);
                    }}
                    className="flex-1 rounded-xl border border-white/20 bg-white/10 py-2 font-semibold text-white"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const approve = dupPendingApprove ?? true;
                      setDupWarning(false);
                      setDupPendingApprove(null);
                      setCheckoutSheetOpen(false);
                      handleSubmitOrder(approve, true);
                    }}
                    className="flex-1 rounded-xl bg-amber-500 py-2 font-bold text-slate-950"
                  >
                    Keep &amp; Issue
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4 space-y-2.5">
              {pricingEnabled && (
                <select
                  value={effectiveMode}
                  onChange={(e) => setIssueMode(e.target.value as 'challan' | 'invoice' | 'both')}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3.5 py-3 text-xs font-semibold text-white focus:outline-none"
                >
                  <option value="challan" className="text-slate-900">
                    DC Only
                  </option>
                  <option value="invoice" disabled={dcOnlyLocked} className="text-slate-900">
                    GST Bill Only {einvoiceLocked ? '(Blocked >₹5Cr)' : ''}
                  </option>
                  <option value="both" disabled={dcOnlyLocked} className="text-slate-900">
                    Both (DC + GST Bill)
                  </option>
                </select>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={submitting || !selectedParty || cartSummary.lineCount === 0}
                  onClick={() => {
                    setCheckoutSheetOpen(false);
                    handleSubmitOrder(false);
                  }}
                  className="rounded-2xl border border-white/15 bg-white/10 py-3 text-xs font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={submitting || !selectedParty || cartSummary.lineCount === 0}
                  onClick={() => {
                    setCheckoutSheetOpen(false);
                    handleSubmitOrder(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#C85A32] py-3 text-sm font-bold text-white shadow-md shadow-[#C85A32]/20 transition disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {submitting ? 'Issuing...' : pricingEnabled ? 'Issue Order' : 'Issue Challan'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      </div>

      {/* Step 3B — Desktop Sticky Calm White Order Slip (Right Column) */}
      <aside className="hidden lg:sticky lg:top-24 lg:col-span-4 lg:block">
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Order Summary
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {selectedParty ? selectedParty.name : 'No buyer selected yet'}
            </p>
            <p className="tabular-nums text-xs text-slate-500">
              {cartSummary.lineCount} {cartSummary.lineCount === 1 ? 'item' : 'items'} ·{' '}
              {cartSummary.totalUnits} {cartSummary.totalUnits === 1 ? 'unit' : 'units'}
              {selectedParty && pricingEnabled && selectedParty.default_discount_pct > 0
                ? ` · ${selectedParty.default_discount_pct}% disc`
                : ''}
            </p>
          </div>

          {/* Selected items mini-list */}
          {Object.keys(cart).length > 0 ? (
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto border-y border-slate-100 py-1">
              {Object.entries(cart).map(([id, qty]) => {
                const it = items.find((x) => x.id === id);
                if (!it || qty <= 0) return null;
                return (
                  <div key={id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <span className="truncate font-medium text-slate-700">{it.item_name}</span>
                    <span className="tabular-nums shrink-0 font-semibold text-slate-900">
                      {qty} {it.base_uom}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3 py-6 text-center text-xs text-slate-400">
              Add materials from the list to build your order
            </div>
          )}

          <div>
            {pricingEnabled ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setTaxInclusive(true)}
                    className={`rounded-lg py-1.5 transition ${
                      taxInclusive
                        ? 'bg-[#111827] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rates incl. GST
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxInclusive(false)}
                    className={`rounded-lg py-1.5 transition ${
                      !taxInclusive
                        ? 'bg-[#111827] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    + GST Extra
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                  <label className="rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2 py-1">
                    <span className="block text-slate-500">Freight ₹</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={freight}
                      onChange={(e) => setFreight(e.target.value)}
                      className="w-full bg-transparent font-bold text-[#111827] focus:outline-none"
                    />
                  </label>
                  <label className="rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2 py-1">
                    <span className="block text-slate-500">Hamali ₹</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={hamali}
                      onChange={(e) => setHamali(e.target.value)}
                      className="w-full bg-transparent font-bold text-[#111827] focus:outline-none"
                    />
                  </label>
                  <label className="rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2 py-1">
                    <span className="block text-slate-500">Cutting ₹</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={cutting}
                      onChange={(e) => setCutting(e.target.value)}
                      className="w-full bg-transparent font-bold text-[#111827] focus:outline-none"
                    />
                  </label>
                </div>
                <div className="space-y-1 text-xs text-slate-600 tabular-nums">
                  <div className="flex justify-between">
                    <span>Taxable Value</span>
                    <span className="font-medium text-slate-800">
                      {formatINR(cartSummary.totalTaxable, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>CGST + SGST</span>
                    <span className="font-medium text-slate-800">
                      {formatINR(cartSummary.totalTax, true)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-500">
                      <input
                        type="checkbox"
                        checked={autoRoundOff}
                        onChange={(e) => setAutoRoundOff(e.target.checked)}
                        className="accent-[#C85A32]"
                      />
                      Auto Round-off
                    </label>
                    <span>{cartSummary.roundOff >= 0 ? `+${cartSummary.roundOff.toFixed(2)}` : cartSummary.roundOff.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-1.5 text-lg font-bold tracking-tight text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatINR(cartSummary.grandTotal, true)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="tabular-nums text-xl font-bold tracking-tight text-slate-900">
                {`${cartSummary.totalUnits} ${cartSummary.totalUnits === 1 ? 'unit' : 'units'} · 2-Copy A4 DC`}
              </p>
            )}
            {pricingEnabled && cartSummary.commAmount > 0 && (
              <p className="tabular-nums mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                <Lock className="h-3 w-3" /> Off-bill commission: {formatINR(cartSummary.commAmount)}
              </p>
            )}
            {pricingEnabled && einvoiceLocked && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-700">
                <ShieldAlert className="h-3.5 w-3.5" /> &gt;₹5 Cr B2B lock active (DC Only)
              </p>
            )}
          </div>

          {dupWarning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>Same party, item &amp; qty was billed in the last 30 mins.</span>
              </div>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDupWarning(false);
                    setDupPendingApprove(null);
                  }}
                  className="flex-1 rounded-lg border border-amber-300 bg-white py-1.5 font-semibold text-amber-800"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const approve = dupPendingApprove ?? true;
                    setDupWarning(false);
                    setDupPendingApprove(null);
                    handleSubmitOrder(approve, true);
                  }}
                  className="flex-1 rounded-lg bg-amber-600 py-1.5 font-semibold text-white"
                >
                  Keep &amp; Issue
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            {pricingEnabled && (
              <select
                value={effectiveMode}
                onChange={(e) => setIssueMode(e.target.value as 'challan' | 'invoice' | 'both')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-[#C85A32] focus:bg-white focus:outline-none"
              >
                <option value="challan">DC Only (A5)</option>
                <option value="invoice" disabled={dcOnlyLocked}>
                  GST Bill Only {einvoiceLocked ? '(Blocked >₹5Cr)' : ''}
                </option>
                <option value="both" disabled={dcOnlyLocked}>
                  Both (DC + GST Bill)
                </option>
              </select>
            )}

            {pricingEnabled && (cashAccountId || upiAccountId) && (
              <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-3 py-2 space-y-2">
                <label className="flex items-center justify-between text-xs font-semibold text-[#111827] cursor-pointer">
                  <span>Paid Cash / UPI Now</span>
                  <input
                    type="checkbox"
                    checked={instantPaid}
                    onChange={(e) => setInstantPaid(e.target.checked)}
                    className="h-4 w-4 accent-[#C85A32]"
                  />
                </label>
                {instantPaid && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['cash', 'upi'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setInstantMode(m)}
                        className={`rounded-lg py-1 text-[11px] font-bold uppercase border ${
                          instantMode === m
                            ? 'bg-[#C85A32] text-white border-[#C85A32]'
                            : 'bg-white text-slate-600 border-[#E7E4DC]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || !selectedParty || cartSummary.lineCount === 0}
              onClick={() => handleSubmitOrder(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C85A32] py-3 text-sm font-semibold text-white transition hover:bg-[#B24D28] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {submitting ? 'Issuing...' : pricingEnabled ? 'Issue & Print Order' : 'Issue & Print DC (A5)'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={submitting || !selectedParty || cartSummary.lineCount === 0}
              onClick={() => handleSubmitOrder(false)}
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save as Draft
            </button>
          </div>
        </div>
      </aside>

      <QuickPartyDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(party, meta) => {
          setParties((prev) => [party, ...prev]);
          setPartyId(party.id);
          if (meta && meta.commissionPct > 0) {
            setPartyCommissions((prev) => ({ ...prev, [party.id]: meta.commissionPct }));
          }
        }}
      />

      <DualPdfShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  );
}
