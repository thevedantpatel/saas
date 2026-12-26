export interface EwayBillInput {
  docNumber: string;
  docType: 'INV' | 'CHL';
  docDateIso: string; // YYYY-MM-DD
  fromGstin: string;
  fromTrdName: string;
  fromAddr1?: string | null;
  fromPlace?: string | null;
  fromPincode?: number;
  fromStateCode: number;
  toGstin?: string | null;
  toTrdName: string;
  toAddr1?: string | null;
  toPlace?: string | null;
  toPincode?: number;
  toStateCode: number;
  transporterId?: string | null;
  transporterName?: string | null;
  vehicleNo?: string | null;
  transDistance?: number;
  items: Array<{
    productName: string;
    hsnCode: string;
    quantity: number;
    qtyUnit: string;
    taxableAmount: number;
    cgstRate: number;
    sgstRate: number;
    igstRate: number;
  }>;
}

function toDmy(iso: string): string {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-');
  if (!y || !m || !d) return '01/01/2026';
  return `${d}/${m}/${y}`;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Generates free Govt E-Way Bill Portal JSON v1.03 ready to upload on ewaybillgst.gov.in.
 */
export function buildEwayBillJsonV103(input: EwayBillInput) {
  const totalValue = r2(input.items.reduce((s, i) => s + Number(i.taxableAmount || 0), 0));
  const cgstValue = r2(input.items.reduce((s, i) => s + (i.taxableAmount * i.cgstRate) / 100, 0));
  const sgstValue = r2(input.items.reduce((s, i) => s + (i.taxableAmount * i.sgstRate) / 100, 0));
  const igstValue = r2(input.items.reduce((s, i) => s + (i.taxableAmount * i.igstRate) / 100, 0));
  const totInvValue = r2(totalValue + cgstValue + sgstValue + igstValue);

  return {
    version: '1.0.0621',
    billLists: [
      {
        userGstin: input.fromGstin || 'URP',
        supplyType: 'O',
        subSupplyType: '1',
        docType: input.docType,
        docNo: input.docNumber,
        docDate: toDmy(input.docDateIso),
        transType: 1,
        fromGstin: input.fromGstin || 'URP',
        fromTrdName: input.fromTrdName,
        fromAddr1: input.fromAddr1 || '',
        fromPlace: input.fromPlace || '',
        fromPincode: input.fromPincode || 440001,
        fromStateCode: input.fromStateCode || 27,
        actFromStateCode: input.fromStateCode || 27,
        toGstin: input.toGstin || 'URP',
        toTrdName: input.toTrdName,
        toAddr1: input.toAddr1 || '',
        toPlace: input.toPlace || '',
        toPincode: input.toPincode || 440001,
        toStateCode: input.toStateCode || 27,
        actToStateCode: input.toStateCode || 27,
        totalValue,
        cgstValue,
        sgstValue,
        igstValue,
        cessValue: 0,
        totInvValue,
        transMode: 1,
        transDistance: input.transDistance || 25,
        transporterName: input.transporterName || '',
        transporterId: input.transporterId || '',
        vehicleNo: (input.vehicleNo || '').replace(/\s+/g, '').toUpperCase(),
        vehicleType: 'R',
        itemList: input.items.map((it, idx) => ({
          itemNo: idx + 1,
          productName: it.productName,
          productDesc: it.productName,
          hsnCode: Number(String(it.hsnCode || '0').replace(/\D/g, '').slice(0, 8) || 0),
          quantity: Number(it.quantity),
          qtyUnit: String(it.qtyUnit || 'NOS').toUpperCase().slice(0, 3),
          taxableAmount: r2(it.taxableAmount),
          sgstRate: it.sgstRate,
          cgstRate: it.cgstRate,
          igstRate: it.igstRate,
          cessRate: 0,
        })),
      },
    ],
  };
}
