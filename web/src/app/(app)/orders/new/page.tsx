'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Plus, Trash2, ShieldAlert } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { previewLinePricing } from '@/lib/pricing';
import { useStaff } from '@/components/AuthGate';
import { ClientItem, Party, PartyPricingRule } from '@/lib/types';
import { QuickPartyDrawer } from '@/components/QuickPartyDrawer';

interface OrderLineDraft {
  key: string;
  item_id: string;
  batch_id: string;
  qty: number;
  manual_discount_pct: string;
}

export default function NewOrderPage() {
  const router = useRouter();
  const { staff, client } = useStaff();

  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'pending'
  );
  const [parties, setParties] = useState<Party[]>([]);
  const [items, setItems] = useState<ClientItem[]>([]);
  const [rules, setRules] = useState<PartyPricingRule[]>([]);

  const [partyId, setPartyId] = useState('');
  const [referrerId, setReferrerId] = useState('');
  const [docType, setDocType] = useState<'challan' | 'invoice'>('challan');
  const [lines, setLines] = useState<OrderLineDraft[]>([
    { key: 'l1', item_id: '', batch_id: '', qty: 1, manual_discount_pct: '' },
  ]);

  // Hidden walk-in / architect / carpenter commission state
  const [enableCommission, setEnableCommission] = useState(false);
  const [commBeneficiaryRole, setCommBeneficiaryRole] = useState<'referrer' | 'buyer'>('referrer');
  const [commMode, setCommMode] = useState<'pct_taxable' | 'flat_per_uom'>('pct_taxable');
  const [commRate, setCommRate] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dupWarning, setDupWarning] = useState(false);
  const [dupConfirmed, setDupConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMasterData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [{ data: p }, { data: ci }] = await Promise.all([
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
        .eq('is_active', true)
        .order('item_name', { ascending: true }),
    ]);
    setParties((p || []) as Party[]);
    setItems((ci || []) as ClientItem[]);
  }, [staff.client_id]);

  useEffect(() => {
    loadMasterData();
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

  const selectedParty = useMemo(() => parties.find((p) => p.id === partyId) || null, [parties, partyId]);
  const einvoiceBlocked = Boolean(
    client.einvoice_required &&
      docType === 'invoice' &&
      selectedParty?.gstin &&
      selectedParty.gstin.trim().length > 0
  );

  const isInterstate = Boolean(
    selectedParty?.state &&
      client.state &&
      selectedParty.state.trim().toLowerCase() !== client.state.trim().toLowerCase()
  );

  const computedSummary = useMemo(() => {
    let grandTotal = 0;
    let totalTaxable = 0;
    let totalQty = 0;
    let hasMspViolation = false;

    const linePreviews = lines.map((line) => {
      const sku = items.find((i) => i.id === line.item_id);
      if (!sku) return null;
      const calc = previewLinePricing({
        item_id: sku.id,
        brand: sku.brand,
        category: sku.category,
        mrp: Number(sku.mrp ?? 0),
        min_selling_price: sku.min_selling_price,
        gst_rate: Number(sku.gst_rate ?? 18),
        qty: line.qty,
        party_default_discount_pct: Number(selectedParty?.default_discount_pct ?? 0),
        party_rules: rules,
        manual_discount_pct: line.manual_discount_pct !== '' ? Number(line.manual_discount_pct) : null,
        is_interstate: isInterstate,
      });
      grandTotal += calc.lineTotal;
      totalTaxable += calc.taxable;
      totalQty += line.qty;
      if (calc.mspViolation) hasMspViolation = true;
      return calc;
    });

    const commVal = Number(commRate) || 0;
    const estCommission = enableCommission
      ? commMode === 'pct_taxable'
        ? Math.round(((totalTaxable * commVal) / 100) * 100) / 100
        : Math.round(totalQty * commVal * 100) / 100
      : 0;

    return {
      linePreviews,
      grandTotal: Math.round(grandTotal * 100) / 100,
      hasMspViolation,
      estCommission,
    };
  }, [lines, items, selectedParty, rules, isInterstate, enableCommission, commMode, commRate]);

  const validLines = lines.filter((l) => l.item_id && l.qty > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyId || validLines.length === 0 || einvoiceBlocked) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      // Layer 2: 30-min Soft Duplicate Warning
      if (!dupConfirmed) {
        const dupRes = await apiFetch<{ hasDuplicateWarning: boolean }>('/orders/check-duplicate', {
          method: 'POST',
          body: JSON.stringify({
            party_id: partyId,
            items: validLines.map((l) => ({ item_id: l.item_id, qty: l.qty })),
          }),
        });
        if (dupRes.hasDuplicateWarning) {
          setDupWarning(true);
          setSubmitting(false);
          return;
        }
      }

      const commissions = [];
      if (enableCommission && Number(commRate) > 0) {
        const benId = commBeneficiaryRole === 'referrer' && referrerId ? referrerId : partyId;
        commissions.push({
          beneficiary_party_id: benId,
          beneficiary_role: commBeneficiaryRole,
          calc_mode: commMode,
          rate_value: Number(commRate),
        });
      }

      const created = await apiFetch<{ ok: boolean; document: { id: string } }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          party_id: partyId,
          referrer_party_id: referrerId || null,
          doc_type: docType,
          idempotency_key: idempotencyKey,
          items: validLines.map((l) => {
            const sku = items.find((i) => i.id === l.item_id)!;
            const batch = (sku.item_batches || []).find((b) => b.id === l.batch_id);
            return {
              item_id: sku.id,
              batch_id: batch?.id || null,
              shade_code: batch?.batch_shade_code || null,
              qty: l.qty,
              uom: sku.base_uom,
              manual_discount_pct: l.manual_discount_pct !== '' ? Number(l.manual_discount_pct) : null,
            };
          }),
          commissions,
        }),
      });

      await apiFetch('/orders/approve', {
        method: 'POST',
        body: JSON.stringify({ document_id: created.document.id }),
      });

      setIdempotencyKey(crypto.randomUUID());
      router.push('/orders');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create & approve order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">New Direct Order</h2>
        <p className="text-xs text-slate-500">
          Live MRP Pricing Waterfall, Hidden Commissions &amp; Atomic Stock Deduction.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{errorMsg}</div>
      )}

      {dupWarning && !dupConfirmed && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Possible Duplicate Order (Last 30 mins)</span>
          </div>
          <p>Same party, item, and quantity were already billed within 30 minutes.</p>
          <button
            type="button"
            onClick={() => setDupConfirmed(true)}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white"
          >
            Confirm — Create Anyway
          </button>
        </div>
      )}

      {/* Step 1: Party & Referrer */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">1. Buyer Party (Mandatory)</label>
          <div className="flex gap-2">
            <select
              required
              value={partyId}
              onChange={(e) => {
                setPartyId(e.target.value);
                setDupWarning(false);
                setDupConfirmed(false);
              }}
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              <option value="">-- Select Party --</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.party_type}){p.default_discount_pct ? ` • ${p.default_discount_pct}%` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700"
            >
              + Quick
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Referrer (Architect / Carpenter — optional)
          </label>
          <select
            value={referrerId}
            onChange={(e) => setReferrerId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          >
            <option value="">-- None --</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.party_type})
              </option>
            ))}
          </select>
        </div>

        {/* Step 2: Doc Type */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">2. Document Type</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDocType('challan')}
              className={`rounded-lg border py-2 text-xs font-medium ${
                docType === 'challan'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              Delivery Challan
            </button>
            <button
              type="button"
              onClick={() => setDocType('invoice')}
              className={`rounded-lg border py-2 text-xs font-medium ${
                docType === 'invoice'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              GST Invoice (&le;₹5 Cr)
            </button>
          </div>
          {einvoiceBlocked && (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-rose-50 p-2 text-[11px] text-rose-700">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Over-₹5 Cr E-Invoice Safeguard: Buyer has GSTIN ({selectedParty?.gstin}). Switch to{' '}
                <strong>Delivery Challan</strong> so Tally raises the IRN invoice.
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Step 3: Line Items */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-700">3. Items &amp; Shade Lock</label>
          <button
            type="button"
            onClick={() =>
              setLines((prev) => [
                ...prev,
                { key: `l${Date.now()}`, item_id: '', batch_id: '', qty: 1, manual_discount_pct: '' },
              ])
            }
            className="flex items-center gap-1 text-xs font-medium text-slate-900"
          >
            <Plus className="h-3.5 w-3.5" /> Add Line
          </button>
        </div>

        {lines.map((line, idx) => {
          const sku = items.find((i) => i.id === line.item_id);
          const calc = computedSummary.linePreviews[idx];
          return (
            <div key={line.key} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <div className="flex gap-1.5">
                <select
                  required
                  value={line.item_id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const nextSku = items.find((i) => i.id === nextId);
                    const firstBatch = nextSku?.item_batches?.[0]?.id || '';
                    setLines((prev) =>
                      prev.map((l) =>
                        l.key === line.key ? { ...l, item_id: nextId, batch_id: firstBatch } : l
                      )
                    );
                  }}
                  className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                >
                  <option value="">-- Pick SKU --</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.item_name} (MRP ₹{i.mrp ?? 0})
                    </option>
                  ))}
                </select>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {sku && (sku.item_batches?.length || 0) > 0 && (
                <select
                  value={line.batch_id}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l) => (l.key === line.key ? { ...l, batch_id: e.target.value } : l))
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs"
                >
                  {(sku.item_batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      Shade/Batch: {b.batch_shade_code} (Avail: {b.qty_available} {sku.base_uom})
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={line.qty}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l) => (l.key === line.key ? { ...l, qty: Number(e.target.value) } : l))
                    )
                  }
                  placeholder="Qty"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={line.manual_discount_pct}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l) =>
                        l.key === line.key ? { ...l, manual_discount_pct: e.target.value } : l
                      )
                    )
                  }
                  placeholder="Override Disc %"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>

              {calc && (
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span>
                    Rate: <strong>₹{calc.unitRate}</strong> ({calc.discountPct}% via {calc.source})
                  </span>
                  <span className="font-semibold text-slate-900">₹{calc.lineTotal}</span>
                </div>
              )}
              {calc?.mspViolation && (
                <p className="text-[11px] font-medium text-rose-600">
                  Below MSP floor (₹{sku?.min_selling_price}) — approval will be blocked!
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Hidden Walk-In / Architect / Carpenter Commission */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Hidden Commission (Off-Bill Ledger)</span>
          <input
            type="checkbox"
            checked={enableCommission}
            onChange={(e) => setEnableCommission(e.target.checked)}
            className="rounded"
          />
        </label>
        {enableCommission && (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={commBeneficiaryRole}
                onChange={(e) => setCommBeneficiaryRole(e.target.value as 'referrer' | 'buyer')}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              >
                <option value="referrer">Pay Referrer</option>
                <option value="buyer">Pay Buyer</option>
              </select>
              <select
                value={commMode}
                onChange={(e) => setCommMode(e.target.value as 'pct_taxable' | 'flat_per_uom')}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              >
                <option value="pct_taxable">% of Taxable</option>
                <option value="flat_per_uom">Flat ₹ / UOM</option>
              </select>
            </div>
            <input
              type="number"
              min={0}
              step="0.5"
              value={commRate}
              onChange={(e) => setCommRate(e.target.value)}
              placeholder={commMode === 'pct_taxable' ? 'Commission % (e.g. 3)' : 'Flat ₹ per UOM'}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <p className="text-[11px] text-slate-500">
              Hidden ledger accrual: <strong>₹{computedSummary.estCommission.toFixed(2)}</strong>{' '}
              (never printed on customer bill)
            </p>
          </div>
        )}
      </div>

      {/* Grand Total & Submit */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600">Grand Total (incl. GST)</span>
          <span className="text-lg font-bold text-slate-900">
            ₹{computedSummary.grandTotal.toFixed(2)}
          </span>
        </div>
        <button
          type="submit"
          disabled={
            submitting ||
            !partyId ||
            validLines.length === 0 ||
            einvoiceBlocked ||
            computedSummary.hasMspViolation
          }
          className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {submitting ? 'Approving & Deducting Stock...' : 'Approve, Deduct Stock & Generate PDF'}
        </button>
      </div>

      <QuickPartyDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(party) => {
          setParties((prev) => [party, ...prev]);
          setPartyId(party.id);
        }}
      />
    </form>
  );
}
