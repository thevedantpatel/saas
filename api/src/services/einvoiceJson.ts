const STATE_CODES: Record<string, string> = {
  'jammu and kashmir': '01',
  'himachal pradesh': '02',
  punjab: '03',
  chandigarh: '04',
  uttarakhand: '05',
  haryana: '06',
  delhi: '07',
  rajasthan: '08',
  'uttar pradesh': '09',
  bihar: '10',
  sikkim: '11',
  'arunachal pradesh': '12',
  nagaland: '13',
  manipur: '14',
  mizoram: '15',
  tripura: '16',
  meghalaya: '17',
  assam: '18',
  'west bengal': '19',
  jharkhand: '20',
  odisha: '21',
  chhattisgarh: '22',
  'madhya pradesh': '23',
  gujarat: '24',
  'dadra and nagar haveli': '26',
  'daman and diu': '26',
  maharashtra: '27',
  karnataka: '29',
  goa: '30',
  lakshadweep: '31',
  kerala: '32',
  'tamil nadu': '33',
  puducherry: '34',
  'andaman and nicobar islands': '35',
  telangana: '36',
  'andhra pradesh': '37',
  ladakh: '38',
};

export function resolveGstStateCode(
  gstin?: string | null,
  stateName?: string | null,
  fallback = '27'
): string {
  const cleanGstin = String(gstin || '').trim().toUpperCase();
  if (/^\d{2}[A-Z0-9]{13}$/.test(cleanGstin) || /^\d{2}/.test(cleanGstin)) {
    const code = Number(cleanGstin.slice(0, 2));
    if (code >= 1 && code <= 38) {
      return String(code).padStart(2, '0');
    }
  }
  const cleanState = String(stateName || '').trim().toLowerCase();
  if (cleanState && STATE_CODES[cleanState]) {
    return STATE_CODES[cleanState];
  }
  return fallback;
}

export interface EInvoiceLineInput {
  itemName: string;
  hsnCode: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discount?: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalItemVal: number;
}

export interface EInvoiceInput {
  docNumber: string;
  docType: 'INV' | 'CRN' | 'DBN';
  docDateIso: string; // YYYY-MM-DD
  sellerGstin: string;
  sellerLegalName: string;
  sellerAddress: string;
  sellerLocation: string;
  sellerPin: number;
  sellerStateCode: string;
  buyerGstin: string;
  buyerLegalName: string;
  buyerAddress: string;
  buyerLocation: string;
  buyerPin: number;
  buyerStateCode: string;
  items: EInvoiceLineInput[];
}

function fmtNicDate(isoDate: string): string {
  const [y, m, d] = String(isoDate || '').slice(0, 10).split('-');
  if (!y || !m || !d) return '01/04/2026';
  return `${d}/${m}/${y}`;
}

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Builds an official NIC E-Invoice v1.1 JSON payload suitable for free manual
 * upload on einvoice1.gst.gov.in (no GSP fee required).
 */
export function buildNicEInvoiceJsonV11(input: EInvoiceInput) {
  let assVal = 0;
  let cgstVal = 0;
  let sgstVal = 0;
  let igstVal = 0;
  let totInvVal = 0;

  const ItemList = input.items.map((it, idx) => {
    const qty = r2(it.qty || 1);
    const assAmt = r2(it.taxableValue);
    const cgstAmt = r2(it.cgstAmount);
    const sgstAmt = r2(it.sgstAmount);
    const igstAmt = r2(it.igstAmount);
    const totItemVal = r2(it.totalItemVal || assAmt + cgstAmt + sgstAmt + igstAmt);
    assVal += assAmt;
    cgstVal += cgstAmt;
    sgstVal += sgstAmt;
    igstVal += igstAmt;
    totInvVal += totItemVal;

    return {
      SlNo: String(idx + 1),
      PrdDesc: it.itemName.slice(0, 300),
      IsServc: 'N',
      HsnCd: String(it.hsnCode || '6907').replace(/\D/g, '').slice(0, 8) || '6907',
      Qty: qty,
      Unit: String(it.unit || 'NOS').toUpperCase().slice(0, 8),
      UnitPrice: r2(it.unitPrice),
      TotAmt: r2(it.unitPrice * qty),
      Discount: r2(it.discount || 0),
      AssAmt: assAmt,
      GstRt: r2(it.gstRate),
      IgstAmt: igstAmt,
      CgstAmt: cgstAmt,
      SgstAmt: sgstAmt,
      TotItemVal: totItemVal,
    };
  });

  const roundedGrand = Math.round(totInvVal);
  const rndOffAmt = r2(roundedGrand - totInvVal);

  return {
    Version: '1.1',
    TranDtls: {
      TaxSch: 'GST',
      SupTyp: 'B2B',
      RegRev: 'N',
      IgstOnIntra: 'N',
    },
    DocDtls: {
      Typ: input.docType,
      No: input.docNumber.slice(0, 16),
      Dt: fmtNicDate(input.docDateIso),
    },
    SellerDtls: {
      Gstin: input.sellerGstin,
      LglNm: input.sellerLegalName.slice(0, 100),
      Addr1: (input.sellerAddress || input.sellerLocation || 'Main Road').slice(0, 100),
      Loc: (input.sellerLocation || 'City').slice(0, 50),
      Pin: input.sellerPin,
      Stcd: input.sellerStateCode,
    },
    BuyerDtls: {
      Gstin: input.buyerGstin,
      LglNm: input.buyerLegalName.slice(0, 100),
      Pos: input.buyerStateCode,
      Addr1: (input.buyerAddress || input.buyerLocation || 'Market').slice(0, 100),
      Loc: (input.buyerLocation || 'City').slice(0, 50),
      Pin: input.buyerPin,
      Stcd: input.buyerStateCode,
    },
    ItemList,
    ValDtls: {
      AssVal: r2(assVal),
      CgstVal: r2(cgstVal),
      SgstVal: r2(sgstVal),
      IgstVal: r2(igstVal),
      RndOffAmt: rndOffAmt,
      TotInvVal: roundedGrand,
    },
  };
}
