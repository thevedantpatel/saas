import { Router, Request, Response } from 'express';
import { getSupabaseAdmin } from '../lib/supabase';

export const exportsRouter = Router();

// GET /exports/tally?client_id=...&from=YYYY-MM-DD&to=YYYY-MM-DD
exportsRouter.get('/tally', async (req: Request, res: Response) => {
  const clientId = String(req.query.client_id || '');
  const fromDate = String(req.query.from || '');
  const toDate = String(req.query.to || '');

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Supabase environment variables are not configured yet' });
    return;
  }
  if (!clientId) {
    res.status(400).json({ error: 'client_id is required' });
    return;
  }

  let query = supabase
    .from('documents')
    .select('doc_number, doc_type, created_at, subtotal_taxable, total_cgst, total_sgst, total_igst, total_amount, parties(name, gstin)')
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

  const header = 'Voucher Date,Voucher Type,Doc Number,Party Name,GSTIN,Taxable Value,CGST,SGST,IGST,Grand Total';
  const rows = (data || []).map((row) => {
    const party = Array.isArray(row.parties) ? row.parties[0] : row.parties;
    const voucherType = row.doc_type === 'return' ? 'Credit Note' : 'Sales';
    return [
      String(row.created_at).slice(0, 10),
      voucherType,
      row.doc_number || '',
      `"${String(party?.name || '').replace(/"/g, '""')}"`,
      party?.gstin || '',
      row.subtotal_taxable,
      row.total_cgst,
      row.total_sgst,
      row.total_igst,
      row.total_amount,
    ].join(',');
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tally-export.csv"');
  res.send([header, ...rows].join('\n'));
});
