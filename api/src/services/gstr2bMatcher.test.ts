import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileGstr2b } from './gstr2bMatcher';

test('GSTR-2B matches within ±₹2 tolerance, normalizes invoice numbers, and flags mismatches/missing', () => {
  const { summary, rows } = reconcileGstr2b(
    [
      { supplier_gstin: '27AAAPL1234C1Z1', inv_number: '00INV/26-27/01', taxable_amount: 1000, tax_amount: 180, total_amount: 1180 },
      { supplier_gstin: '27AAAPL1234C1Z1', inv_number: 'INV-02', taxable_amount: 2000, tax_amount: 360, total_amount: 2360 },
      { supplier_gstin: '27AAAPL1234C1Z1', inv_number: 'ONLY-BOOK', taxable_amount: 500, tax_amount: 90, total_amount: 590 },
    ],
    [
      { supplier_gstin: '27AAAPL1234C1Z1', inv_number: 'INV262701', taxable_amount: 1000, tax_amount: 181, total_amount: 1181 },
      { supplier_gstin: '27AAAPL1234C1Z1', inv_number: 'INV-02', taxable_amount: 2000, tax_amount: 360, total_amount: 2400 },
      { supplier_gstin: '27AAAPL1234C1Z1', inv_number: 'ONLY-2B', taxable_amount: 300, tax_amount: 54, total_amount: 354 },
    ]
  );

  assert.equal(summary.matched, 1);
  assert.equal(summary.mismatch, 1);
  assert.equal(summary.missing_in_books, 1);
  assert.equal(summary.missing_in_2b, 1);
  assert.equal(rows.find((r) => r.inv_number === 'INV262701')?.status, 'matched');
});
