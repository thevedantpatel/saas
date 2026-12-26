import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAskIntent } from './askBusiness';

test('Ask Your Business classifies allowlisted intents deterministically', () => {
  assert.equal(classifyAskIntent('Show overdue parties').intent, 'overdue_parties');
  assert.equal(classifyAskIntent('who owes me money').intent, 'overdue_parties');
  assert.equal(classifyAskIntent('dead stock 90 days').intent, 'dead_stock');
  assert.equal(classifyAskIntent('low stock items').intent, 'low_stock');
  assert.equal(classifyAskIntent('commission pending').intent, 'commission_pending');
  assert.equal(classifyAskIntent('today sales summary').intent, 'today_pulse');
  assert.equal(classifyAskIntent('brand sales this month').intent, 'brand_sales_month');
  assert.equal(classifyAskIntent('stock of marine ply').intent, 'item_stock');
  assert.equal(classifyAskIntent('stock of marine ply').keyword, 'marine ply');
  assert.equal(classifyAskIntent('Sharma Interiors due').intent, 'party_due');
});
