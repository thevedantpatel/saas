'use client';

import { useEffect, useMemo, useState } from 'react';
import { Lock, Plus, Trash2, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, Party, PartyPricingRule } from '@/lib/types';
import { getPartyCommissionRulesMap, PartyCommissionRule } from '@/lib/pricing';

interface PartyRateRulesSectionProps {
  party: Party;
  items: ClientItem[];
  onUpdated?: () => void;
}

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

type RuleScope = 'category' | 'brand' | 'item';

interface UnifiedRuleRow {
  key: string;
  scope: RuleScope;
  category?: string | null;
  brand?: string | null;
  item_id?: string | null;
  discountRuleId?: string;
  discountPct?: number;
  commRuleId?: string;
  commPct?: number;
}

/**
 * Unified Category / Brand / Product (SKU)-wise Discounts & Hidden Commissions builder.
 * Embedded directly inside the Edit Party modal AND reusable in the standalone Rates modal.
 */
export function PartyRateRulesSection({
  party,
  items,
  onUpdated,
}: PartyRateRulesSectionProps) {
  const { staff, client, refreshProfile } = useStaff();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discountRules, setDiscountRules] = useState<PartyPricingRule[]>([]);
  const [commRules, setCommRules] = useState<PartyCommissionRule[]>([]);

  // Single unified row builder: pick Category / Brand / Product -> set Discount % and/or Commission %
  const [scope, setScope] = useState<RuleScope>('category');
  const [target, setTarget] = useState('');
  const [discInput, setDiscInput] = useState('');
  const [commInput, setCommInput] = useState('');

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
    const commMap = getPartyCommissionRulesMap(
      client.template_settings as Record<string, unknown> | null | undefined
    );
    setCommRules(commMap[party.id] || []);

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
  }, [party.id, staff.client_id, client.template_settings]);

  useEffect(() => {
    if (scope === 'category') setTarget(categories[0] || 'plywood');
    else if (scope === 'brand') setTarget(brands[0] || '');
    else setTarget(items[0]?.id || '');
  }, [scope, categories, brands, items]);

  const unifiedRows = useMemo<UnifiedRuleRow[]>(() => {
    const map = new Map<string, UnifiedRuleRow>();
    const makeKey = (s: RuleScope, cat?: string | null, br?: string | null, id?: string | null) =>
      s === 'category'
        ? `category:${(cat || '').toLowerCase()}`
        : s === 'brand'
          ? `brand:${(br || '').toLowerCase()}`
          : `item:${id || ''}`;

    for (const r of discountRules) {
      const k = makeKey(r.scope_type, r.category, r.brand, r.item_id);
      const curr = map.get(k) || {
        key: k,
        scope: r.scope_type,
        category: r.category,
        brand: r.brand,
        item_id: r.item_id,
      };
      curr.discountRuleId = r.id;
      curr.discountPct = Number(r.discount_pct);
      map.set(k, curr);
    }

    for (const r of commRules) {
      if (r.scope_type === 'default') continue;
      const k = makeKey(r.scope_type, r.category, r.brand, r.item_id);
      const curr = map.get(k) || {
        key: k,
        scope: r.scope_type,
        category: r.category,
        brand: r.brand,
        item_id: r.item_id,
      };
      curr.commRuleId = r.id;
      curr.commPct = Number(r.commission_pct);
      map.set(k, curr);
    }

    return Array.from(map.values());
  }, [discountRules, commRules]);

  const formatTargetLabel = (row: UnifiedRuleRow) => {
    if (row.scope === 'category') {
      const c = row.category || '';
      return c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Category';
    }
    if (row.scope === 'brand') return row.brand || 'Brand';
    const sku = row.item_id ? itemById.get(row.item_id) : undefined;
    return sku ? `${sku.brand ? `${sku.brand} · ` : ''}${sku.item_name}` : 'Product';
  };

  const handleAddRule = async () => {
    const hasDisc = discInput.trim() !== '';
    const hasComm = commInput.trim() !== '';
    if (!hasDisc && !hasComm) {
      showToast('Enter a Discount % and/or Commission %', 'warning');
      return;
    }
    if (!target) {
      showToast(`Select a ${scope === 'item' ? 'product' : scope} first`, 'warning');
      return;
    }

    const discVal = hasDisc ? Number(discInput) : null;
    const commVal = hasComm ? Number(commInput) : null;
    if (
      (discVal !== null && (!Number.isFinite(discVal) || discVal < 0 || discVal > 100)) ||
      (commVal !== null && (!Number.isFinite(commVal) || commVal < 0 || commVal > 100))
    ) {
      showToast('Percentages must be between 0 and 100', 'warning');
      return;
    }

    setSaving(true);
    try {
      // 1. Save Discount Rule (if provided) into party_pricing_rules
      if (discVal !== null) {
        const supabase = getSupabaseBrowser();
        if (supabase) {
          const duplicate = discountRules.find(
            (r) =>
              r.scope_type === scope &&
              ((scope === 'category' && r.category?.toLowerCase() === target.toLowerCase()) ||
                (scope === 'brand' && r.brand?.toLowerCase() === target.toLowerCase()) ||
                (scope === 'item' && r.item_id === target))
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
              scope_type: scope,
              category: scope === 'category' ? target : null,
              brand: scope === 'brand' ? target : null,
              item_id: scope === 'item' ? target : null,
              discount_pct: discVal,
            })
            .select('*')
            .single();

          if (error) throw new Error(error.message);
          if (data) {
            setDiscountRules((prev) => [
              data as PartyPricingRule,
              ...prev.filter((r) => r.id !== duplicate?.id),
            ]);
          }
        }
      }

      // 2. Save Commission Rule (if provided) into clients.template_settings.party_commission_rules
      if (commVal !== null) {
        const newRule: PartyCommissionRule = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          scope_type: scope,
          category: scope === 'category' ? target : null,
          brand: scope === 'brand' ? target : null,
          item_id: scope === 'item' ? target : null,
          commission_pct: commVal,
        };
        const filtered = commRules.filter((r) => {
          if (r.scope_type !== scope) return true;
          if (scope === 'category') return r.category?.toLowerCase() !== target.toLowerCase();
          if (scope === 'brand') return r.brand?.toLowerCase() !== target.toLowerCase();
          return r.item_id !== target;
        });
        const nextComm = [newRule, ...filtered];
        await apiFetch('/settings/party-commissions', {
          method: 'PUT',
          body: JSON.stringify({ party_id: party.id, rules: nextComm }),
        });
        setCommRules(nextComm);
        await refreshProfile();
      }

      setDiscInput('');
      setCommInput('');
      showToast('Category / Product rate saved', 'success');
      onUpdated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save rate rule', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (row: UnifiedRuleRow) => {
    setSaving(true);
    try {
      if (row.discountRuleId) {
        const supabase = getSupabaseBrowser();
        if (supabase) {
          await supabase
            .from('party_pricing_rules')
            .delete()
            .eq('id', row.discountRuleId)
            .eq('client_id', staff.client_id);
          setDiscountRules((prev) => prev.filter((r) => r.id !== row.discountRuleId));
        }
      }
      if (row.commRuleId) {
        const nextComm = commRules.filter((r) => r.id !== row.commRuleId);
        await apiFetch('/settings/party-commissions', {
          method: 'PUT',
          body: JSON.stringify({ party_id: party.id, rules: nextComm }),
        });
        setCommRules(nextComm);
        await refreshProfile();
      }
      showToast('Rule removed', 'success');
      onUpdated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove rule', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5">
      <div>
        <p className="text-xs font-bold text-slate-900">
          Category / Brand / Product Discounts &amp; Commissions
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Pick any category, brand, or specific product and set its own Discount % and/or hidden
          Commission %.
        </p>
      </div>

      {/* Scope Switcher */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white p-1 ring-1 ring-slate-200">
        {(
          [
            { id: 'category', label: 'Category' },
            { id: 'brand', label: 'Brand' },
            { id: 'item', label: 'Product (SKU)' },
          ] as const
        ).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScope(s.id)}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              scope === s.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Target Picker */}
      <select
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
      >
        {scope === 'category' &&
          categories.map((c) => (
            <option key={c} value={c}>
              {c.charAt(0).toUpperCase() + c.slice(1)}
            </option>
          ))}
        {scope === 'brand' &&
          (brands.length > 0 ? (
            brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))
          ) : (
            <option value="">No brands in stock yet</option>
          ))}
        {scope === 'item' &&
          items.map((it) => (
            <option key={it.id} value={it.id}>
              {it.brand ? `${it.brand} · ` : ''}
              {it.item_name}
            </option>
          ))}
      </select>

      {/* Discount % + Commission % + Add Button */}
      <div className="grid grid-cols-12 gap-2">
        <div className="col-span-5">
          <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
            Discount %
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={discInput}
            onChange={(e) => setDiscInput(e.target.value)}
            placeholder="e.g. 12"
            className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="col-span-5">
          <label className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-amber-700">
            <Lock className="h-2.5 w-2.5" /> Comm % (Hidden)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={commInput}
            onChange={(e) => setCommInput(e.target.value)}
            placeholder="e.g. 5"
            className="tabular-nums w-full rounded-xl border border-amber-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
          />
        </div>
        <div className="col-span-2 flex items-end">
          <button
            type="button"
            disabled={saving || !target}
            onClick={handleAddRule}
            className="inline-flex h-[38px] w-full items-center justify-center rounded-xl bg-indigo-600 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
            title="Add rule"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Saved Rules List */}
      {loading ? (
        <div className="h-12 animate-pulse rounded-xl bg-slate-200/70" />
      ) : unifiedRows.length === 0 ? (
        <p className="py-2 text-center text-[11px] text-slate-400">
          No category, brand, or product rules added yet. Add as many as you need above.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {unifiedRows.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                  {row.scope === 'item' ? 'SKU' : row.scope}
                </span>
                <span className="text-xs font-semibold text-slate-800">
                  {formatTargetLabel(row)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {row.discountPct !== undefined && (
                  <span className="tabular-nums rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                    {row.discountPct}% off
                  </span>
                )}
                {row.commPct !== undefined && (
                  <span className="tabular-nums rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    {row.commPct}% comm
                  </span>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDeleteRow(row)}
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
  );
}

export function PartyRatesModal({ party, items, onClose, onUpdated }: PartyRatesModalProps) {
  if (!party) return null;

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
              Separate discounts &amp; hidden commissions per category, brand, or product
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

        <PartyRateRulesSection party={party} items={items} onUpdated={onUpdated} />
      </div>
    </div>
  );
}
