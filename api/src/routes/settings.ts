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
  dc_title?: string;
  dc_godown_location?: string;
  dc_receiver_declaration?: string;
  dc_terms?: string;
  invoice_terms?: string;
  pricing_enabled?: boolean;
  show_prices_on_dc?: boolean;
  show_mrp_on_dc?: boolean;
  show_discount_on_dc?: boolean;
  show_hsn?: boolean;
  show_shade?: boolean;
  auto_print_on_approve?: boolean;
  accent_color?: string;
  logo_path?: string | null;
  signature_path?: string | null;
  dc_prefix?: string;
  inv_prefix?: string;
  ret_prefix?: string;
}

export const DEFAULT_TEMPLATE_SETTINGS: Required<TemplateSettings> = {
  shop_address: 'Ghat Road, Nagpur, Maharashtra',
  shop_phone: '',
  bank_details: '',
  dc_title: 'DELIVERY CHALLAN (OUT)',
  dc_godown_location: 'GODOWN (A)',
  dc_receiver_declaration: 'We have received the above mentioned goods in good order and condition.',
  dc_terms: '',
  invoice_terms: 'Subject to Nagpur jurisdiction. E. & O.E.',
  pricing_enabled: true,
  show_prices_on_dc: false,
  show_mrp_on_dc: false,
  show_discount_on_dc: false,
  show_hsn: true,
  show_shade: true,
  auto_print_on_approve: true,
  accent_color: '#4F46E5',
  logo_path: null,
  signature_path: null,
  dc_prefix: 'DC',
  inv_prefix: 'INV',
  ret_prefix: 'RET',
};

function sanitizePrefix(val: string | undefined, fallback: string): string {
  const clean = (val || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 5);
  return clean || fallback;
}

const updateTemplateSchema = z.object({
  business_name: z.string().min(2).optional(),
  gstin: z.string().nullable().optional(),
  shop_address: z.string().max(300).optional(),
  shop_phone: z.string().max(40).optional(),
  bank_details: z.string().max(400).optional(),
  dc_title: z.string().max(80).optional(),
  dc_godown_location: z.string().max(80).optional(),
  dc_receiver_declaration: z.string().max(240).optional(),
  dc_terms: z.string().max(500).optional(),
  invoice_terms: z.string().max(500).optional(),
  pricing_enabled: z.boolean().optional(),
  show_prices_on_dc: z.boolean().optional(),
  show_mrp_on_dc: z.boolean().optional(),
  show_discount_on_dc: z.boolean().optional(),
  show_hsn: z.boolean().optional(),
  show_shade: z.boolean().optional(),
  auto_print_on_approve: z.boolean().optional(),
  accent_color: z.string().max(20).optional(),
  dc_prefix: z.string().max(8).optional(),
  inv_prefix: z.string().max(8).optional(),
  ret_prefix: z.string().max(8).optional(),
  next_dc_number: z.number().int().min(1).max(999999).optional(),
  next_inv_number: z.number().int().min(1).max(999999).optional(),
  next_ret_number: z.number().int().min(1).max(999999).optional(),
});

// GET /settings/template — Returns merged template settings, next series numbers, and signed asset URLs
settingsRouter.get('/template', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;

  const { data: client, error } = await supabase
    .from('clients')
    .select('id, business_name, gstin, city, state, dc_seq, inv_seq, ret_seq, template_settings')
    .eq('id', clientId)
    .single();

  if (error || !client) {
    res.json({
      ok: true,
      migrationPending: true,
      settings: DEFAULT_TEMPLATE_SETTINGS,
      numbering: { next_dc_number: 1, next_inv_number: 1, next_ret_number: 1 },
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
    numbering: {
      next_dc_number: Number(client.dc_seq || 0) + 1,
      next_inv_number: Number(client.inv_seq || 0) + 1,
      next_ret_number: Number(client.ret_seq || 0) + 1,
    },
    logo_url: logoUrl,
    signature_url: signatureUrl,
  });
});

// PUT /settings/template — Saves custom DC & GST Invoice branding + starting series numbers
settingsRouter.put('/template', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = updateTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template settings', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const {
    business_name,
    gstin,
    next_dc_number,
    next_inv_number,
    next_ret_number,
    dc_prefix,
    inv_prefix,
    ret_prefix,
    ...templateFields
  } = parsed.data;

  const { data: current } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', clientId)
    .maybeSingle();

  const existingTpl = (current?.template_settings as TemplateSettings) || {};
  const nextSettings: TemplateSettings = {
    ...DEFAULT_TEMPLATE_SETTINGS,
    ...existingTpl,
    ...templateFields,
    ...(dc_prefix !== undefined ? { dc_prefix: sanitizePrefix(dc_prefix, 'DC') } : {}),
    ...(inv_prefix !== undefined ? { inv_prefix: sanitizePrefix(inv_prefix, 'INV') } : {}),
    ...(ret_prefix !== undefined ? { ret_prefix: sanitizePrefix(ret_prefix, 'RET') } : {}),
  };

  const updatePayload: Record<string, unknown> = { template_settings: nextSettings };
  if (business_name) updatePayload.business_name = business_name.trim();
  if (gstin !== undefined) updatePayload.gstin = gstin ? gstin.trim().toUpperCase() : null;
  if (next_dc_number !== undefined) updatePayload.dc_seq = Math.max(0, next_dc_number - 1);
  if (next_inv_number !== undefined) updatePayload.inv_seq = Math.max(0, next_inv_number - 1);
  if (next_ret_number !== undefined) updatePayload.ret_seq = Math.max(0, next_ret_number - 1);

  const { error } = await supabase.from('clients').update(updatePayload).eq('id', clientId);
  if (error) {
    res.status(500).json({ error: error.message });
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
