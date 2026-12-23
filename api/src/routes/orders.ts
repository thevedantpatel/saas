import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../lib/supabase';

export const ordersRouter = Router();

const approveSchema = z.object({
  client_id: z.string().uuid(),
  document_id: z.string().uuid(),
  staff_user_id: z.string().uuid(),
});

// POST /orders/approve — atomic stock deduction + over-5 Cr e-invoice guard
ordersRouter.post('/approve', async (req: Request, res: Response) => {
  const parsed = approveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Supabase environment variables are not configured yet' });
    return;
  }

  const { client_id, document_id, staff_user_id } = parsed.data;
  const { data, error } = await supabase.rpc('deduct_stock_atomic', {
    p_client_id: client_id,
    p_document_id: document_id,
    p_staff_user_id: staff_user_id,
  });

  if (error) {
    res.status(409).json({ error: error.message });
    return;
  }

  res.json({ ok: true, result: data });
});
