import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/dbErrors';

export const quotationsRouter = Router();

const createQuoteSchema = z.object({
  party_id: z.string().uuid(),
  site_name: z.string().max(120).optional().nullable(),
  valid_days: z.number().int().min(1).max(180).default(15),
  notes: z.string().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        client_item_id: z.string().uuid().optional().nullable(),
        item_name: z.string().min(1),
        hsn_code: z.string().optional().nullable(),
        quantity: z.number().positive(),
        uom: z.string().default('Nos'),
        unit_rate: z.number().nonnegative(),
        discount_pct: z.number().min(0).max(100).default(0),
        gst_rate: z.number().min(0).max(28).default(18),
      })
    )
    .min(1),
});

function fyCode(): string {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const yr = now.getUTCFullYear();
  const mo = now.getUTCMonth() + 1;
  const start = mo >= 4 ? yr : yr - 1;
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`;
}

// GET /quotations
quotationsRouter.get('/', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;

  const { data, error } = await supabase
    .from('quotations')
    .select('*, parties(name, phone, party_type), quotation_items(*)')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (isMissingSchemaError(error)) {
    res.json({ ok: true, migrationPending: true, quotations: [] });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true, quotations: data || [] });
});

// POST /quotations
quotationsRouter.post('/', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = createQuoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quotation payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const b = parsed.data;

  const { count, error: countErr } = await supabase
    .from('quotations')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', clientId);

  if (isMissingSchemaError(countErr)) {
    res.status(409).json({
      error: 'Please run migration 005_phase2b_khata_quotes_clubbing.sql in Supabase SQL Editor first.',
      migrationPending: true,
    });
    return;
  }

  const quoteNumber = `QT/${fyCode()}/${String((count || 0) + 1).padStart(4, '0')}`;
  const today = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const quoteDate = today.toISOString().slice(0, 10);
  const validUntil = new Date(today.getTime() + b.valid_days * 86400000).toISOString().slice(0, 10);

  let subTaxable = 0;
  let totCgst = 0;
  let totSgst = 0;
  let totGst = 0;
  let totAmount = 0;

  const computedItems = b.items.map((it) => {
    const netRate = it.unit_rate * (1 - it.discount_pct / 100);
    const taxable = Math.round(it.quantity * netRate * 100) / 100;
    const halfGst = Math.round(taxable * (it.gst_rate / 2) * 100) / 10000;
    const lineTotal = Math.round((taxable + halfGst * 2) * 100) / 100;
    subTaxable += taxable;
    totCgst += halfGst;
    totSgst += halfGst;
    totGst += halfGst * 2;
    totAmount += lineTotal;
    return {
      client_id: clientId,
      client_item_id: it.client_item_id || null,
      item_name: it.item_name,
      hsn_code: it.hsn_code || null,
      quantity: it.quantity,
      uom: it.uom,
      unit_rate: it.unit_rate,
      discount_pct: it.discount_pct,
      gst_rate: it.gst_rate,
      line_total: lineTotal,
    };
  });

  const { data: quote, error: qErr } = await supabase
    .from('quotations')
    .insert({
      client_id: clientId,
      quote_number: quoteNumber,
      party_id: b.party_id,
      site_name: b.site_name || null,
      quote_date: quoteDate,
      valid_until: validUntil,
      status: 'draft',
      subtotal_taxable: Math.round(subTaxable * 100) / 100,
      total_cgst: Math.round(totCgst * 100) / 100,
      total_sgst: Math.round(totSgst * 100) / 100,
      total_igst: 0,
      total_gst: Math.round(totGst * 100) / 100,
      total_amount: Math.round(totAmount * 100) / 100,
      notes: b.notes || null,
      created_by: staffUserId,
    })
    .select('*')
    .single();

  if (qErr || !quote) {
    res.status(500).json({ error: qErr?.message || 'Failed to create quotation' });
    return;
  }

  await supabase
    .from('quotation_items')
    .insert(computedItems.map((ci) => ({ ...ci, quotation_id: quote.id })));

  res.status(201).json({ ok: true, quotation: quote });
});

// PATCH /quotations/:id
quotationsRouter.patch('/:id', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const id = String(req.params.id);
  const status = String(req.body?.status || '');
  if (!['draft', 'sent', 'accepted', 'expired'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  const { data, error } = await supabase
    .from('quotations')
    .update({ status })
    .eq('id', id)
    .eq('client_id', clientId)
    .select('*')
    .single();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true, quotation: data });
});

// POST /quotations/:id/convert
quotationsRouter.post('/:id/convert', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const id = String(req.params.id);
  const targetDocType = req.body?.doc_type === 'invoice' ? 'invoice' : 'challan';

  const { data, error } = await supabase.rpc('convert_quotation_to_draft_atomic', {
    p_client_id: clientId,
    p_quotation_id: id,
    p_target_doc_type: targetDocType,
    p_created_by: staffUserId,
  });

  if (isMissingSchemaError(error)) {
    res.status(409).json({
      error: 'Please run migration 005_phase2b_khata_quotes_clubbing.sql in Supabase SQL Editor first.',
      migrationPending: true,
    });
    return;
  }
  if (error) {
    res.status(409).json({ error: error.message });
    return;
  }

  res.json({ ok: true, result: data });
});
