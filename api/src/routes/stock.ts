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
