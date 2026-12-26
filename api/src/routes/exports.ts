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
