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
  gst_rate?: number | null;
}

export interface TallyVoucherInput {
  voucher_number: string;
  voucher_type: 'receipt' | 'payment' | 'expense' | 'contra';
  book_type?: 'gst' | 'memo' | null;
  voucher_date: string;
  party_name?: string | null;
  account_name: string;
  contra_account_name?: string | null;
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
  const ledgerParents = new Map<string, string>();
  const registerLedger = (name: string, parent: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (!ledgerParents.has(clean)) ledgerParents.set(clean, parent);
  };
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
    const rateSuffix = d.gst_rate && d.gst_rate > 0 ? ` ${d.gst_rate}%` : '';
    const salesLedger = isReturn ? `Sales Returns GST${rateSuffix}` : `Sales GST${rateSuffix}`;

    registerLedger(party, party === 'Cash Sales' ? 'Cash-in-Hand' : 'Sundry Debtors');
    registerLedger(salesLedger, 'Sales Accounts');
    if (cgst > 0) registerLedger('CGST Output', 'Duties & Taxes');
    if (sgst > 0) registerLedger('SGST Output', 'Duties & Taxes');
    if (igst > 0) registerLedger('IGST Output', 'Duties & Taxes');
    if (Math.abs(roundOff) >= 0.01) registerLedger('Round Off', 'Indirect Expenses');

    const lines: LedgerLine[] = isReturn
      ? [
          { ledgerName: salesLedger, isDeemedPositive: 'Yes', amount: -taxable },
          ...(cgst > 0 ? [{ ledgerName: 'CGST Output', isDeemedPositive: 'Yes' as const, amount: -cgst }] : []),
          ...(sgst > 0 ? [{ ledgerName: 'SGST Output', isDeemedPositive: 'Yes' as const, amount: -sgst }] : []),
          ...(igst > 0 ? [{ ledgerName: 'IGST Output', isDeemedPositive: 'Yes' as const, amount: -igst }] : []),
          ...(Math.abs(roundOff) >= 0.01 ? [{ ledgerName: 'Round Off', isDeemedPositive: roundOff > 0 ? 'Yes' as const : 'No' as const, amount: -roundOff }] : []),
          { ledgerName: party, isDeemedPositive: 'No', amount: total },
        ]
      : [
          { ledgerName: party, isDeemedPositive: 'Yes', amount: -total },
          { ledgerName: salesLedger, isDeemedPositive: 'No', amount: taxable },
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

    const accParent = /cash|galla/i.test(v.account_name) ? 'Cash-in-Hand' : 'Bank Accounts';
    registerLedger(v.account_name, accParent);

    if (v.voucher_type === 'receipt') {
      const party = v.party_name || 'Sundry Debtors';
      registerLedger(party, 'Sundry Debtors');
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
      registerLedger(debitLedger, v.voucher_type === 'expense' ? 'Indirect Expenses' : 'Sundry Creditors');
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
    } else if (v.voucher_type === 'contra' && v.contra_account_name) {
      const toParent = /cash|galla/i.test(v.contra_account_name) ? 'Cash-in-Hand' : 'Bank Accounts';
      registerLedger(v.contra_account_name, toParent);
      blocks.push(
        renderVoucherBlock({
          vchType: 'Contra',
          date: v.voucher_date,
          voucherNumber: v.voucher_number,
          partyLedgerName: v.contra_account_name,
          narration: v.narration || 'Cash / Bank transfer',
          lines: [
            { ledgerName: v.contra_account_name, isDeemedPositive: 'Yes', amount: -amt },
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

    registerLedger(p.supplier_name, 'Sundry Creditors');
    registerLedger('Purchase GST', 'Purchase Accounts');
    if (cgst > 0) registerLedger('CGST Input', 'Duties & Taxes');
    if (sgst > 0) registerLedger('SGST Input', 'Duties & Taxes');
    if (igst > 0) registerLedger('IGST Input', 'Duties & Taxes');
    if (Math.abs(roundOff) >= 0.01) registerLedger('Round Off', 'Indirect Expenses');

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

  const masterBlocks = Array.from(ledgerParents.entries()).map(
    ([name, parent]) => `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME="${escXml(name)}" ACTION="Create">
            <NAME>${escXml(name)}</NAME>
            <PARENT>${escXml(parent)}</PARENT>
          </LEDGER>
        </TALLYMESSAGE>`
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escXml(params.companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${masterBlocks.join('\n')}
${blocks.join('\n')}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

  return { xml, voucherCount: blocks.length, skippedMemoCount };
}
