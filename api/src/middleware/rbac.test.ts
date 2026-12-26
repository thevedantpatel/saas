import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeForRole } from './rbac';

test('Godown Boy DTO strips ALL price, cost, money, bank, and commission keys recursively', () => {
  const sample = {
    id: 'doc-1',
    doc_number: 'DC/26-27/0010',
    total_amount: 45000,
    subtotal_taxable: 38135.59,
    paid_amount: 10000,
    credit_limit: 200000,
    commission_amount: 1500,
    margin_pct: 12.4,
    bank_accounts: [{ account_name: 'HDFC', current_balance: 500000 }],
    items: [
      {
        item_name: 'Marine Ply 18mm',
        qty: 20,
        uom: 'Sheets',
        mrp: 1800,
        unit_rate: 1500,
        last_purchase_cost: 1200,
        min_selling_price: 1350,
      },
    ],
  };

  const sanitized = sanitizeForRole('godown', sample) as Record<string, unknown>;
  const json = JSON.stringify(sanitized);

  assert.equal(sanitized.doc_number, 'DC/26-27/0010');
  for (const forbidden of [
    'mrp',
    'unit_rate',
    'last_purchase_cost',
    'min_selling_price',
    'total_amount',
    'subtotal_taxable',
    'paid_amount',
    'credit_limit',
    'commission_amount',
    'margin_pct',
    'bank_accounts',
  ]) {
    assert.ok(!json.includes(`"${forbidden}"`), `Godown DTO leaked forbidden key: ${forbidden}`);
  }
});

test('Counter DTO hides cost & margin while preserving selling prices', () => {
  const sample = {
    unit_rate: 1500,
    last_purchase_cost: 1200,
    margin_pct: 20,
    commission_amount: 200,
  };
  const out = sanitizeForRole('counter', sample) as Record<string, unknown>;
  assert.equal(out.unit_rate, 1500);
  assert.equal('last_purchase_cost' in out, false);
  assert.equal('margin_pct' in out, false);
  assert.equal('commission_amount' in out, false);
});
