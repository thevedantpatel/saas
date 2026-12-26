import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEwayBillJsonV103 } from './ewayBillJson';

test('builds valid Govt E-Way Bill JSON v1.03 with DD/MM/YYYY date and exact tax totals', () => {
  const json = buildEwayBillJsonV103({
    docNumber: 'INV/26-27/0042',
    docType: 'INV',
    docDateIso: '2026-12-26',
    fromGstin: '27AAPFU0939F1ZV',
    fromTrdName: 'CounterSlate Traders',
    fromStateCode: 27,
    toGstin: '27BBBBB1111B1Z5',
    toTrdName: 'Sharma Interiors',
    toStateCode: 27,
    vehicleNo: 'mh 31 ab 1234',
    items: [
      {
        productName: 'Marine Ply 18mm',
        hsnCode: '4412',
        quantity: 20,
        qtyUnit: 'PCS',
        taxableAmount: 50000,
        cgstRate: 9,
        sgstRate: 9,
        igstRate: 0,
      },
    ],
  });

  const bill = json.billLists[0];
  assert.equal(bill.docDate, '26/12/2026');
  assert.equal(bill.supplyType, 'O');
  assert.equal(bill.subSupplyType, '1');
  assert.equal(bill.vehicleNo, 'MH31AB1234');
  assert.equal(bill.totalValue, 50000);
  assert.equal(bill.cgstValue, 4500);
  assert.equal(bill.sgstValue, 4500);
  assert.equal(bill.totInvValue, 59000);
  assert.equal(bill.itemList[0].hsnCode, 4412);
});
