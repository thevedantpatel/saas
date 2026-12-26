import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAgingBucket,
  computeDualBookSummary,
  computePendingDcQty,
} from './dualBook';

test('DC -> GST Invoice conversion yields zero double-counting on Combined Due', () => {
  // Scenario from spec: DC Rs 50,000 (memo) + Rs 20,000 (memo) collected -> convert DC to GST Rs 59,000
  const result = computeDualBookSummary(
    [
      { id: 'dc-1', doc_type: 'challan', book_type: 'memo', total_amount: 50000 },
      { id: 'inv-1', doc_type: 'invoice', book_type: 'gst', total_amount: 59000 },
    ],
    [{ voucher_type: 'receipt', book_type: 'memo', amount: 20000, approval_status: 'approved' }],
    [{ dc_document_id: 'dc-1', invoice_document_id: 'inv-1', converted_amount: 50000 }]
  );

  assert.equal(result.gstDue, 59000);
  assert.equal(result.memoDue, -20000);
  assert.equal(result.combinedDue, 39000);
});

test('partial DC conversion leaves exact remaining quantity pending on Memo', () => {
  assert.equal(computePendingDcQty(60, 30), 30);
  assert.equal(computePendingDcQty(60, 60), 0);
  assert.equal(computePendingDcQty(12.5, 4.25), 8.25);
});

test('classifies aging buckets accurately', () => {
  assert.equal(classifyAgingBucket(0), 'current');
  assert.equal(classifyAgingBucket(-3), 'current');
  assert.equal(classifyAgingBucket(5), '0-15');
  assert.equal(classifyAgingBucket(20), '16-30');
  assert.equal(classifyAgingBucket(45), '31-60');
  assert.equal(classifyAgingBucket(75), '60+');
});
