import { PartyPricingRule } from './types';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function previewLinePricing(params: {
  item_id: string;
  brand?: string | null;
  category: string;
  mrp: number;
  min_selling_price?: number | null;
  gst_rate: number;
  qty: number;
  party_default_discount_pct: number;
  party_rules: PartyPricingRule[];
  manual_discount_pct?: number | null;
  manual_unit_rate?: number | null;
  is_interstate: boolean;
  tax_inclusive?: boolean;
}) {
  const mrp = Math.max(0, Number(params.mrp) || 0);
  const qty = Math.max(0, Number(params.qty) || 0);
  const gstRate = Math.max(0, Number(params.gst_rate) || 0);

  let discountPct = 0;
  let source = 'Full MRP';

  if (params.manual_unit_rate !== undefined && params.manual_unit_rate !== null) {
    const manualRate = Math.max(0, Number(params.manual_unit_rate));
    discountPct = mrp > 0 ? round2(((mrp - manualRate) / mrp) * 100) : 0;
    source = 'Manual Rate';
  } else if (params.manual_discount_pct !== undefined && params.manual_discount_pct !== null) {
    discountPct = Math.min(100, Math.max(0, Number(params.manual_discount_pct)));
    source = 'Manual';
  } else {
    const itemRule = params.party_rules.find(
      (r) => r.scope_type === 'item' && r.item_id === params.item_id
    );
    const brandRule =
      !itemRule && params.brand
        ? params.party_rules.find(
            (r) =>
              r.scope_type === 'brand' &&
              r.brand?.toLowerCase() === params.brand?.toLowerCase()
          )
        : undefined;
    const catRule =
      !itemRule && !brandRule
        ? params.party_rules.find(
            (r) =>
              r.scope_type === 'category' &&
              r.category?.toLowerCase() === params.category.toLowerCase()
          )
        : undefined;

    if (itemRule) {
      discountPct = Number(itemRule.discount_pct);
      source = 'Item Rule';
    } else if (brandRule) {
      discountPct = Number(brandRule.discount_pct);
      source = 'Brand Rule';
    } else if (catRule) {
      discountPct = Number(catRule.discount_pct);
      source = 'Category Rule';
    } else if (Number(params.party_default_discount_pct) > 0) {
      discountPct = Number(params.party_default_discount_pct);
      source = 'Party Default';
    }
  }

  const unitRate =
    params.manual_unit_rate !== undefined && params.manual_unit_rate !== null
      ? round2(Math.max(0, Number(params.manual_unit_rate)))
      : round2(mrp * (1 - discountPct / 100));
  const mspViolation =
    params.min_selling_price != null && unitRate < Number(params.min_selling_price);

  let taxable = 0;
  let tax = 0;
  let lineTotal = 0;
  if (params.tax_inclusive) {
    lineTotal = round2(unitRate * qty);
    taxable = gstRate > 0 ? round2(lineTotal / (1 + gstRate / 100)) : lineTotal;
    tax = round2(lineTotal - taxable);
  } else {
    taxable = round2(unitRate * qty);
    tax = round2((taxable * gstRate) / 100);
    lineTotal = round2(taxable + tax);
  }

  return {
    discountPct: round2(discountPct),
    unitRate,
    source,
    mspViolation,
    taxable,
    tax,
    lineTotal,
  };
}

export interface PartyCommissionRule {
  id: string;
  scope_type: 'default' | 'category' | 'brand' | 'item';
  category?: string | null;
  brand?: string | null;
  item_id?: string | null;
  commission_pct: number;
}

export type PartyCommissionRuleMap = Record<string, PartyCommissionRule[]>;

export function getPartyCommissionRulesMap(
  templateSettings?: Record<string, unknown> | null
): PartyCommissionRuleMap {
  const raw = (templateSettings as { party_commission_rules?: unknown } | null | undefined)
    ?.party_commission_rules;
  if (!raw || typeof raw !== 'object') return {};
  return raw as PartyCommissionRuleMap;
}

/**
 * Resolves hidden off-bill commission % for a line item using exact priority:
 * 1. SKU (item) rule -> 2. Brand rule -> 3. Category rule -> 4. Party Default rule -> 5. Fallback %
 */
export function resolveLineCommissionPct(params: {
  item_id: string;
  brand?: string | null;
  category: string;
  party_commission_rules: PartyCommissionRule[];
  fallback_pct?: number;
}): { pct: number; source: string } {
  const rules = params.party_commission_rules || [];
  const itemRule = rules.find((r) => r.scope_type === 'item' && r.item_id === params.item_id);
  if (itemRule) return { pct: round2(Number(itemRule.commission_pct) || 0), source: 'SKU Rule' };

  const brandRule = params.brand
    ? rules.find(
        (r) => r.scope_type === 'brand' && r.brand?.toLowerCase() === params.brand?.toLowerCase()
      )
    : undefined;
  if (brandRule) return { pct: round2(Number(brandRule.commission_pct) || 0), source: 'Brand Rule' };

  const catRule = rules.find(
    (r) =>
      r.scope_type === 'category' &&
      r.category?.toLowerCase() === params.category.toLowerCase()
  );
  if (catRule) return { pct: round2(Number(catRule.commission_pct) || 0), source: 'Category Rule' };

  const defRule = rules.find((r) => r.scope_type === 'default');
  if (defRule) return { pct: round2(Number(defRule.commission_pct) || 0), source: 'Party Default' };

  const fb = Number(params.fallback_pct) || 0;
  return { pct: round2(fb), source: fb > 0 ? 'Quick Commission' : 'None' };
}
