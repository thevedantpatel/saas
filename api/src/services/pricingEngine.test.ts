import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLinePricing,
  calculateCommissionAmount,
  checkEInvoiceGuard,
} from './pricingEngine';

test('Pricing Waterfall follows strict priority: manual > item > brand > category > party_default > full_mrp', () => {
  const rules = [
    { scope_type: 'category' as const, category: 'plywood', discount_pct: 10 },
    { scope_type: 'brand' as const, brand: 'CenturyPly', discount_pct: 15 },
    { scope_type: 'item' as const, item_id: 'item-1', discount_pct: 20 },
  ];

  // 1. Manual override wins over item rule
  const manual = calculateLinePricing({
    item_id: 'item-1',
    brand: 'CenturyPly',
    category: 'plywood',
    mrp: 1000,
    min_selling_price: 700,
    gst_rate: 18,
    qty: 10,
    party_default_discount_pct: 5,
    party_rules: rules,
    manual_discount_pct: 25,
    is_interstate: false,
  });
  assert.equal(manual.pricing_source, 'manual_override');
  assert.equal(manual.unit_rate, 750);
  assert.equal(manual.msp_violation, false);
  assert.equal(manual.cgst_amount, 675);
  assert.equal(manual.sgst_amount, 675);
  assert.equal(manual.line_total, 8850);

  // 2. Item rule wins over brand & category
  const byItem = calculateLinePricing({
    item_id: 'item-1',
    brand: 'CenturyPly',
    category: 'plywood',
    mrp: 1000,
    gst_rate: 18,
    qty: 1,
    party_default_discount_pct: 5,
    party_rules: rules,
    is_interstate: false,
  });
  assert.equal(byItem.pricing_source, 'rule_item');
  assert.equal(byItem.unit_rate, 800);

  // 3. Brand rule wins over category
  const byBrand = calculateLinePricing({
    item_id: 'item-2',
    brand: 'CenturyPly',
    category: 'plywood',
    mrp: 1000,
    gst_rate: 18,
    qty: 1,
    party_default_discount_pct: 5,
    party_rules: rules,
    is_interstate: false,
  });
  assert.equal(byBrand.pricing_source, 'rule_brand');
  assert.equal(byBrand.unit_rate, 850);

  // 4. Category rule wins over party default
  const byCat = calculateLinePricing({
    item_id: 'item-3',
    brand: 'Greenply',
    category: 'plywood',
    mrp: 1000,
    gst_rate: 18,
    qty: 1,
    party_default_discount_pct: 5,
    party_rules: rules,
    is_interstate: true,
  });
  assert.equal(byCat.pricing_source, 'rule_category');
  assert.equal(byCat.unit_rate, 900);
  assert.equal(byCat.igst_amount, 162);
  assert.equal(byCat.cgst_amount, 0);

  // 5. Party default wins over full MRP
  const byParty = calculateLinePricing({
    item_id: 'item-4',
    brand: 'Fevicol',
    category: 'glue',
    mrp: 1000,
    gst_rate: 18,
    qty: 1,
    party_default_discount_pct: 5,
    party_rules: rules,
    is_interstate: false,
  });
  assert.equal(byParty.pricing_source, 'party_default');
  assert.equal(byParty.unit_rate, 950);

  // 6. Full MRP fallback
  const fullMrp = calculateLinePricing({
    item_id: 'item-4',
    brand: 'Fevicol',
    category: 'glue',
    mrp: 1000,
    gst_rate: 18,
    qty: 1,
    party_default_discount_pct: 0,
    party_rules: [],
    is_interstate: false,
  });
  assert.equal(fullMrp.pricing_source, 'full_mrp');
  assert.equal(fullMrp.unit_rate, 1000);
});

test('MSP floor violation is flagged when unit rate falls below min_selling_price', () => {
  const res = calculateLinePricing({
    item_id: 'item-1',
    category: 'tiles',
    mrp: 1000,
    min_selling_price: 800,
    gst_rate: 18,
    qty: 5,
    party_default_discount_pct: 0,
    party_rules: [],
    manual_unit_rate: 750,
    is_interstate: false,
  });
  assert.equal(res.msp_violation, true);
});

test('Commission calculation supports both % of taxable and flat Rs/UOM', () => {
  assert.equal(
    calculateCommissionAmount({
      beneficiary_party_id: 'arch-1',
      beneficiary_role: 'referrer',
      calc_mode: 'pct_taxable',
      rate_value: 3,
      taxable_value: 50000,
      total_qty: 20,
    }),
    1500
  );

  assert.equal(
    calculateCommissionAmount({
      beneficiary_party_id: 'carp-1',
      beneficiary_role: 'referrer',
      calc_mode: 'flat_per_uom',
      rate_value: 25,
      taxable_value: 50000,
      total_qty: 20,
    }),
    500
  );
});

test('Over-5 Cr E-Invoice Safeguard blocks B2B GST invoice but allows challan or B2C', () => {
  assert.equal(
    checkEInvoiceGuard({
      einvoiceRequired: true,
      docType: 'invoice',
      partyGstin: '27AABCU9603R1ZM',
    }).allowed,
    false
  );
  assert.equal(
    checkEInvoiceGuard({
      einvoiceRequired: true,
      docType: 'challan',
      partyGstin: '27AABCU9603R1ZM',
    }).allowed,
    true
  );
  assert.equal(
    checkEInvoiceGuard({
      einvoiceRequired: true,
      docType: 'invoice',
      partyGstin: null,
    }).allowed,
    true
  );
});

test('tax_inclusive back-calculates taxable value and GST from MRP without double-taxation', () => {
  const res = calculateLinePricing({
    item_id: 'tile-1',
    category: 'tiles',
    mrp: 2850,
    gst_rate: 18,
    qty: 1,
    party_default_discount_pct: 0,
    party_rules: [],
    is_interstate: false,
    tax_inclusive: true,
  });
  assert.equal(res.line_total, 2850);
  assert.equal(res.taxable_value, 2415.25);
  assert.equal(res.cgst_amount + res.sgst_amount, 434.75);
  assert.equal(res.igst_amount, 0);
});
