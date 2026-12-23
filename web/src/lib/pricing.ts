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
  is_interstate: boolean;
}) {
  const mrp = Math.max(0, Number(params.mrp) || 0);
  const qty = Math.max(0, Number(params.qty) || 0);
  const gstRate = Math.max(0, Number(params.gst_rate) || 0);

  let discountPct = 0;
  let source = 'Full MRP';

  if (params.manual_discount_pct !== undefined && params.manual_discount_pct !== null) {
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

  const unitRate = round2(mrp * (1 - discountPct / 100));
  const mspViolation =
    params.min_selling_price != null && unitRate < Number(params.min_selling_price);
  const taxable = round2(unitRate * qty);
  const tax = round2((taxable * gstRate) / 100);
  const lineTotal = round2(taxable + tax);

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
