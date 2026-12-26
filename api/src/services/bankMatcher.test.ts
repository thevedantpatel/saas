import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreBankLineMatch } from './bankMatcher';

test('Bank matcher scores exact NEFT match >= 0.80 with high confidence', () => {
  const match = scoreBankLineMatch(
    {
      txn_date: '2026-12-26',
      description: 'NEFT CR-HDFC000123-SHARMA INTERIORS-UTR99887766',
      utr_ref: 'UTR99887766',
      amount: 59000,
      direction: 'credit',
    },
    [
      { id: 'p-1', name: 'Sharma Interiors' },
      { id: 'p-2', name: 'Patel Builders LLP' },
    ],
    [
      { party_id: 'p-1', balance_due: 59000, due_date: '2026-12-24', created_at: '2026-12-10' },
      { party_id: 'p-2', balance_due: 25000, due_date: '2026-12-20', created_at: '2026-12-05' },
    ]
  );

  assert.equal(match.suggested_party_id, 'p-1');
  assert.ok(match.match_score >= 0.8, `Expected >=0.80, got ${match.match_score}`);
  assert.equal(match.confidence, 'high');
});
