'use client';

import { useEffect, useMemo, useState } from 'react';
import { Lock, Percent, Plus, Trash2, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, Party, PartyPricingRule } from '@/lib/types';
import {
  getPartyCommissionRulesMap,
  PartyCommissionRule,
} from '@/lib/pricing';

interface PartyRatesModalProps {
  party: Party | null;
  items: ClientItem[];
  onClose: () => void;
  onUpdated?: () => void;
}

const CORE_CATEGORIES = [
  'plywood',
  'laminates',
  'tiles',
  'panels',
  'doors',
  'glue',
  'tapes',
];

export function PartyRatesModal({ party, items, onClose, onUpdated }: PartyRatesModalProps) {
  const { staff, client, refreshProfile } = useStaff();
  const { showToast } = useToast();

  // Default to Commissions tab for architects/carpenters/contractors, Discounts tab for dealers/customers
  const [tab, setTab] = useState<'discounts' | 'commissions'>('discounts');
  const [loading, setLoading] = useState(false);

  // Discount rules (stored in party_pricing_rules)
  const [discountRules, setDiscountRules] = useState<PartyPricingRule[]>([]);
  const [discScope, setDiscScope] = useState<'category' | 'brand' | 'item'>('category');
  const [discTarget, setDiscTarget] = useState('');
  const [discPct, setDiscPct] = useState('');
  const [savingDisc, setSavingDisc] = useState(false);

  // Commission rules (stored in clients.template_settings.party_commission_rules)
  const [commRules, setCommRules] = useState<PartyCommissionRule[]>([]);
  const [commScope, setCommScope] = useState<'default' | 'category' | 'brand' | 'item'>('category');
  const [commTarget, setCommTarget] = useState('');
  const [commPct, setCommPct] = useState('');
  const [savingComm, setSavingComm] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>(CORE_CATEGORIES);
    for (const it of items) {
      if (it.category?.trim()) set.add(it.category.trim().toLowerCase());
    }
    return Array.from(set).sort();
  }, [items]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) {
      if (it.brand?.trim()) set.add(it.brand.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const itemById = useMemo(() => {
    const map = new Map<string, ClientItem>();
    for (const it of items) map.set(it.id, it);
    return map;
  }, [items]);

  useEffect(() => {
    if (!party) return;
    const preferComm =
      party.party_type === 'architect' ||
      party.party_type === 'carpenter' ||
      party.party_type === 'contractor';
    setTab(preferComm ? 'commissions' : 'discounts');
    setDiscScope('category');
    setDiscTarget(categories[0] || 'plywood');
    setDiscPct('');
    setCommScope('category');
    setCommTarget(categories[0] || 'plywood');
    setCommPct('');

    // Load commission rules from client.template_settings
    const commMap = getPartyCommissionRulesMap(
      client.template_settings as Record<string, unknown> | null | undefined
    );
    setCommRules(commMap[party.id] || []);

    // Load discount rules from party_pricing_rules
    const loadDiscounts = async () => {
      const supabase = getSupabaseBrowser();
      if (!supabase) return;
      setLoading(true);
      const { data } = await supabase
        .from('party_pricing_rules')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('party_id', party.id)
        .order('created_at', { ascending: false });
      setDiscountRules((data || []) as PartyPricingRule[]);
      setLoading(false);
    };
    void loadDiscounts();
  }, [party, staff.client_id, client.template_settings, categories]);

  // Reset target dropdown when scope changes
  useEffect(() => {
    if (discScope === 'category') setDiscTarget(categories[0] || 'plywood');
    else if (discScope === 'brand') setDiscTarget(brands[0] || '');
    else setDiscTarget(items[0]?.id || '');
  }, [discScope, categories, brands, items]);

  useEffect(() => {
    if (commScope === 'category') setCommTarget(categories[0] || 'plywood');
    else if (commScope === 'brand') setCommTarget(brands[0] || '');
    else if (commScope === 'item') setCommTarget(items[0]?.id || '');
    else setCommTarget('');
  }, [commScope, categories, brands, items]);

  if (!party) return null;

  const handleAddDiscountRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Number(discPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      showToast('Enter a valid discount % (0–100)', 'warning');
      return;
    }
    if (!discTarget) {
      showToast(`Select a ${discScope} first`, 'warning');
      return;
    }
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    setSavingDisc(true);
    // Remove any existing rule for the exact same scope + target so updates are clean
    const duplicate = discountRules.find(
      (r) =>
        r.scope_type === discScope &&
        ((discScope === 'category' && r.category?.toLowerCase() === discTarget.toLowerCase()) ||
          (discScope === 'brand' && r.brand?.toLowerCase() === discTarget.toLowerCase()) ||
          (discScope === 'item' && r.item_id === discTarget))
    );
    if (duplicate) {
      await supabase
        .from('party_pricing_rules')
        .delete()
        .eq('id', duplicate.id)
        .eq('client_id', staff.client_id);
    }

    const { data, error } = await supabase
      .from('party_pricing_rules')
      .insert({
        client_id: staff.client_id,
        party_id: party.id,
        scope_type: discScope,
        category: discScope === 'category' ? discTarget : null,
        brand: discScope === 'brand' ? discTarget : null,
        item_id: discScope === 'item' ? discTarget : null,
        discount_pct: pct,
      })
      .select('*')
      .single();

    setSavingDisc(false);
    if (error || !data) {
      showToast(error?.message || 'Could not save discount rule', 'error');
      return;
    }

    setDiscountRules((prev) => [
      data as PartyPricingRule,
      ...prev.filter((r) => r.id !== duplicate?.id),
    ]);
    setDiscPct('');
    showToast('Discount rule saved', 'success');
    onUpdated?.();
  };

  const handleDeleteDiscountRule = async (ruleId: string) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { error } = await supabase
      .from('party_pricing_rules')
      .delete()
      .eq('id', ruleId)
      .eq('client_id', staff.client_id);
    if (error) {
      showToast(error.message || 'Could not delete rule', 'error');
      return;
    }
    setDiscountRules((prev) => prev.filter((r) => r.id !== ruleId));
    showToast('Rule removed', 'success');
    onUpdated?.();
  };

  const persistCommRules = async (nextRules: PartyCommissionRule[]) => {
    setSavingComm(true);
    try {
      await apiFetch('/settings/party-commissions', {
        method: 'PUT',
        body: JSON.stringify({
          party_id: party.id,
          rules: nextRules,
        }),
      });
      setCommRules(nextRules);
      await refreshProfile();
      onUpdated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save commission rule', 'error');
    } finally {
      setSavingComm(false);
    }
  };

  const handleAddCommRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Number(commPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      showToast('Enter a valid commission % (0–100)', 'warning');
      return;
    }
    if (commScope !== 'default' && !commTarget) {
      showToast(`Select a ${commScope} first`, 'warning');
      return;
    }

    const newRule: PartyCommissionRule = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      scope_type: commScope,
      category: commScope === 'category' ? commTarget : null,
      brand: commScope === 'brand' ? commTarget : null,
      item_id: commScope === 'item' ? commTarget : null,
      commission_pct: pct,
    };

    // Replace existing rule for the same scope+target if present
    const filtered = commRules.filter((r) => {
      if (r.scope_type !== commScope) return true;
      if (commScope === 'default') return false;
      if (commScope === 'category') return r.category?.toLowerCase() !== commTarget.toLowerCase();
      if (commScope === 'brand') return r.brand?.toLowerCase() !== commTarget.toLowerCase();
      return r.item_id !== commTarget;
    });

    await persistCommRules([newRule, ...filtered]);
    setCommPct('');
    showToast('Hidden commission rule saved', 'success');
  };

  const handleDeleteCommRule = async (ruleId: string) => {
    await persistCommRules(commRules.filter((r) => r.id !== ruleId));
    showToast('Commission rule removed', 'success');
  };

  const formatTargetLabel = (
    scope: 'default' | 'category' | 'brand' | 'item',
    category?: string | null,
    brand?: string | null,
    itemId?: string | null
  ) => {
    if (scope === 'default') return 'All Items (Party Default)';
    if (scope === 'category') {
      const c = category || '';
      return c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Category';
    }
    if (scope === 'brand') return brand || 'Brand';
    const sku = itemId ? itemById.get(itemId) : undefined;
    return sku ? `${sku.brand ? `${sku.brand} · ` : ''}${sku.item_name}` : 'SKU';
  };

  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/35 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <h2 className="truncate text-base font-semibold text-slate-900">
              Rates &amp; Commissions · {party.name}
            </h2>
            <p className="text-xs text-slate-500">
              Set separate category, brand, or SKU-wise % for this party
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clean 2-Tab Switcher */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('discounts')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'discounts'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Percent className="h-3.5 w-3.5 text-indigo-600" />
            Discounts ({discountRules.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('commissions')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'commissions'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Lock className="h-3.5 w-3.5 text-amber-600" />
            Commissions ({commRules.length})
          </button>
        </div>

        {tab === 'discounts' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
              Party Default Discount:{' '}
              <strong className="tabular-nums text-slate-900">
                {Number(party.default_discount_pct || 0)}% off MRP
              </strong>
              <span className="block text-[11px] text-slate-500">
                Priority: Specific SKU → Brand → Category → Party Default
              </span>
            </div>

            <form onSubmit={handleAddDiscountRule} className="space-y-2.5 rounded-2xl border border-slate-200 p-3.5">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'category', label: 'Category' },
                    { id: 'brand', label: 'Brand' },
                    { id: 'item', label: 'Specific SKU' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setDiscScope(s.id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                      discScope === s.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={discTarget}
                  onChange={(e) => setDiscTarget(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {discScope === 'category' &&
                    categories.map((c) => (
                      <option key={c} value={c}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  {discScope === 'brand' &&
                    (brands.length > 0 ? (
                      brands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))
                    ) : (
                      <option value="">No brands in stock yet</option>
                    ))}
                  {discScope === 'item' &&
                    items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.brand ? `${it.brand} · ` : ''}
                        {it.item_name}
                      </option>
                    ))}
                </select>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    required
                    value={discPct}
                    onChange={(e) => setDiscPct(e.target.value)}
                    placeholder="% off"
                    className="tabular-nums w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingDisc || !discTarget}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </form>

            {loading ? (
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
            ) : discountRules.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No category or SKU-wise discount overrides yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
                {discountRules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                        {r.scope_type === 'item' ? 'SKU' : r.scope_type}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {formatTargetLabel(r.scope_type, r.category, r.brand, r.item_id)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        {r.discount_pct}% off
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteDiscountRule(r.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <div>
                <strong>Private Commission Ledger:</strong> Never printed on customer DCs or GST
                bills. Priority: Specific SKU → Brand → Category → Party Default.
              </div>
            </div>

            <form onSubmit={handleAddCommRule} className="space-y-2.5 rounded-2xl border border-slate-200 p-3.5">
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'default', label: 'All Items' },
                    { id: 'category', label: 'Category' },
                    { id: 'brand', label: 'Brand' },
                    { id: 'item', label: 'SKU' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setCommScope(s.id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                      commScope === s.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                {commScope !== 'default' ? (
                  <select
                    value={commTarget}
                    onChange={(e) => setCommTarget(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    {commScope === 'category' &&
                      categories.map((c) => (
                        <option key={c} value={c}>
                          {c.charAt(0).toUpperCase() + c.slice(1)}
                        </option>
                      ))}
                    {commScope === 'brand' &&
                      (brands.length > 0 ? (
                        brands.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))
                      ) : (
                        <option value="">No brands in stock yet</option>
                      ))}
                    {commScope === 'item' &&
                      items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.brand ? `${it.brand} · ` : ''}
                          {it.item_name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <div className="flex flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                    Default commission across all items
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    required
                    value={commPct}
                    onChange={(e) => setCommPct(e.target.value)}
                    placeholder="Comm %"
                    className="tabular-nums w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingComm || (commScope !== 'default' && !commTarget)}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </form>

            {commRules.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No hidden commission rules set for {party.name} yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
                {commRules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <span className="mr-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                        {r.scope_type === 'item'
                          ? 'SKU'
                          : r.scope_type === 'default'
                            ? 'Default'
                            : r.scope_type}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {formatTargetLabel(r.scope_type, r.category, r.brand, r.item_id)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                        {r.commission_pct}% comm
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteCommRule(r.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove commission rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
