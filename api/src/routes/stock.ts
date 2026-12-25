import { Router, Response } from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { parsePurchaseBillImage, parsePurchaseBillPDF } from '../services/aiParser';

export const stockRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const stockInSchema = z.object({
  item_id: z.string().uuid(),
  batch_shade_code: z.string().min(1).default('DEFAULT'),
  rack_location: z.string().optional(),
  qty: z.number().positive(),
  note: z.string().optional(),
});

// POST /stock/in — Adds stock to item_batches and writes immutable stock_ledger entry
stockRouter.post('/in', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = stockInSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stock-in payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const { item_id, batch_shade_code, rack_location, qty, note } = parsed.data;

  // Upsert or fetch existing batch
  const { data: existing } = await supabase
    .from('item_batches')
    .select('id, qty_available')
    .eq('client_id', clientId)
    .eq('item_id', item_id)
    .eq('batch_shade_code', batch_shade_code)
    .maybeSingle();

  let batchId: string;
  let newBalance: number;

  if (existing) {
    newBalance = Number(existing.qty_available) + qty;
    const { error: updErr } = await supabase
      .from('item_batches')
      .update({
        qty_available: newBalance,
        ...(rack_location ? { rack_location } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);

    if (updErr) {
      res.status(500).json({ error: updErr.message });
      return;
    }
    batchId = existing.id;
  } else {
    newBalance = qty;
    const { data: inserted, error: insErr } = await supabase
      .from('item_batches')
      .insert({
        client_id: clientId,
        item_id,
        batch_shade_code,
        rack_location: rack_location || null,
        qty_available: qty,
      })
      .select('id')
      .single();

    if (insErr || !inserted) {
      res.status(500).json({ error: insErr?.message || 'Failed to create batch' });
      return;
    }
    batchId = inserted.id;
  }

  await supabase.from('stock_ledger').insert({
    client_id: clientId,
    item_id,
    batch_id: batchId,
    movement_type: 'stock_in',
    qty_change: qty,
    balance_after: newBalance,
    reference_type: 'manual',
    note: note || 'Stock-In',
    created_by: staffUserId,
  });

  res.json({ ok: true, batch_id: batchId, balance_after: newBalance });
});

const stockAdjustSchema = z.object({
  item_id: z.string().uuid(),
  batch_shade_code: z.string().min(1).default('DEFAULT'),
  mode: z.enum(['add', 'remove', 'damaged']).default('add'),
  qty: z.number().positive(),
  note: z.string().optional(),
});

// POST /stock/adjust — Add stock, remove/correct stock, or mark damaged in godown with immutable ledger entry
stockRouter.post('/adjust', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = stockAdjustSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stock adjustment payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const { item_id, batch_shade_code, mode, qty, note } = parsed.data;

  const { data: existing } = await supabase
    .from('item_batches')
    .select('id, qty_available, qty_damaged')
    .eq('client_id', clientId)
    .eq('item_id', item_id)
    .eq('batch_shade_code', batch_shade_code)
    .maybeSingle();

  let batchId: string;
  let newAvail: number;
  let newDamaged: number;

  if (mode === 'add') {
    if (existing) {
      newAvail = Number(existing.qty_available) + qty;
      newDamaged = Number(existing.qty_damaged);
      const { error } = await supabase
        .from('item_batches')
        .update({ qty_available: newAvail, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      batchId = existing.id;
    } else {
      newAvail = qty;
      newDamaged = 0;
      const { data: inserted, error } = await supabase
        .from('item_batches')
        .insert({
          client_id: clientId,
          item_id,
          batch_shade_code,
          qty_available: qty,
        })
        .select('id')
        .single();
      if (error || !inserted) {
        res.status(500).json({ error: error?.message || 'Failed to create batch' });
        return;
      }
      batchId = inserted.id;
    }
  } else {
    if (!existing) {
      res.status(400).json({ error: 'No available stock batch found to deduct from' });
      return;
    }
    const currAvail = Number(existing.qty_available);
    if (qty > currAvail) {
      res.status(400).json({ error: `Only ${currAvail} available in stock` });
      return;
    }
    newAvail = currAvail - qty;
    newDamaged = mode === 'damaged' ? Number(existing.qty_damaged) + qty : Number(existing.qty_damaged);
    const { error } = await supabase
      .from('item_batches')
      .update({
        qty_available: newAvail,
        qty_damaged: newDamaged,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    batchId = existing.id;
  }

  const movementType = mode === 'add' ? 'stock_in' : 'adjustment';
  const qtyChange = mode === 'add' ? qty : -qty;
  const defaultNote =
    mode === 'add' ? 'Manual Stock-In' : mode === 'damaged' ? 'Marked Damaged in Godown' : 'Manual Stock-Out / Adjustment';

  await supabase.from('stock_ledger').insert({
    client_id: clientId,
    item_id,
    batch_id: batchId,
    movement_type: movementType,
    qty_change: qtyChange,
    balance_after: newAvail,
    reference_type: 'manual',
    note: note?.trim() || defaultNote,
    created_by: staffUserId,
  });

  res.json({ ok: true, batch_id: batchId, balance_after: newAvail, qty_damaged: newDamaged });
});

// POST /stock/parse-bill — Parses uploaded Purchase Bill PDF or Photo strictly in memory (never saved to DB/Storage)
stockRouter.post(
  '/parse-bill',
  requireStaffAuth,
  upload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    try {
      let rawText = typeof req.body?.raw_text === 'string' ? req.body.raw_text : '';

      if (req.file?.buffer) {
        const mime = (req.file.mimetype || '').toLowerCase();
        const isImage =
          mime.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(req.file.originalname || '');

        if (isImage) {
          const parsed = await parsePurchaseBillImage(req.file.buffer, mime || 'image/jpeg');
          // Buffer goes out of scope immediately — never persisted anywhere
          res.json({ ok: true, parsed });
          return;
        }

        const pdfData = await pdfParse(req.file.buffer);
        rawText = pdfData.text || rawText;
      }

      if (!rawText.trim()) {
        res.status(400).json({ error: 'Upload a bill photo/PDF or paste bill text' });
        return;
      }

      const parsed = await parsePurchaseBillPDF(rawText);
      res.json({ ok: true, parsed });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to scan purchase bill',
      });
    }
  }
);
