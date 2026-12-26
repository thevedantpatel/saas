import { Router, Response } from 'express';
import ExcelJS from 'exceljs';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';

export const exportsRouter = Router();

// GET /exports/tally?from=YYYY-MM-DD&to=YYYY-MM-DD&format=csv|xlsx
exportsRouter.get('/tally', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const fromDate = String(req.query.from || '');
  const toDate = String(req.query.to || '');
  const format = String(req.query.format || 'csv').toLowerCase();

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;

  let query = supabase
    .from('documents')
    .select(
      'doc_number, doc_type, created_at, return_note, parties!documents_party_id_fkey(name, gstin), document_items(qty, uom, unit_rate, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, line_total, client_items(item_name, tally_item_name, hsn_code))'
    )
    .eq('client_id', clientId)
    .eq('status', 'approved')
    .order('created_at', { ascending: true });

  if (fromDate) query = query.gte('created_at', `${fromDate}T00:00:00Z`);
  if (toDate) query = query.lte('created_at', `${toDate}T23:59:59Z`);

  const { data, error } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const columns = [
    'Voucher Date',
    'Voucher Type',
    'Doc Number',
    'Party Name',
    'GSTIN',
    'Tally Item Name',
    'HSN',
    'Qty',
    'UOM',
    'Rate',
    'Taxable Value',
    'GST %',
    'CGST',
    'SGST',
    'IGST',
    'Line Total',
    'Narration',
  ];

  const rows: Array<Array<string | number>> = [];
  for (const doc of data || []) {
    const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
    const voucherType = doc.doc_type === 'return' ? 'Credit Note' : 'Sales';
    const items = Array.isArray(doc.document_items) ? doc.document_items : [];
    for (const line of items) {
      const ci = Array.isArray(line.client_items) ? line.client_items[0] : line.client_items;
      rows.push([
        String(doc.created_at).slice(0, 10),
        voucherType,
        doc.doc_number || '',
        party?.name || '',
        party?.gstin || '',
        ci?.tally_item_name || ci?.item_name || '',
        ci?.hsn_code || '',
        Number(line.qty),
        line.uom || '',
        Number(line.unit_rate),
        Number(line.taxable_value),
        Number(line.gst_rate),
        Number(line.cgst_amount),
        Number(line.sgst_amount),
        Number(line.igst_amount),
        Number(line.line_total),
        doc.return_note || '',
      ]);
    }
  }

  if (format === 'xml') {
    const { buildTallyXmlV2 } = await import('../services/tallyXmlV2');
    const { isMissingSchemaError } = await import('../lib/dbErrors');

    const [clientRes, gstDocsRes, gstVouchersRes] = await Promise.all([
      supabase.from('clients').select('business_name').eq('id', clientId).maybeSingle(),
      (() => {
        let q = supabase
          .from('documents')
          .select(
            'doc_number, doc_type, book_type, created_at, return_note, subtotal_taxable, total_cgst, total_sgst, total_igst, total_amount, parties!documents_party_id_fkey(name, gstin)'
          )
          .eq('client_id', clientId)
          .eq('status', 'approved')
          .order('created_at', { ascending: true });
        if (fromDate) q = q.gte('created_at', `${fromDate}T00:00:00Z`);
        if (toDate) q = q.lte('created_at', `${toDate}T23:59:59Z`);
        return q;
      })(),
      (() => {
        let q = supabase
          .from('vouchers')
          .select(
            'voucher_number, voucher_type, book_type, voucher_date, expense_category, amount, narration, approval_status, parties(name), bank_accounts!vouchers_bank_account_id_fkey(account_name)'
          )
          .eq('client_id', clientId)
          .eq('approval_status', 'approved')
          .order('voucher_date', { ascending: true });
        if (fromDate) q = q.gte('voucher_date', fromDate);
        if (toDate) q = q.lte('voucher_date', toDate);
        return q;
      })(),
    ]);

    const docsForXml = isMissingSchemaError(gstDocsRes.error)
      ? (data || []).map((d) => {
          const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
          const items = Array.isArray(d.document_items) ? d.document_items : [];
          return {
            doc_number: d.doc_number,
            doc_type: d.doc_type as 'invoice' | 'return' | 'challan',
            book_type: (d.doc_type === 'challan' ? 'memo' : 'gst') as 'gst' | 'memo',
            created_at: String(d.created_at),
            party_name: p?.name || 'Cash Sales',
            party_gstin: p?.gstin || null,
            subtotal_taxable: items.reduce((s, l) => s + Number(l.taxable_value || 0), 0),
            total_cgst: items.reduce((s, l) => s + Number(l.cgst_amount || 0), 0),
            total_sgst: items.reduce((s, l) => s + Number(l.sgst_amount || 0), 0),
            total_igst: items.reduce((s, l) => s + Number(l.igst_amount || 0), 0),
            total_amount: items.reduce((s, l) => s + Number(l.line_total || 0), 0),
            narration: d.return_note,
          };
        })
      : (gstDocsRes.data || []).map((d) => {
          const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
          return {
            doc_number: d.doc_number,
            doc_type: d.doc_type as 'invoice' | 'return' | 'challan',
            book_type: (d.book_type === 'memo' ? 'memo' : 'gst') as 'gst' | 'memo',
            created_at: String(d.created_at),
            party_name: p?.name || 'Cash Sales',
            party_gstin: p?.gstin || null,
            subtotal_taxable: Number(d.subtotal_taxable || 0),
            total_cgst: Number(d.total_cgst || 0),
            total_sgst: Number(d.total_sgst || 0),
            total_igst: Number(d.total_igst || 0),
            total_amount: Number(d.total_amount || 0),
            narration: d.return_note,
          };
        });

    const vouchersForXml = isMissingSchemaError(gstVouchersRes.error)
      ? []
      : (gstVouchersRes.data || []).map((v) => {
          const p = Array.isArray(v.parties) ? v.parties[0] : v.parties;
          const b = Array.isArray(v.bank_accounts) ? v.bank_accounts[0] : v.bank_accounts;
          return {
            voucher_number: v.voucher_number,
            voucher_type: v.voucher_type as 'receipt' | 'payment' | 'expense' | 'contra',
            book_type: (v.book_type === 'memo' ? 'memo' : 'gst') as 'gst' | 'memo',
            voucher_date: String(v.voucher_date),
            party_name: p?.name || null,
            account_name: b?.account_name || 'Cash',
            expense_category: v.expense_category || null,
            amount: Number(v.amount || 0),
            narration: v.narration || null,
          };
        });

    const built = buildTallyXmlV2({
      companyName: clientRes.data?.business_name || 'CounterSlate Business',
      docs: docsForXml,
      vouchers: vouchersForXml,
    });

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="counterslate-tally-v2.xml"');
    res.setHeader('X-Tally-Voucher-Count', String(built.voucherCount));
    res.setHeader('X-Tally-Skipped-Memo', String(built.skippedMemoCount));
    res.send(built.xml);
    return;
  }

  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Tally Export');
    ws.addRow(columns);
    ws.getRow(1).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="tally-export.xlsx"');
    await wb.xlsx.write(res);
    res.end();
    return;
  }

  const escapeCsv = (val: string | number) => {
    const s = String(val);
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const csv = [columns.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tally-export.csv"');
  res.send(csv);
});

// GET /exports/gstr1?from=YYYY-MM-DD&to=YYYY-MM-DD — CA-ready GSTR-1 Excel workbook (B2B, B2CS, CDNR, HSN)
exportsRouter.get('/gstr1', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const fromDate = String(req.query.from || '');
  const toDate = String(req.query.to || '');
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;

  let q = supabase
    .from('documents')
    .select(
      'doc_number, doc_type, book_type, created_at, subtotal_taxable, total_cgst, total_sgst, total_igst, total_amount, parties!documents_party_id_fkey(name, gstin, state), document_items(qty, uom, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, line_total, client_items(item_name, hsn_code))'
    )
    .eq('client_id', clientId)
    .eq('status', 'approved')
    .neq('book_type', 'memo')
    .in('doc_type', ['invoice', 'return'])
    .order('created_at', { ascending: true });

  if (fromDate) q = q.gte('created_at', `${fromDate}T00:00:00Z`);
  if (toDate) q = q.lte('created_at', `${toDate}T23:59:59Z`);

  const { data, error } = await q;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const wb = new ExcelJS.Workbook();
  const b2b = wb.addWorksheet('B2B');
  b2b.addRow(['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice Date', 'Invoice Value', 'Place Of Supply', 'Taxable Value', 'IGST', 'CGST', 'SGST']);
  b2b.getRow(1).font = { bold: true };

  const b2cs = wb.addWorksheet('B2CS');
  b2cs.addRow(['Invoice Number', 'Invoice Date', 'Place Of Supply', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value']);
  b2cs.getRow(1).font = { bold: true };

  const cdnr = wb.addWorksheet('CDNR');
  cdnr.addRow(['GSTIN/UIN', 'Receiver Name', 'Note Number', 'Note Date', 'Note Value', 'Taxable Value', 'IGST', 'CGST', 'SGST']);
  cdnr.getRow(1).font = { bold: true };

  const hsnMap = new Map<string, { hsn: string; uqc: string; qty: number; val: number; taxable: number; igst: number; cgst: number; sgst: number; rate: number }>();

  for (const d of data || []) {
    const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
    const gstin = (p?.gstin || '').trim();
    const dt = String(d.created_at).slice(0, 10);
    const pos = p?.state || (gstin.length >= 2 ? gstin.slice(0, 2) : '');
    if (d.doc_type === 'return') {
      cdnr.addRow([gstin, p?.name || 'Customer', d.doc_number || '', dt, Number(d.total_amount || 0), Number(d.subtotal_taxable || 0), Number(d.total_igst || 0), Number(d.total_cgst || 0), Number(d.total_sgst || 0)]);
    } else if (gstin) {
      b2b.addRow([gstin, p?.name || 'Customer', d.doc_number || '', dt, Number(d.total_amount || 0), pos, Number(d.subtotal_taxable || 0), Number(d.total_igst || 0), Number(d.total_cgst || 0), Number(d.total_sgst || 0)]);
    } else {
      b2cs.addRow([d.doc_number || '', dt, pos, Number(d.subtotal_taxable || 0), Number(d.total_igst || 0), Number(d.total_cgst || 0), Number(d.total_sgst || 0), Number(d.total_amount || 0)]);
    }

    const sign = d.doc_type === 'return' ? -1 : 1;
    const items = Array.isArray(d.document_items) ? d.document_items : [];
    for (const l of items) {
      const ci = Array.isArray(l.client_items) ? l.client_items[0] : l.client_items;
      const hsn = ci?.hsn_code || '0000';
      const rate = Number(l.gst_rate || 0);
      const key = `${hsn}|${rate}`;
      const cur = hsnMap.get(key) || { hsn, uqc: String(l.uom || 'NOS').toUpperCase(), qty: 0, val: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, rate };
      cur.qty += sign * Number(l.qty || 0);
      cur.val += sign * Number(l.line_total || 0);
      cur.taxable += sign * Number(l.taxable_value || 0);
      cur.igst += sign * Number(l.igst_amount || 0);
      cur.cgst += sign * Number(l.cgst_amount || 0);
      cur.sgst += sign * Number(l.sgst_amount || 0);
      hsnMap.set(key, cur);
    }
  }

  const hsnSheet = wb.addWorksheet('HSN Summary');
  hsnSheet.addRow(['HSN', 'UQC', 'Total Quantity', 'Total Value', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST']);
  hsnSheet.getRow(1).font = { bold: true };
  for (const h of hsnMap.values()) {
    hsnSheet.addRow([
      h.hsn,
      h.uqc,
      Math.round(h.qty * 100) / 100,
      Math.round(h.val * 100) / 100,
      h.rate,
      Math.round(h.taxable * 100) / 100,
      Math.round(h.igst * 100) / 100,
      Math.round(h.cgst * 100) / 100,
      Math.round(h.sgst * 100) / 100,
    ]);
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="counterslate-gstr1.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

// GET /exports/full-backup — Complete Shop Backup Excel workbook (Items, Parties, Documents, Vouchers)
exportsRouter.get('/full-backup', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  if (req.staff!.role !== 'owner') {
    res.status(403).json({ error: 'Only Owner can download the full shop backup' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;

  const [itemsRes, partiesRes, docsRes, vchRes] = await Promise.all([
    supabase.from('client_items').select('item_name, brand, category, base_uom, hsn_code, gst_rate, mrp, min_selling_price').eq('client_id', clientId).eq('is_active', true),
    supabase.from('parties').select('name, party_type, phone, gstin, city, state, default_discount_pct, opening_balance, credit_limit, credit_days').eq('client_id', clientId).eq('is_active', true),
    supabase.from('documents').select('doc_number, doc_type, book_type, status, total_amount, paid_amount, payment_status, created_at').eq('client_id', clientId).order('created_at', { ascending: false }).limit(2000),
    supabase.from('vouchers').select('voucher_number, voucher_type, book_type, payment_mode, amount, voucher_date, approval_status, narration').eq('client_id', clientId).order('voucher_date', { ascending: false }).limit(2000),
  ]);

  const wb = new ExcelJS.Workbook();
  const addSheet = (name: string, rows: Array<Record<string, unknown>>) => {
    const ws = wb.addWorksheet(name);
    if (rows.length === 0) {
      ws.addRow(['No records yet']);
      return;
    }
    const headers = Object.keys(rows[0]);
    ws.addRow(headers);
    ws.getRow(1).font = { bold: true };
    for (const r of rows) ws.addRow(headers.map((h) => r[h] ?? ''));
  };

  addSheet('Items', (itemsRes.data || []) as Array<Record<string, unknown>>);
  addSheet('Parties', (partiesRes.data || []) as Array<Record<string, unknown>>);
  addSheet('Documents', (docsRes.data || []) as Array<Record<string, unknown>>);
  addSheet('Vouchers', (vchRes.data || []) as Array<Record<string, unknown>>);

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="counterslate-full-backup.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

