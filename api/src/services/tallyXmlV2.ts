export function escXml(v: string | number | null | undefined): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtTallyDate(dateStr: string): string {
  return String(dateStr || '').slice(0, 10).replace(/-/g, '');
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface TallyDocInput {
  doc_number: string | null;
  doc_type: 'invoice' | 'return' | 'challan';
  book_type?: 'gst' | 'memo' | null;
  created_at: string;
  party_name: string;
  party_gstin?: string | null;
  subtotal_taxable: number;
  total_cgst: number;
  total_sgst: number;
  total_igst: number;
  total_amount: number;
  narration?: string | null;
}

export interface TallyVoucherInput {
  voucher_number: string;
  voucher_type: 'receipt' | 'payment' | 'expense' | 'contra';
  book_type?: 'gst' | 'memo' | null;
  voucher_date: string;
  party_name?: string | null;
  account_name: string;
  expense_category?: string | null;
  amount: number;
  narration?: string | null;
}

export interface TallyPurchaseInput {
  bill_number: string;
  bill_date: string;
  supplier_name: string;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
}

interface LedgerLine {
  ledgerName: string;
  isDeemedPositive: 'Yes' | 'No';
  amount: number;
}

function renderVoucherBlock(opts: {
  vchType: string;
  date: string;
  voucherNumber: string;
  partyLedgerName: string;
  narration?: string | null;
  lines: LedgerLine[];
}): string {
  // Strictly assert double-entry balance === 0.00 before exporting to Tally Prime
  const sum = r2(opts.lines.reduce((acc, l) => acc + l.amount, 0));
  if (Math.abs(sum) >= 0.01) {
    throw new Error(`Tally voucher ${opts.voucherNumber} is unbalanced by ${sum}`);
  }

  const linesXml = opts.lines
    .map(
      (l) => `            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escXml(l.ledgerName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${l.isDeemedPositive}</ISDEEMEDPOSITIVE>
              <AMOUNT>${l.amount.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>`
    )
    .join('\n');

  return `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${escXml(opts.vchType)}" ACTION="Create">
            <DATE>${escXml(fmtTallyDate(opts.date))}</DATE>
            <VOUCHERTYPENAME>${escXml(opts.vchType)}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${escXml(opts.voucherNumber)}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>${escXml(opts.partyLedgerName)}</PARTYLEDGERNAME>${opts.narration ? `\n            <NARRATION>${escXml(opts.narration)}</NARRATION>` : ''}
${linesXml}
          </VOUCHER>
        </TALLYMESSAGE>`;
}

/**
 * Generates Tally Prime XML v2 containing STRICTLY book_type = 'gst' vouchers
 * (Sales, Credit Note, Receipt, Payment, Purchase). Every voucher is asserted
 * to satisfy SUM(amounts) === 0.00.
 */
export function buildTallyXmlV2(params: {
  companyName: string;
  docs: TallyDocInput[];
  vouchers: TallyVoucherInput[];
  purchases?: TallyPurchaseInput[];
}): { xml: string; voucherCount: number; skippedMemoCount: number } {
  const blocks: string[] = [];
  let skippedMemoCount = 0;

  for (const d of params.docs) {
    // STRICT Dual-Book isolation: NEVER leak memo/challan records to Tally XML
    if (d.book_type === 'memo' || d.doc_type === 'challan') {
      skippedMemoCount += 1;
      continue;
    }
    const party = d.party_name || 'Cash Sales';
    const taxable = r2(Number(d.subtotal_taxable || 0));
    const cgst = r2(Number(d.total_cgst || 0));
    const sgst = r2(Number(d.total_sgst || 0));
    const igst = r2(Number(d.total_igst || 0));
    const computedTotal = r2(taxable + cgst + sgst + igst);
    const total = r2(Number(d.total_amount || computedTotal));
    if (total <= 0) continue;

    const roundOff = r2(total - computedTotal);
    const isReturn = d.doc_type === 'return';

    const lines: LedgerLine[] = isReturn
      ? [
          { ledgerName: 'Sales Returns GST', isDeemedPositive: 'Yes', amount: -taxable },
          ...(cgst > 0 ? [{ ledgerName: 'CGST Output', isDeemedPositive: 'Yes' as const, amount: -cgst }] : []),
          ...(sgst > 0 ? [{ ledgerName: 'SGST Output', isDeemedPositive: 'Yes' as const, amount: -sgst }] : []),
          ...(igst > 0 ? [{ ledgerName: 'IGST Output', isDeemedPositive: 'Yes' as const, amount: -igst }] : []),
          ...(Math.abs(roundOff) >= 0.01 ? [{ ledgerName: 'Round Off', isDeemedPositive: roundOff > 0 ? 'Yes' as const : 'No' as const, amount: -roundOff }] : []),
          { ledgerName: party, isDeemedPositive: 'No', amount: total },
        ]
      : [
          { ledgerName: party, isDeemedPositive: 'Yes', amount: -total },
          { ledgerName: 'Sales GST', isDeemedPositive: 'No', amount: taxable },
          ...(cgst > 0 ? [{ ledgerName: 'CGST Output', isDeemedPositive: 'No' as const, amount: cgst }] : []),
          ...(sgst > 0 ? [{ ledgerName: 'SGST Output', isDeemedPositive: 'No' as const, amount: sgst }] : []),
          ...(igst > 0 ? [{ ledgerName: 'IGST Output', isDeemedPositive: 'No' as const, amount: igst }] : []),
          ...(Math.abs(roundOff) >= 0.01 ? [{ ledgerName: 'Round Off', isDeemedPositive: roundOff > 0 ? 'No' as const : 'Yes' as const, amount: roundOff }] : []),
        ];

    blocks.push(
      renderVoucherBlock({
        vchType: isReturn ? 'Credit Note' : 'Sales',
        date: d.created_at,
        voucherNumber: d.doc_number || 'INV',
        partyLedgerName: party,
        narration: d.narration,
        lines,
      })
    );
  }

  for (const v of params.vouchers) {
    if (v.book_type === 'memo') {
      skippedMemoCount += 1;
      continue;
    }
    const amt = r2(Number(v.amount || 0));
    if (amt <= 0) continue;

    if (v.voucher_type === 'receipt') {
      const party = v.party_name || 'Sundry Debtors';
      blocks.push(
        renderVoucherBlock({
          vchType: 'Receipt',
          date: v.voucher_date,
          voucherNumber: v.voucher_number,
          partyLedgerName: party,
          narration: v.narration,
          lines: [
            { ledgerName: v.account_name, isDeemedPositive: 'Yes', amount: -amt },
            { ledgerName: party, isDeemedPositive: 'No', amount: amt },
          ],
        })
      );
    } else if (v.voucher_type === 'payment' || v.voucher_type === 'expense') {
      const debitLedger =
        v.voucher_type === 'expense'
          ? v.expense_category || 'Indirect Expenses'
          : v.party_name || 'Sundry Creditors';
      blocks.push(
        renderVoucherBlock({
          vchType: 'Payment',
          date: v.voucher_date,
          voucherNumber: v.voucher_number,
          partyLedgerName: debitLedger,
          narration: v.narration,
          lines: [
            { ledgerName: debitLedger, isDeemedPositive: 'Yes', amount: -amt },
            { ledgerName: v.account_name, isDeemedPositive: 'No', amount: amt },
          ],
        })
      );
    }
  }

  for (const p of params.purchases || []) {
    const taxable = r2(Number(p.taxable_amount || 0));
    const cgst = r2(Number(p.cgst_amount || 0));
    const sgst = r2(Number(p.sgst_amount || 0));
    const igst = r2(Number(p.igst_amount || 0));
    const computedTotal = r2(taxable + cgst + sgst + igst);
    const total = r2(Number(p.total_amount || computedTotal));
    if (total <= 0) continue;
    const roundOff = r2(total - computedTotal);

    blocks.push(
      renderVoucherBlock({
        vchType: 'Purchase',
        date: p.bill_date,
        voucherNumber: p.bill_number,
        partyLedgerName: p.supplier_name,
        lines: [
          { ledgerName: 'Purchase GST', isDeemedPositive: 'Yes', amount: -taxable },
          ...(cgst > 0 ? [{ ledgerName: 'CGST Input', isDeemedPositive: 'Yes' as const, amount: -cgst }] : []),
          ...(sgst > 0 ? [{ ledgerName: 'SGST Input', isDeemedPositive: 'Yes' as const, amount: -sgst }] : []),
          ...(igst > 0 ? [{ ledgerName: 'IGST Input', isDeemedPositive: 'Yes' as const, amount: -igst }] : []),
          ...(Math.abs(roundOff) >= 0.01 ? [{ ledgerName: 'Round Off', isDeemedPositive: roundOff > 0 ? 'Yes' as const : 'No' as const, amount: -roundOff }] : []),
          { ledgerName: p.supplier_name, isDeemedPositive: 'No', amount: total },
        ],
      })
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escXml(params.companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${blocks.join('\n')}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

  return { xml, voucherCount: blocks.length, skippedMemoCount };
}
