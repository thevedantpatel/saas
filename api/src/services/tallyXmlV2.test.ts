import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTallyXmlV2 } from './tallyXmlV2';

test('Tally XML v2 balances every voucher to 0.00, escapes XML entities, and excludes memo records', () => {
  const { xml, voucherCount, skippedMemoCount } = buildTallyXmlV2({
    companyName: 'Mehta & Sons <Tiles>',
    docs: [
      {
        doc_number: 'INV/26-27/0042',
        doc_type: 'invoice',
        book_type: 'gst',
        created_at: '2026-12-26T10:00:00Z',
        party_name: 'Sharma & Co.',
        subtotal_taxable: 10000,
        total_cgst: 900,
        total_sgst: 900,
        total_igst: 0,
        total_amount: 11800,
      },
      {
        doc_number: 'DC/26-27/0099',
        doc_type: 'challan',
        book_type: 'memo',
        created_at: '2026-12-26T11:00:00Z',
        party_name: 'Secret Memo Party',
        subtotal_taxable: 50000,
        total_cgst: 0,
        total_sgst: 0,
        total_igst: 0,
        total_amount: 50000,
      },
    ],
    vouchers: [
      {
        voucher_number: 'RCP/26-27/0001',
        voucher_type: 'receipt',
        book_type: 'gst',
        voucher_date: '2026-12-26',
        party_name: 'Sharma & Co.',
        account_name: 'HDFC Current',
        amount: 5000,
      },
      {
        voucher_number: 'RCP/26-27/0002',
        voucher_type: 'receipt',
        book_type: 'memo',
        voucher_date: '2026-12-26',
        party_name: 'Cash Memo Buyer',
        account_name: 'Cash Counter (Galla)',
        amount: 2000,
      },
    ],
    purchases: [
      {
        bill_number: 'PUR-01',
        bill_date: '2026-12-25',
        supplier_name: 'Kajaria Ceramics',
        taxable_amount: 20000,
        cgst_amount: 1800,
        sgst_amount: 1800,
        igst_amount: 0,
        total_amount: 23600,
      },
    ],
  });

  assert.equal(voucherCount, 3);
  assert.equal(skippedMemoCount, 2);
  assert.ok(xml.includes('Mehta &amp; Sons &lt;Tiles&gt;'));
  assert.ok(xml.includes('Sharma &amp; Co.'));
  assert.ok(!xml.includes('Secret Memo Party'));
  assert.ok(!xml.includes('Cash Memo Buyer'));

  // Verify every VOUCHER sums to 0.00
  const voucherBlocks = xml.match(/<VOUCHER[\s\S]*?<\/VOUCHER>/g) || [];
  assert.equal(voucherBlocks.length, 3);
  for (const block of voucherBlocks) {
    const amounts = Array.from(block.matchAll(/<AMOUNT>(-?\d+\.\d{2})<\/AMOUNT>/g)).map((m) =>
      Number(m[1])
    );
    const sum = Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100;
    assert.equal(sum, 0);
  }
});
