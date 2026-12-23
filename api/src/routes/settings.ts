import { Router, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';

export const settingsRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
});

export interface TemplateSettings {
  shop_address?: string;
  shop_phone?: string;
  bank_details?: string;
  dc_terms?: string;
  invoice_terms?: string;
  show_mrp_on_dc?: boolean;
  show_discount_on_dc?: boolean;
  show_hsn?: boolean;
  show_shade?: boolean;
  accent_color?: string;
  logo_path?: string | null;
  signature_path?: string | null;
}

export const DEFAULT_TEMPLATE_SETTINGS: Required<TemplateSettings> = {
  shop_address: 'Ghat Road, Nagpur, Maharashtra',
  shop_phone: '',
  bank_details: '',
  dc_terms:
    'Goods dispatched in good condition. Please verify tile shade/batch before installation.',
  invoice_terms: 'Subject to Nagpur jurisdiction. E. & O.E.',
  show_mrp_on_dc: false,
  show_discount_on_dc: false,
  show_hsn: true,
  show_shade: true,
  accent_color: '#4F46E5',
  logo_path: null,
  signature_path: null,
};

const updateTemplateSchema = z.object({
  business_name: z.string().min(2).optional(),
  gstin: z.string().nullable().optional(),
  shop_address: z.string().max(300).optional(),
  shop_phone: z.string().max(40).optional(),
  bank_details: z.string().max(400).optional(),
  dc_terms: z.string().max(500).optional(),
  invoice_terms: z.string().max(500).optional(),
  show_mrp_on_dc: z.boolean().optional(),
  show_discount_on_dc: z.boolean().optional(),
  show_hsn: z.boolean().optional(),
  show_shade: z.boolean().optional(),
  accent_color: z.string().max(20).optional(),
});

// GET /settings/template — Returns merged template settings + signed asset URLs
settingsRouter.get('/template', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;

  const { data: client, error } = await supabase
    .from('clients')
    .select('id, business_name, gstin, city, state, template_settings')
    .eq('id', clientId)
    .single();

  if (error || !client) {
    // Graceful fallback if 002_template_settings.sql hasn't been run yet
    res.json({
      ok: true,
      migrationPending: true,
      settings: DEFAULT_TEMPLATE_SETTINGS,
      logo_url: null,
      signature_url: null,
    });
    return;
  }

  const merged: Required<TemplateSettings> = {
    ...DEFAULT_TEMPLATE_SETTINGS,
    ...((client.template_settings as TemplateSettings) || {}),
  };

  let logoUrl: string | null = null;
  let signatureUrl: string | null = null;

  if (merged.logo_path) {
    const { data } = await supabase.storage.from('documents').createSignedUrl(merged.logo_path, 3600);
    logoUrl = data?.signedUrl || null;
  }
  if (merged.signature_path) {
    const { data } = await supabase.storage
      .from('documents')
      .createSignedUrl(merged.signature_path, 3600);
    signatureUrl = data?.signedUrl || null;
  }

  res.json({
    ok: true,
    business_name: client.business_name,
    gstin: client.gstin,
    settings: merged,
    logo_url: logoUrl,
    signature_url: signatureUrl,
  });
});

// PUT /settings/template — Saves custom DC & GST Invoice branding/template preferences
settingsRouter.put('/template', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = updateTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template settings', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const { business_name, gstin, ...templateFields } = parsed.data;

  const { data: current } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', clientId)
    .maybeSingle();

  const nextSettings: TemplateSettings = {
    ...DEFAULT_TEMPLATE_SETTINGS,
    ...((current?.template_settings as TemplateSettings) || {}),
    ...templateFields,
  };

  const updatePayload: Record<string, unknown> = { template_settings: nextSettings };
  if (business_name) updatePayload.business_name = business_name.trim();
  if (gstin !== undefined) updatePayload.gstin = gstin ? gstin.trim().toUpperCase() : null;

  const { error } = await supabase.from('clients').update(updatePayload).eq('id', clientId);
  if (error) {
    res.status(500).json({
      error: error.message.includes('template_settings')
        ? 'Please run migration 002_template_settings.sql in Supabase SQL Editor first.'
        : error.message,
    });
    return;
  }

  res.json({ ok: true, settings: nextSettings });
});

// POST /settings/upload-asset?kind=logo|signature — Uploads distributor logo or stamp/signature
settingsRouter.post(
  '/upload-asset',
  requireStaffAuth,
  upload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    const kind = req.query.kind === 'signature' ? 'signature' : 'logo';
    const file = req.file;
    if (!file || !file.buffer) {
      res.status(400).json({ error: 'Please upload a PNG or JPG image' });
      return;
    }

    const ext = file.mimetype === 'image/jpeg' ? 'jpg' : 'png';
    const supabase = getSupabaseAdmin()!;
    const { clientId } = req.staff!;
    const storagePath = `${clientId}/assets/${kind}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from('documents')
      .upload(storagePath, file.buffer, { contentType: file.mimetype || 'image/png', upsert: true });

    if (upErr) {
      res.status(500).json({ error: upErr.message });
      return;
    }

    const { data: current } = await supabase
      .from('clients')
      .select('template_settings')
      .eq('id', clientId)
      .maybeSingle();

    const nextSettings: TemplateSettings = {
      ...DEFAULT_TEMPLATE_SETTINGS,
      ...((current?.template_settings as TemplateSettings) || {}),
      ...(kind === 'logo' ? { logo_path: storagePath } : { signature_path: storagePath }),
    };

    await supabase.from('clients').update({ template_settings: nextSettings }).eq('id', clientId);

    const { data: signed } = await supabase.storage
      .from('documents')
      .createSignedUrl(storagePath, 3600);

    res.json({ ok: true, kind, path: storagePath, url: signed?.signedUrl || null });
  }
);
