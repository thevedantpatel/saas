import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNicEInvoiceJsonV11, resolveGstStateCode } from './einvoiceJson';

test('resolveGstStateCode extracts state code from GSTIN or state name', () => {
  assert.equal(resolveGstStateCode('24AABCU9603R1ZM', 'Maharashtra'), '24');
  assert.equal(resolveGstStateCode(null, 'Gujarat'), '24');
  assert.equal(resolveGstStateCode('29AABCU9603R1ZM', null), '29');
  assert.equal(resolveGstStateCode('', '', '27'), '27');
});

test('buildNicEInvoiceJsonV11 generates valid NIC v1.1 JSON structure', () => {
  const payload = buildNicEInvoiceJsonV11({
    docNumber: 'INV/26-27/0001',
    docType: 'INV',
    docDateIso: '2026-12-26',
    sellerGstin: '27AABCS1429B1Z1',
    sellerLegalName: 'Apex Ceramics',
    sellerAddress: 'Main Road',
    sellerLocation: 'Pune',
    sellerPin: 411001,
    sellerStateCode: '27',
    buyerGstin: '24AABCU9603R1ZM',
    buyerLegalName: 'Patel Builders',
    buyerAddress: 'SG Highway',
    buyerLocation: 'Ahmedabad',
    buyerPin: 380015,
    buyerStateCode: '24',
    items: [
      {
        itemName: 'Vitrified Tile 2x2',
        hsnCode: '6907',
        qty: 10,
        unit: 'BOX',
        unitPrice: 1000,
        taxableValue: 10000,
        gstRate: 18,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 1800,
        totalItemVal: 11800,
      },
    ],
  });

  assert.equal(payload.Version, '1.1');
  assert.equal(payload.DocDtls.Dt, '26/12/2026');
  assert.equal(payload.SellerDtls.Stcd, '27');
  assert.equal(payload.BuyerDtls.Stcd, '24');
  assert.equal(payload.ValDtls.AssVal, 10000);
  assert.equal(payload.ValDtls.IgstVal, 1800);
  assert.equal(payload.ValDtls.TotInvVal, 11800);
});
