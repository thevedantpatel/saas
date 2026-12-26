import { Router, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { checkGstPeriodLock } from '../lib/gstLock';

export const returnsRouter = Router();

const returnSchema = z.object({
  parent_document_id: z.string().uuid(),
  return_note: z.string().min(2),
  items: z
    .array(
      z.object({
        item_id: z.string().uuid(),
        batch_id: z.string().uuid(),
        qty: z.number().positive(),
        uom: z.string().default('unit'),
        unit_rate: z.number().nonnegative().default(0),
        gst_rate: z.number().nonnegative().default(18),
        condition: z.enum(['good', 'damaged']),
        note: z.string().optional(),
      })
    )
    .min(1),
});

// POST /returns — Creates return document and calls process_return_atomic()
returnsRouter.post('/', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = returnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid return payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const { parent_document_id, return_note, items } = parsed.data;

  const { data: parentDoc } = await supabase
    .from('documents')
    .select('id, party_id, doc_type, book_type, subtotal_taxable, total_igst')
    .eq('id', parent_document_id)
    .eq('client_id', clientId)
    .single();

  if (!parentDoc) {
    res.status(404).json({ error: 'Parent document not found' });
    return;
  }

  const isInterstate = Number(parentDoc.total_igst) > 0;
  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  const lineRows = items.map((it) => {
    const taxable = Math.round(it.qty * it.unit_rate * 100) / 100;
    const tax = Math.round(((taxable * it.gst_rate) / 100) * 100) / 100;
    const lineIgst = isInterstate ? tax : 0;
    const lineCgst = isInterstate ? 0 : Math.round((tax / 2) * 100) / 100;
    const lineSgst = isInterstate ? 0 : Math.round((tax - lineCgst) * 100) / 100;
    subtotal += taxable;
    cgst += lineCgst;
    sgst += lineSgst;
    igst += lineIgst;

    return {
      client_id: clientId,
      item_id: it.item_id,
      batch_id: it.batch_id,
      qty: it.qty,
      uom: it.uom,
      mrp: it.unit_rate,
      discount_pct: 0,
      unit_rate: it.unit_rate,
      taxable_value: taxable,
      gst_rate: it.gst_rate,
      cgst_amount: lineCgst,
      sgst_amount: lineSgst,
      igst_amount: lineIgst,
      line_total: Math.round((taxable + tax) * 100) / 100,
      returned_qty: it.qty,
      return_condition: it.condition,
      return_note: it.note || return_note,
    };
  });

  const inheritedBookType =
    parentDoc.book_type === 'memo' || parentDoc.doc_type === 'challan' ? 'memo' : 'gst';

  const lockCheck = await checkGstPeriodLock(
    supabase,
    clientId,
    inheritedBookType,
    new Date().toISOString().slice(0, 10)
  );
  if (lockCheck.locked) {
    res.status(403).json({
      error: `GST period is locked until ${lockCheck.lockUntil}. Unlock in Settings → CA & GST to issue GST credit notes.`,
      code: 'GST_PERIOD_LOCKED',
    });
    return;
  }

  const { data: returnDoc, error: docErr } = await supabase
    .from('documents')
    .insert({
      client_id: clientId,
      doc_type: 'return',
      book_type: inheritedBookType,
      status: 'draft',
      party_id: parentDoc.party_id,
      parent_document_id,
      idempotency_key: crypto.randomUUID(),
      subtotal_taxable: Math.round(subtotal * 100) / 100,
      total_cgst: Math.round(cgst * 100) / 100,
      total_sgst: Math.round(sgst * 100) / 100,
      total_igst: Math.round(igst * 100) / 100,
      total_amount: Math.round((subtotal + cgst + sgst + igst) * 100) / 100,
      return_note,
      created_by: staffUserId,
    })
    .select('id')
    .single();

  if (docErr || !returnDoc) {
    res.status(500).json({ error: docErr?.message || 'Failed to create return document' });
    return;
  }

  await supabase
    .from('document_items')
    .insert(lineRows.map((l) => ({ ...l, document_id: returnDoc.id })));

  const { data: rpcResult, error: rpcErr } = await supabase.rpc('process_return_atomic', {
    p_client_id: clientId,
    p_parent_document_id: parent_document_id,
    p_return_doc_id: returnDoc.id,
    p_staff_user_id: staffUserId,
    p_return_note: return_note,
    p_items: items.map((i) => ({
      item_id: i.item_id,
      batch_id: i.batch_id,
      qty: i.qty,
      condition: i.condition,
      note: i.note || return_note,
    })),
  });

  if (rpcErr) {
    res.status(409).json({ error: rpcErr.message });
    return;
  }

  // Proportional commission clawback on parent document returns
  const parentSubtotal = Number(parentDoc.subtotal_taxable || 0);
  if (parentSubtotal > 0 && subtotal > 0) {
    const ratio = Math.min(1, subtotal / parentSubtotal);
    const { data: parentComms } = await supabase
      .from('commission_ledger')
      .select('beneficiary_party_id, beneficiary_role, calc_mode, rate_value, commission_amount')
      .eq('client_id', clientId)
      .eq('document_id', parent_document_id)
      .gt('commission_amount', 0);

    if (parentComms && parentComms.length > 0) {
      const clawbacks = parentComms.map((c) => ({
        client_id: clientId,
        document_id: returnDoc.id,
        beneficiary_party_id: c.beneficiary_party_id,
        beneficiary_role: c.beneficiary_role,
        calc_mode: c.calc_mode,
        rate_value: c.rate_value,
        commission_amount: -Math.round(Number(c.commission_amount || 0) * ratio * 100) / 100,
      }));
      await supabase.from('commission_ledger').insert(clawbacks);
    }
  }

  res.json({ ok: true, return_doc_id: returnDoc.id, result: rpcResult });
});
