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
