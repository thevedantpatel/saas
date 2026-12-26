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
  gst_lock_until?: string | null;
}

export const DEFAULT_TEMPLATE_SETTINGS: Required<TemplateSettings> = {
  shop_address: 'Main Market Road, Your City',
  shop_phone: '',
  bank_details: '',
  dc_title: 'DELIVERY CHALLAN (OUT)',
  dc_godown_location: 'GODOWN (A)',
  dc_receiver_declaration: 'We have received the above mentioned goods in good order and condition.',
  dc_terms: '',
  invoice_terms: 'Subject to local jurisdiction. E. & O.E.',
  pricing_enabled: true,
  show_prices_on_dc: false,
  show_mrp_on_dc: false,
  show_discount_on_dc: false,
  show_hsn: true,
  show_shade: true,
  auto_print_on_approve: false,
  accent_color: '#C85A32',
  logo_path: null,
  signature_path: null,
  dc_prefix: 'DC',
  inv_prefix: 'INV',
  ret_prefix: 'RET',
  gst_lock_until: null,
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
  gst_lock_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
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

const updateProfileSchema = z.object({
  staff_name: z.string().min(1).max(120).optional(),
  staff_phone: z.string().min(10).max(20).optional(),
  business_name: z.string().min(2).max(160).optional(),
  gstin: z.string().max(25).nullable().optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  shop_address: z.string().max(300).optional(),
  shop_phone: z.string().max(40).optional(),
  bank_details: z.string().max(400).optional(),
});

// PUT /settings/profile — Updates logged-in staff personal profile + business info
settingsRouter.put('/profile', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile fields', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const d = parsed.data;

  // 1. Update staff_users personal details
  const staffUpdate: Record<string, unknown> = {};
  if (d.staff_name !== undefined) staffUpdate.name = d.staff_name.trim();
  if (d.staff_phone !== undefined) {
    const digits = d.staff_phone.replace(/\D/g, '');
    if (digits.length === 10) staffUpdate.phone_number = `91${digits}`;
    else if (digits.length >= 10) staffUpdate.phone_number = digits;
  }

  if (Object.keys(staffUpdate).length > 0) {
    const { error: staffErr } = await supabase
      .from('staff_users')
      .update(staffUpdate)
      .eq('id', staffUserId)
      .eq('client_id', clientId);
    if (staffErr) {
      res.status(500).json({ error: staffErr.message });
      return;
    }
  }

  // 2. Update clients business details & merged template_settings
  const { data: current } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', clientId)
    .maybeSingle();

  const existingTpl = (current?.template_settings as TemplateSettings) || {};
  const nextTpl: TemplateSettings = {
    ...DEFAULT_TEMPLATE_SETTINGS,
    ...existingTpl,
    ...(d.shop_address !== undefined ? { shop_address: d.shop_address.trim() } : {}),
    ...(d.shop_phone !== undefined ? { shop_phone: d.shop_phone.trim() } : {}),
    ...(d.bank_details !== undefined ? { bank_details: d.bank_details.trim() } : {}),
  };

  const clientUpdate: Record<string, unknown> = { template_settings: nextTpl };
  if (d.business_name !== undefined) clientUpdate.business_name = d.business_name.trim();
  if (d.gstin !== undefined) clientUpdate.gstin = d.gstin ? d.gstin.trim().toUpperCase() : null;
  if (d.city !== undefined) clientUpdate.city = d.city.trim();
  if (d.state !== undefined) clientUpdate.state = d.state.trim();

  const { error: clientErr } = await supabase
    .from('clients')
    .update(clientUpdate)
    .eq('id', clientId);
  if (clientErr) {
    res.status(500).json({ error: clientErr.message });
    return;
  }

  res.json({ ok: true });
});

const commissionRuleSchema = z.object({
  id: z.string().min(1),
  scope_type: z.enum(['default', 'category', 'brand', 'item']),
  category: z.string().nullable().optional(),
  brand: z.string().nullable().optional(),
  item_id: z.string().uuid().nullable().optional(),
  commission_pct: z.number().min(0).max(100),
});

const partyCommissionsSchema = z.object({
  party_id: z.string().uuid(),
  rules: z.array(commissionRuleSchema).max(100),
});

// PUT /settings/party-commissions — Saves category/brand/SKU-wise hidden commission rules per party
settingsRouter.put('/party-commissions', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = partyCommissionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid commission rules payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const { party_id, rules } = parsed.data;

  const { data: current } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', clientId)
    .maybeSingle();

  const existingTpl = ((current?.template_settings as Record<string, unknown>) || {}) as Record<
    string,
    unknown
  >;
  const existingMap =
    (existingTpl.party_commission_rules as Record<string, unknown> | undefined) || {};

  const nextMap = {
    ...existingMap,
    [party_id]: rules,
  };

  const nextTpl = {
    ...DEFAULT_TEMPLATE_SETTINGS,
    ...existingTpl,
    party_commission_rules: nextMap,
  };

  const { error } = await supabase
    .from('clients')
    .update({ template_settings: nextTpl })
    .eq('id', clientId);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true, party_commission_rules: nextMap });
});

// GET /settings/staff — List tenant staff members for Staff Role Lock
settingsRouter.get('/staff', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const { data, error } = await supabase
    .from('staff_users')
    .select('id, name, phone_number, role, is_active, created_at')
    .eq('client_id', clientId)
    .order('created_at', { ascending: true });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true, staff: data || [] });
});

// POST /settings/staff — Owner adds a new staff member or CA Read-Only user
settingsRouter.post('/staff', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  if (req.staff!.role !== 'owner') {
    res.status(403).json({ error: 'Only Owner can add staff members' });
    return;
  }
  const name = String(req.body?.name || '').trim();
  const rawPhone = String(req.body?.phone_number || '').replace(/\D/g, '').slice(-10);
  const role = String(req.body?.role || 'counter');
  const pin = String(req.body?.pin || '1234').trim();

  if (!name || rawPhone.length < 10) {
    res.status(400).json({ error: 'Name and valid 10-digit mobile number are required' });
    return;
  }
  if (!['owner', 'counter', 'godown', 'salesman', 'ca_readonly'].includes(role)) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }
  if (pin.length < 4) {
    res.status(400).json({ error: 'Temporary password/PIN must be at least 4 characters' });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const crypto = await import('crypto');
  const normalized = `91${rawPhone}`;
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY || 'tradeflow-nagpur-salt';
  const derivedPassword = crypto.createHash('sha256').update(`${normalized}:${pin}:${salt}`).digest('hex').slice(0, 24);
  const syntheticEmail = `${normalized}@tradeflow.nagpur.local`;

  const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
    email: syntheticEmail,
    password: derivedPassword,
    email_confirm: true,
    user_metadata: { name, phone: rawPhone, role },
  });

  if (authErr || !createdAuth?.user) {
    res.status(409).json({
      error: authErr?.message || 'A user with this mobile number already exists.',
    });
    return;
  }

  const { data: staffRow, error: insErr } = await supabase
    .from('staff_users')
    .insert({
      client_id: req.staff!.clientId,
      auth_user_id: createdAuth.user.id,
      name,
      phone_number: normalized,
      role,
      is_active: true,
    })
    .select('id, name, phone_number, role, is_active, created_at')
    .single();

  if (insErr) {
    res.status(409).json({ error: insErr.message });
    return;
  }
  res.status(201).json({ ok: true, staff: staffRow });
});

// PATCH /settings/staff/:id — Owner updates a staff member's role or active flag
settingsRouter.patch('/staff/:id', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  if (req.staff!.role !== 'owner') {
    res.status(403).json({ error: 'Only Owner can change staff roles' });
    return;
  }
  const role = req.body?.role ? String(req.body.role) : undefined;
  const isActive = typeof req.body?.is_active === 'boolean' ? req.body.is_active : undefined;
  if (role && !['owner', 'counter', 'godown', 'salesman', 'ca_readonly'].includes(role)) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }
  const update: Record<string, unknown> = {};
  if (role) update.role = role;
  if (isActive !== undefined) update.is_active = isActive;

  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('staff_users')
    .update(update)
    .eq('id', String(req.params.id))
    .eq('client_id', req.staff!.clientId)
    .select('id, name, phone_number, role, is_active')
    .single();
  if (error) {
    res.status(409).json({
      error: error.message.includes('check constraint')
        ? 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase to enable Salesman & CA Read-Only roles.'
        : error.message,
    });
    return;
  }
  res.json({ ok: true, staff: data });
});

// PATCH /settings/lang — Update preferred language (en/hi/mr/gu)
settingsRouter.patch('/lang', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const lang = String(req.body?.preferred_lang || 'en');
  if (!['en', 'hi', 'mr', 'gu'].includes(lang)) {
    res.status(400).json({ error: 'Unsupported language' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { data: current } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', req.staff!.clientId)
    .maybeSingle();
  const tpl = { ...((current?.template_settings as Record<string, unknown>) || {}), preferred_lang: lang };
  await supabase.from('clients').update({ template_settings: tpl }).eq('id', req.staff!.clientId);
  res.json({ ok: true, preferred_lang: lang });
});
