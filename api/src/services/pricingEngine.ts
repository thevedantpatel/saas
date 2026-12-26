export interface PricingRule {
  scope_type: 'item' | 'brand' | 'category';
  item_id?: string | null;
  brand?: string | null;
  category?: string | null;
  discount_pct: number;
}

export interface LinePricingInput {
  item_id: string;
  brand?: string | null;
  category: string;
  mrp: number;
  min_selling_price?: number | null;
  gst_rate: number;
  qty: number;
  party_default_discount_pct: number;
  party_rules: PricingRule[];
  manual_discount_pct?: number | null;
  manual_unit_rate?: number | null;
  is_interstate: boolean;
  tax_inclusive?: boolean;
}

export interface LinePricingResult {
  mrp: number;
  discount_pct: number;
  unit_rate: number;
  pricing_source: 'manual_override' | 'rule_item' | 'rule_brand' | 'rule_category' | 'party_default' | 'full_mrp';
  msp_violation: boolean;
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
}

export interface CommissionInput {
  beneficiary_party_id: string;
  beneficiary_role: 'buyer' | 'referrer';
  calc_mode: 'pct_taxable' | 'flat_per_uom';
  rate_value: number;
  taxable_value: number;
  total_qty: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Strictly implements Section 3.6 Pricing Waterfall:
 * 1. Manual line override (with MSP floor check)
 * 2. party_pricing_rules (item -> brand -> category priority)
 * 3. parties.default_discount_pct
 * 4. Full MRP (0% discount)
 */
export function calculateLinePricing(input: LinePricingInput): LinePricingResult {
  const mrp = Math.max(0, Number(input.mrp) || 0);
  const qty = Math.max(0, Number(input.qty) || 0);
  const gstRate = Math.max(0, Number(input.gst_rate) || 0);

  let discountPct = 0;
  let unitRate = mrp;
  let source: LinePricingResult['pricing_source'] = 'full_mrp';

  if (input.manual_unit_rate !== undefined && input.manual_unit_rate !== null) {
    unitRate = Math.max(0, Number(input.manual_unit_rate));
    discountPct = mrp > 0 ? round2(((mrp - unitRate) / mrp) * 100) : 0;
    source = 'manual_override';
  } else if (input.manual_discount_pct !== undefined && input.manual_discount_pct !== null) {
    discountPct = Math.min(100, Math.max(0, Number(input.manual_discount_pct)));
    unitRate = round2(mrp * (1 - discountPct / 100));
    source = 'manual_override';
  } else {
    const itemRule = input.party_rules.find(
      (r) => r.scope_type === 'item' && r.item_id === input.item_id
    );
    const brandRule =
      !itemRule && input.brand
        ? input.party_rules.find(
            (r) =>
              r.scope_type === 'brand' &&
              r.brand?.toLowerCase() === input.brand?.toLowerCase()
          )
        : undefined;
    const categoryRule =
      !itemRule && !brandRule
        ? input.party_rules.find(
            (r) =>
              r.scope_type === 'category' &&
              r.category?.toLowerCase() === input.category.toLowerCase()
          )
        : undefined;

    if (itemRule) {
      discountPct = Number(itemRule.discount_pct);
      source = 'rule_item';
    } else if (brandRule) {
      discountPct = Number(brandRule.discount_pct);
      source = 'rule_brand';
    } else if (categoryRule) {
      discountPct = Number(categoryRule.discount_pct);
      source = 'rule_category';
    } else if (Number(input.party_default_discount_pct) > 0) {
      discountPct = Number(input.party_default_discount_pct);
      source = 'party_default';
    } else {
      discountPct = 0;
      source = 'full_mrp';
    }

    unitRate = round2(mrp * (1 - discountPct / 100));
  }

  const mspViolation =
    input.min_selling_price !== undefined &&
    input.min_selling_price !== null &&
    unitRate < Number(input.min_selling_price);

  let taxableValue = 0;
  let totalTax = 0;
  let lineTotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  if (input.tax_inclusive) {
    lineTotal = round2(unitRate * qty);
    taxableValue = gstRate > 0 ? round2(lineTotal / (1 + gstRate / 100)) : lineTotal;
    totalTax = round2(lineTotal - taxableValue);
    if (input.is_interstate) {
      igst = totalTax;
    } else {
      cgst = round2(totalTax / 2);
      sgst = round2(totalTax - cgst);
    }
  } else {
    taxableValue = round2(unitRate * qty);
    totalTax = round2((taxableValue * gstRate) / 100);
    if (input.is_interstate) {
      igst = totalTax;
    } else {
      cgst = round2(totalTax / 2);
      sgst = round2(totalTax - cgst);
    }
    lineTotal = round2(taxableValue + cgst + sgst + igst);
  }

  return {
    mrp,
    discount_pct: round2(discountPct),
    unit_rate: round2(unitRate),
    pricing_source: source,
    msp_violation: mspViolation,
    taxable_value: taxableValue,
    cgst_amount: cgst,
    sgst_amount: sgst,
    igst_amount: igst,
    line_total: lineTotal,
  };
}

/**
 * Calculates hidden walk-in / architect / carpenter commission (never printed on customer bill).
 */
export function calculateCommissionAmount(input: CommissionInput): number {
  const rate = Math.max(0, Number(input.rate_value) || 0);
  if (input.calc_mode === 'pct_taxable') {
    return round2((Math.max(0, input.taxable_value) * rate) / 100);
  }
  return round2(Math.max(0, input.total_qty) * rate);
}

/**
 * Over-5 Cr E-Invoice Safeguard (Section 3.3):
 * If tenant has einvoice_required = true and buyer has a GSTIN, block doc_type = 'invoice'.
 */
export function checkEInvoiceGuard(params: {
  einvoiceRequired: boolean;
  docType: 'challan' | 'invoice' | 'return';
  partyGstin?: string | null;
}): { allowed: boolean; reason?: string } {
  if (
    params.einvoiceRequired &&
    params.docType === 'invoice' &&
    Boolean(params.partyGstin && params.partyGstin.trim().length > 0)
  ) {
    return {
      allowed: false,
      reason:
        'Over-₹5 Cr E-Invoice Safeguard: B2B GST parties require IRN + QR. Issue a Delivery Challan and raise the GST Invoice in Tally.',
    };
  }
  return { allowed: true };
}
