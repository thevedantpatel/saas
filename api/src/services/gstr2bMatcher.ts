export interface Gstr2bInvoice {
  supplier_gstin: string;
  inv_number: string;
  taxable_amount: number;
  tax_amount: number;
  total_amount: number;
}

export interface Gstr2bMatchRow {
  supplier_gstin: string;
  inv_number: string;
  status: 'matched' | 'mismatch' | 'missing_in_books' | 'missing_in_2b';
  books_total: number | null;
  portal_total: number | null;
  diff: number | null;
}

export function normalizeInvNumber(inv: string): string {
  return String(inv || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+/, '');
}

/**
 * Matches uploaded Govt GSTR-2B invoices against books purchase bills.
 * Key = (supplier_gstin, normalized_inv_no). Tolerance = ±₹2.00 rounding difference.
 */
export function reconcileGstr2b(books: Gstr2bInvoice[], portal: Gstr2bInvoice[]) {
  const bookMap = new Map<string, Gstr2bInvoice>();
  for (const b of books) {
    const key = `${String(b.supplier_gstin || '').toUpperCase().trim()}|${normalizeInvNumber(b.inv_number)}`;
    bookMap.set(key, b);
  }

  const seenKeys = new Set<string>();
  const rows: Gstr2bMatchRow[] = [];

  for (const p of portal) {
    const key = `${String(p.supplier_gstin || '').toUpperCase().trim()}|${normalizeInvNumber(p.inv_number)}`;
    seenKeys.add(key);
    const b = bookMap.get(key);
    if (!b) {
      rows.push({
        supplier_gstin: p.supplier_gstin,
        inv_number: p.inv_number,
        status: 'missing_in_books',
        books_total: null,
        portal_total: p.total_amount,
        diff: null,
      });
      continue;
    }
    const diff = Math.round((Number(b.total_amount) - Number(p.total_amount)) * 100) / 100;
    rows.push({
      supplier_gstin: p.supplier_gstin,
      inv_number: p.inv_number,
      status: Math.abs(diff) <= 2 ? 'matched' : 'mismatch',
      books_total: b.total_amount,
      portal_total: p.total_amount,
      diff,
    });
  }

  for (const [key, b] of bookMap.entries()) {
    if (!seenKeys.has(key)) {
      rows.push({
        supplier_gstin: b.supplier_gstin,
        inv_number: b.inv_number,
        status: 'missing_in_2b',
        books_total: b.total_amount,
        portal_total: null,
        diff: null,
      });
    }
  }

  const summary = {
    matched: rows.filter((r) => r.status === 'matched').length,
    mismatch: rows.filter((r) => r.status === 'mismatch').length,
    missing_in_books: rows.filter((r) => r.status === 'missing_in_books').length,
    missing_in_2b: rows.filter((r) => r.status === 'missing_in_2b').length,
  };

  return { summary, rows };
}
