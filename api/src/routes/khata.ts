import { Router, Response } from 'express';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/dbErrors';
import { classifyAgingBucket, computeDualBookSummary } from '../services/dualBook';

export const khataRouter = Router();

function istToday(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// GET /khata/outstandings?book=combined|gst|memo&bucket=all|overdue|0-15|16-30|31-60|60+
khataRouter.get('/outstandings', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, role } = req.staff!;
  const requestedBook = String(req.query.book || 'combined');
  const book: 'combined' | 'gst' | 'memo' =
    (role as string) === 'ca_readonly'
      ? 'gst'
      : requestedBook === 'gst' || requestedBook === 'memo'
        ? requestedBook
        : 'combined';
  const bucketFilter = String(req.query.bucket || 'all');
  const todayStr = istToday();
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

  const [docsRes, linksRes] = await Promise.all([
    supabase
      .from('documents')
      .select(
        'id, doc_number, doc_type, book_type, party_id, total_amount, paid_amount, payment_status, due_date, conversion_status, created_at, parties!documents_party_id_fkey(name, phone, party_type, credit_days)'
      )
      .eq('client_id', clientId)
      .eq('status', 'approved')
      .in('doc_type', ['invoice', 'challan'])
      .order('created_at', { ascending: true }),
    supabase
      .from('dc_invoice_links')
      .select('dc_document_id, converted_amount')
      .eq('client_id', clientId),
  ]);

  if (isMissingSchemaError(docsRes.error) || isMissingSchemaError(linksRes.error)) {
    res.json({
      ok: true,
      migrationPending: true,
      book,
      buckets: { current: 0, '0-15': 0, '16-30': 0, '31-60': 0, '60+': 0, total: 0 },
      bills: [],
      parties: [],
    });
    return;
  }

  const convertedByDc = new Map<string, number>();
  for (const link of linksRes.data || []) {
    const prev = convertedByDc.get(link.dc_document_id) || 0;
    convertedByDc.set(link.dc_document_id, prev + Number(link.converted_amount || 0));
  }

  const buckets: Record<string, number> = {
    current: 0,
    '0-15': 0,
    '16-30': 0,
    '31-60': 0,
    '60+': 0,
    total: 0,
  };

  const billRows: Array<Record<string, unknown>> = [];
  const partyMap = new Map<
    string,
    {
      party_id: string;
      party_name: string;
      party_phone: string | null;
      party_type: string | null;
      gst_due: number;
      memo_due: number;
      total_due: number;
      overdue_due: number;
      bill_count: number;
      max_days_overdue: number;
    }
  >();

  for (const doc of docsRes.data || []) {
    const docBook: 'gst' | 'memo' = doc.book_type === 'memo' ? 'memo' : 'gst';
    if (book !== 'combined' && docBook !== book) continue;

    const convertedAmt = doc.doc_type === 'challan' ? convertedByDc.get(doc.id) || 0 : 0;
    const rawDue =
      Number(doc.total_amount || 0) - Number(doc.paid_amount || 0) - convertedAmt;
    if (rawDue <= 0.01) continue;

    const partyObj = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
    const creditDays = Number(partyObj?.credit_days ?? 15);
    const createdDateStr = String(doc.created_at).slice(0, 10);
    const dueDateStr = doc.due_date
      ? String(doc.due_date).slice(0, 10)
      : new Date(new Date(`${createdDateStr}T00:00:00Z`).getTime() + creditDays * 86400000)
          .toISOString()
          .slice(0, 10);
    const dueMs = new Date(`${dueDateStr}T00:00:00Z`).getTime();
    const daysOverdue = Math.floor((todayMs - dueMs) / 86400000);
    const agingBucket = classifyAgingBucket(daysOverdue);

    buckets[agingBucket] = Math.round(((buckets[agingBucket] || 0) + rawDue) * 100) / 100;
    buckets.total = Math.round((buckets.total + rawDue) * 100) / 100;

    const matchBucket =
      bucketFilter === 'all' ||
      (bucketFilter === 'overdue' && daysOverdue > 0) ||
      bucketFilter === agingBucket;

    if (matchBucket) {
      billRows.push({
        id: doc.id,
        doc_number: doc.doc_number,
        doc_type: doc.doc_type,
        book_type: docBook,
        party_id: doc.party_id,
        party_name: partyObj?.name || 'Party',
        party_phone: partyObj?.phone || null,
        total_amount: Number(doc.total_amount || 0),
        paid_amount: Number(doc.paid_amount || 0),
        converted_amount: convertedAmt,
        balance_due: Math.round(rawDue * 100) / 100,
        due_date: dueDateStr,
        days_overdue: Math.max(0, daysOverdue),
        aging_bucket: agingBucket,
        created_at: doc.created_at,
      });

      const prevP = partyMap.get(doc.party_id) || {
        party_id: doc.party_id,
        party_name: partyObj?.name || 'Party',
        party_phone: partyObj?.phone || null,
        party_type: partyObj?.party_type || null,
        gst_due: 0,
        memo_due: 0,
        total_due: 0,
        overdue_due: 0,
        bill_count: 0,
        max_days_overdue: 0,
      };
      if (docBook === 'gst') prevP.gst_due = Math.round((prevP.gst_due + rawDue) * 100) / 100;
      else prevP.memo_due = Math.round((prevP.memo_due + rawDue) * 100) / 100;
      prevP.total_due = Math.round((prevP.total_due + rawDue) * 100) / 100;
      if (daysOverdue > 0) {
        prevP.overdue_due = Math.round((prevP.overdue_due + rawDue) * 100) / 100;
      }
      prevP.bill_count += 1;
      prevP.max_days_overdue = Math.max(prevP.max_days_overdue, Math.max(0, daysOverdue));
      partyMap.set(doc.party_id, prevP);
    }
  }

  const parties = Array.from(partyMap.values()).sort((a, b) => b.total_due - a.total_due);

  res.json({
    ok: true,
    book,
    today: todayStr,
    buckets,
    bills: billRows,
    parties,
  });
});

// GET /khata/daybook?date=YYYY-MM-DD&book=combined|gst|memo
khataRouter.get('/daybook', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, role } = req.staff!;
  const dateStr = String(req.query.date || istToday()).slice(0, 10);
  const requestedBook = String(req.query.book || 'combined');
  const book: 'combined' | 'gst' | 'memo' =
    (role as string) === 'ca_readonly'
      ? 'gst'
      : requestedBook === 'gst' || requestedBook === 'memo'
        ? requestedBook
        : 'combined';

  const dayStart = `${dateStr}T00:00:00+05:30`;
  const dayEnd = `${dateStr}T23:59:59+05:30`;

  const [docsRes, vchRes] = await Promise.all([
    supabase
      .from('documents')
      .select('id, doc_number, doc_type, book_type, total_amount, created_at, parties!documents_party_id_fkey(name)')
      .eq('client_id', clientId)
      .eq('status', 'approved')
      .gte('created_at', dayStart)
      .lte('created_at', dayEnd)
      .order('created_at', { ascending: false }),
    supabase
      .from('vouchers')
      .select(
        'id, voucher_number, voucher_type, book_type, payment_mode, amount, approval_status, expense_category, narration, created_at, parties(name), bank_accounts!vouchers_bank_account_id_fkey(account_name)'
      )
      .eq('client_id', clientId)
      .eq('voucher_date', dateStr)
      .order('created_at', { ascending: false }),
  ]);

  if (isMissingSchemaError(docsRes.error) || isMissingSchemaError(vchRes.error)) {
    res.json({
      ok: true,
      migrationPending: true,
      date: dateStr,
      book,
      summary: { totalSales: 0, totalReturns: 0, totalReceipts: 0, totalPayments: 0, totalExpenses: 0 },
      entries: [],
    });
    return;
  }

  let totalSales = 0;
  let totalReturns = 0;
  let totalReceipts = 0;
  let totalPayments = 0;
  let totalExpenses = 0;
  const entries: Array<Record<string, unknown>> = [];

  for (const d of docsRes.data || []) {
    const dBook = d.book_type === 'memo' ? 'memo' : 'gst';
    if (book !== 'combined' && dBook !== book) continue;
    const amt = Number(d.total_amount || 0);
    if (d.doc_type === 'return') totalReturns += amt;
    else totalSales += amt;
    const pObj = Array.isArray(d.parties) ? d.parties[0] : d.parties;
    entries.push({
      id: d.id,
      kind: d.doc_type,
      ref_number: d.doc_number,
      book_type: dBook,
      party_name: pObj?.name || 'Party',
      mode: d.doc_type === 'invoice' ? 'GST Bill' : d.doc_type === 'return' ? 'Credit Note' : 'DC / Memo',
      debit: d.doc_type === 'return' ? 0 : amt,
      credit: d.doc_type === 'return' ? amt : 0,
      created_at: d.created_at,
    });
  }

  for (const v of vchRes.data || []) {
    const vBook = v.book_type === 'memo' ? 'memo' : 'gst';
    if (book !== 'combined' && vBook !== book) continue;
    if (v.approval_status !== 'approved') continue;
    const amt = Number(v.amount || 0);
    if (v.voucher_type === 'receipt') totalReceipts += amt;
    else if (v.voucher_type === 'payment') totalPayments += amt;
    else if (v.voucher_type === 'expense') totalExpenses += amt;
    const pObj = Array.isArray(v.parties) ? v.parties[0] : v.parties;
    const bObj = Array.isArray(v.bank_accounts) ? v.bank_accounts[0] : v.bank_accounts;
    entries.push({
      id: v.id,
      kind: v.voucher_type,
      ref_number: v.voucher_number,
      book_type: vBook,
      party_name: pObj?.name || v.expense_category || bObj?.account_name || 'Counter',
      mode: `${String(v.payment_mode || '').toUpperCase()}${bObj?.account_name ? ` · ${bObj.account_name}` : ''}`,
      debit: v.voucher_type === 'payment' || v.voucher_type === 'expense' ? amt : 0,
      credit: v.voucher_type === 'receipt' ? amt : 0,
      narration: v.narration,
      created_at: v.created_at,
    });
  }

  entries.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  res.json({
    ok: true,
    date: dateStr,
    book,
    summary: {
      totalSales: Math.round(totalSales * 100) / 100,
      totalReturns: Math.round(totalReturns * 100) / 100,
      totalReceipts: Math.round(totalReceipts * 100) / 100,
      totalPayments: Math.round(totalPayments * 100) / 100,
      totalExpenses: Math.round(totalExpenses * 100) / 100,
    },
    entries,
  });
});

// GET /khata/party/:partyId?book=combined|gst|memo&from=&to=
khataRouter.get('/party/:partyId', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, role } = req.staff!;
  const partyId = String(req.params.partyId);
  const requestedBook = String(req.query.book || 'combined');
  const book: 'combined' | 'gst' | 'memo' =
    (role as string) === 'ca_readonly'
      ? 'gst'
      : requestedBook === 'gst' || requestedBook === 'memo'
        ? requestedBook
        : 'combined';
  const fromDate = String(req.query.from || '');
  const toDate = String(req.query.to || '');

  const [partyRes, docsRes, vchRes, linksRes] = await Promise.all([
    supabase.from('parties').select('*').eq('id', partyId).eq('client_id', clientId).maybeSingle(),
    supabase
      .from('documents')
      .select('id, doc_number, doc_type, book_type, total_amount, paid_amount, payment_status, conversion_status, created_at, return_note')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .eq('status', 'approved')
      .order('created_at', { ascending: true }),
    supabase
      .from('vouchers')
      .select('id, voucher_number, voucher_type, book_type, voucher_date, payment_mode, amount, approval_status, narration, created_at')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .eq('approval_status', 'approved')
      .order('voucher_date', { ascending: true }),
    supabase
      .from('dc_invoice_links')
      .select('dc_document_id, invoice_document_id, converted_amount, created_at')
      .eq('client_id', clientId),
  ]);

  if (!partyRes.data) {
    res.status(404).json({ error: 'Party not found' });
    return;
  }

  if (isMissingSchemaError(docsRes.error) || isMissingSchemaError(vchRes.error) || isMissingSchemaError(linksRes.error)) {
    res.json({
      ok: true,
      migrationPending: true,
      party: partyRes.data,
      book,
      summary: computeDualBookSummary([], [], [], Number(partyRes.data.opening_balance || 0)),
      entries: [],
    });
    return;
  }

  const partyDocs = docsRes.data || [];
  const partyDocIds = new Set(partyDocs.map((d) => d.id));
  const partyLinks = (linksRes.data || []).filter((l) => partyDocIds.has(l.dc_document_id));
  const partyVouchers = vchRes.data || [];

  const summary = computeDualBookSummary(
    partyDocs.map((d) => ({
      id: d.id,
      doc_type: d.doc_type as 'challan' | 'invoice' | 'return',
      book_type: d.book_type === 'memo' ? 'memo' : 'gst',
      total_amount: Number(d.total_amount || 0),
      paid_amount: Number(d.paid_amount || 0),
    })),
    partyVouchers.map((v) => ({
      voucher_type: v.voucher_type as 'receipt' | 'payment' | 'expense' | 'contra',
      book_type: v.book_type === 'memo' ? 'memo' : 'gst',
      amount: Number(v.amount || 0),
      approval_status: v.approval_status,
    })),
    partyLinks.map((l) => ({
      dc_document_id: l.dc_document_id,
      invoice_document_id: l.invoice_document_id,
      converted_amount: Number(l.converted_amount || 0),
    })),
    Number(partyRes.data.opening_balance || 0)
  );

  type LedgerLine = {
    date: string;
    ref_type: string;
    ref_number: string;
    book_type: 'gst' | 'memo';
    narration: string;
    debit: number;
    credit: number;
    running_balance: number;
    sort_ts: string;
  };

  const lines: LedgerLine[] = [];

  for (const d of partyDocs) {
    const dBook: 'gst' | 'memo' = d.book_type === 'memo' ? 'memo' : 'gst';
    if (book !== 'combined' && dBook !== book) continue;
    const dDate = String(d.created_at).slice(0, 10);
    if (fromDate && dDate < fromDate) continue;
    if (toDate && dDate > toDate) continue;
    const amt = Number(d.total_amount || 0);
    lines.push({
      date: dDate,
      ref_type: d.doc_type,
      ref_number: d.doc_number || 'DOC',
      book_type: dBook,
      narration: d.doc_type === 'invoice' ? 'GST Tax Invoice' : d.doc_type === 'return' ? (d.return_note || 'Sales Return / Credit Note') : 'Delivery Challan (Memo)',
      debit: d.doc_type === 'return' ? 0 : amt,
      credit: d.doc_type === 'return' ? amt : 0,
      running_balance: 0,
      sort_ts: String(d.created_at),
    });
  }

  for (const l of partyLinks) {
    if (book === 'gst') continue;
    const lDate = String(l.created_at).slice(0, 10);
    if (fromDate && lDate < fromDate) continue;
    if (toDate && lDate > toDate) continue;
    lines.push({
      date: lDate,
      ref_type: 'dc_converted',
      ref_number: 'CONV',
      book_type: 'memo',
      narration: 'DC converted to GST Invoice (offset)',
      debit: 0,
      credit: Number(l.converted_amount || 0),
      running_balance: 0,
      sort_ts: String(l.created_at),
    });
  }

  for (const v of partyVouchers) {
    const vBook: 'gst' | 'memo' = v.book_type === 'memo' ? 'memo' : 'gst';
    if (book !== 'combined' && vBook !== book) continue;
    const vDate = String(v.voucher_date || v.created_at).slice(0, 10);
    if (fromDate && vDate < fromDate) continue;
    if (toDate && vDate > toDate) continue;
    const amt = Number(v.amount || 0);
    lines.push({
      date: vDate,
      ref_type: v.voucher_type,
      ref_number: v.voucher_number,
      book_type: vBook,
      narration: v.narration || `${v.voucher_type} (${String(v.payment_mode || '').toUpperCase()})`,
      debit: v.voucher_type === 'payment' ? amt : 0,
      credit: v.voucher_type === 'receipt' ? amt : 0,
      running_balance: 0,
      sort_ts: `${vDate}T12:00:00Z`,
    });
  }

  lines.sort((a, b) => a.sort_ts.localeCompare(b.sort_ts));

  let bal = book === 'combined' ? Number(partyRes.data.opening_balance || 0) : 0;
  for (const line of lines) {
    bal = Math.round((bal + line.debit - line.credit) * 100) / 100;
    line.running_balance = bal;
  }

  res.json({
    ok: true,
    party: partyRes.data,
    book,
    openingBalance: book === 'combined' ? Number(partyRes.data.opening_balance || 0) : 0,
    closingBalance: bal,
    summary,
    entries: lines,
  });
});

// GET /khata/party/:partyId/pdf?book=combined|gst|memo
khataRouter.get('/party/:partyId/pdf', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const { generateKhataPdfBuffer } = await import('../services/khataPdf');
  const supabase = getSupabaseAdmin()!;
  const { clientId, role } = req.staff!;
  const partyId = String(req.params.partyId);
  const requestedBook = String(req.query.book || 'combined');
  const book: 'combined' | 'gst' | 'memo' =
    (role as string) === 'ca_readonly'
      ? 'gst'
      : requestedBook === 'gst' || requestedBook === 'memo'
        ? requestedBook
        : 'combined';

  const [clientRes, partyRes, docsRes, vchRes, dcLinksRes] = await Promise.all([
    supabase.from('clients').select('business_name, city, gstin').eq('id', clientId).maybeSingle(),
    supabase.from('parties').select('*').eq('id', partyId).eq('client_id', clientId).maybeSingle(),
    supabase
      .from('documents')
      .select('id, doc_number, doc_type, book_type, total_amount, created_at, return_note')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .eq('status', 'approved')
      .order('created_at', { ascending: true }),
    supabase
      .from('vouchers')
      .select('voucher_number, voucher_type, book_type, voucher_date, payment_mode, amount, narration, approval_status')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .eq('approval_status', 'approved')
      .order('voucher_date', { ascending: true }),
    supabase
      .from('dc_invoice_links')
      .select('dc_document_id, converted_amount')
      .eq('client_id', clientId),
  ]);

  if (!partyRes.data) {
    res.status(404).json({ error: 'Party not found' });
    return;
  }

  const convertedByDc = new Map<string, number>();
  if (!isMissingSchemaError(dcLinksRes.error) && dcLinksRes.data) {
    for (const lnk of dcLinksRes.data as Array<{ dc_document_id: string; converted_amount: number }>) {
      convertedByDc.set(
        lnk.dc_document_id,
        (convertedByDc.get(lnk.dc_document_id) || 0) + Number(lnk.converted_amount || 0)
      );
    }
  }

  const lines: Array<{ date: string; ref_number: string; narration: string; debit: number; credit: number; running_balance: number; ts: string }> = [];
  if (!isMissingSchemaError(docsRes.error)) {
    for (const d of docsRes.data || []) {
      const dBook = d.doc_type === 'challan' || d.book_type === 'memo' ? 'memo' : 'gst';
      if (book !== 'combined' && dBook !== book) continue;
      const converted = d.doc_type === 'challan' ? (convertedByDc.get(d.id) || 0) : 0;
      const effectiveAmt = Math.max(0, Number(d.total_amount || 0) - converted);
      if (d.doc_type === 'challan' && effectiveAmt <= 0.01) continue;
      const amt = d.doc_type === 'challan' ? effectiveAmt : Number(d.total_amount || 0);
      lines.push({
        date: String(d.created_at).slice(0, 10),
        ref_number: d.doc_number || 'DOC',
        narration:
          d.doc_type === 'invoice'
            ? 'GST Invoice'
            : d.doc_type === 'return'
              ? 'Return / Credit Note'
              : converted > 0
                ? 'DC (Memo, partly billed)'
                : 'DC (Memo)',
        debit: d.doc_type === 'return' ? 0 : amt,
        credit: d.doc_type === 'return' ? amt : 0,
        running_balance: 0,
        ts: String(d.created_at),
      });
    }
  }
  if (!isMissingSchemaError(vchRes.error)) {
    for (const v of vchRes.data || []) {
      const vBook = v.book_type === 'memo' ? 'memo' : 'gst';
      if (book !== 'combined' && vBook !== book) continue;
      const amt = Number(v.amount || 0);
      lines.push({
        date: String(v.voucher_date).slice(0, 10),
        ref_number: v.voucher_number,
        narration: v.narration || `${v.voucher_type} (${String(v.payment_mode || '').toUpperCase()})`,
        debit: v.voucher_type === 'payment' ? amt : 0,
        credit: v.voucher_type === 'receipt' ? amt : 0,
        running_balance: 0,
        ts: `${String(v.voucher_date).slice(0, 10)}T12:00:00Z`,
      });
    }
  }

  lines.sort((a, b) => a.ts.localeCompare(b.ts));
  const opening = book === 'combined' ? Number(partyRes.data.opening_balance || 0) : 0;
  let running = opening;
  for (const l of lines) {
    running = Math.round((running + l.debit - l.credit) * 100) / 100;
    l.running_balance = running;
  }

  const pdfBuffer = await generateKhataPdfBuffer({
    businessName: clientRes.data?.business_name || 'CounterSlate Business',
    businessCity: clientRes.data?.city,
    businessGstin: clientRes.data?.gstin,
    partyName: partyRes.data.name,
    partyAddress: partyRes.data.address,
    partyGstin: partyRes.data.gstin,
    bookLabel: book === 'gst' ? 'GST / Pakka Book' : book === 'memo' ? 'Memo / DC Book' : 'Combined Khata',
    openingBalance: opening,
    closingBalance: running,
    entries: lines,
  });

  const safeName = String(partyRes.data.name || 'party').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="khata-${safeName}.pdf"`);
  res.send(pdfBuffer);
});
