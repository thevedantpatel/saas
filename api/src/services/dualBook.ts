export type AgingBucket = 'current' | '0-15' | '16-30' | '31-60' | '60+';

export function classifyAgingBucket(daysOverdue: number): AgingBucket {
  if (daysOverdue <= 0) return 'current';
  if (daysOverdue <= 15) return '0-15';
  if (daysOverdue <= 30) return '16-30';
  if (daysOverdue <= 60) return '31-60';
  return '60+';
}

export interface DualBookDocInput {
  id: string;
  doc_type: 'challan' | 'invoice' | 'return';
  book_type: 'gst' | 'memo';
  total_amount: number;
  paid_amount?: number;
}

export interface DualBookVoucherInput {
  voucher_type: 'receipt' | 'payment' | 'expense' | 'contra';
  book_type: 'gst' | 'memo';
  amount: number;
  approval_status?: string;
}

export interface DualBookDcLinkInput {
  dc_document_id: string;
  invoice_document_id: string;
  converted_amount: number;
}

export interface DualBookSummary {
  gstBilled: number;
  gstCollected: number;
  gstDue: number;
  memoBilled: number;
  memoConvertedOut: number;
  memoCollected: number;
  memoDue: number;
  combinedDue: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes Dual-Book totals with ZERO double-counting:
 * When a Memo DC is converted to a GST Invoice, its converted_amount is subtracted
 * from Memo receivables so Combined Due equals GST Due + remaining unbilled Memo Due.
 */
export function computeDualBookSummary(
  docs: DualBookDocInput[],
  vouchers: DualBookVoucherInput[],
  dcLinks: DualBookDcLinkInput[],
  openingBalance = 0
): DualBookSummary {
  let gstBilled = 0;
  let memoBilled = 0;

  for (const d of docs) {
    const sign = d.doc_type === 'return' ? -1 : 1;
    if (d.book_type === 'gst') {
      gstBilled += sign * Number(d.total_amount || 0);
    } else {
      memoBilled += sign * Number(d.total_amount || 0);
    }
  }

  let memoConvertedOut = 0;
  for (const l of dcLinks) {
    memoConvertedOut += Number(l.converted_amount || 0);
  }

  let gstCollected = 0;
  let memoCollected = 0;
  for (const v of vouchers) {
    if (v.approval_status && v.approval_status !== 'approved') continue;
    if (v.voucher_type === 'receipt') {
      if (v.book_type === 'gst') gstCollected += Number(v.amount || 0);
      else memoCollected += Number(v.amount || 0);
    } else if (v.voucher_type === 'payment') {
      if (v.book_type === 'gst') gstCollected -= Number(v.amount || 0);
      else memoCollected -= Number(v.amount || 0);
    }
  }

  const gstDue = round2(gstBilled - gstCollected);
  const memoDue = round2(memoBilled - memoConvertedOut - memoCollected);
  const combinedDue = round2(Number(openingBalance || 0) + gstDue + memoDue);

  return {
    gstBilled: round2(gstBilled),
    gstCollected: round2(gstCollected),
    gstDue,
    memoBilled: round2(memoBilled),
    memoConvertedOut: round2(memoConvertedOut),
    memoCollected: round2(memoCollected),
    memoDue,
    combinedDue,
  };
}

/**
 * Calculates remaining pending quantity on a Delivery Challan item after partial conversion.
 */
export function computePendingDcQty(originalQty: number, convertedQty: number): number {
  return Math.max(0, Math.round((Number(originalQty || 0) - Number(convertedQty || 0)) * 1000) / 1000);
}
