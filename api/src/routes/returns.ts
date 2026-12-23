import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../lib/supabase';

export const returnsRouter = Router();

const returnSchema = z.object({
  client_id: z.string().uuid(),
  parent_document_id: z.string().uuid(),
  return_doc_id: z.string().uuid(),
  staff_user_id: z.string().uuid(),
  return_note: z.string().min(1),
  items: z
    .array(
      z.object({
        item_id: z.string().uuid(),
        batch_id: z.string().uuid(),
        qty: z.number().positive(),
        condition: z.enum(['good', 'damaged']),
        note: z.string().optional(),
      })
    )
    .min(1),
});

// POST /returns — atomic Good vs. Damaged return stock update
returnsRouter.post('/', async (req: Request, res: Response) => {
  const parsed = returnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Supabase environment variables are not configured yet' });
    return;
  }

  const { client_id, parent_document_id, return_doc_id, staff_user_id, return_note, items } =
    parsed.data;

  const { data, error } = await supabase.rpc('process_return_atomic', {
    p_client_id: client_id,
    p_parent_document_id: parent_document_id,
    p_return_doc_id: return_doc_id,
    p_staff_user_id: staff_user_id,
    p_return_note: return_note,
    p_items: items,
  });

  if (error) {
    res.status(409).json({ error: error.message });
    return;
  }

  res.json({ ok: true, result: data });
});
