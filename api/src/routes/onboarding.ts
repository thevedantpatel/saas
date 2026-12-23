import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getSupabaseAdmin, createEphemeralSupabaseClient } from '../lib/supabase';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';

export const onboardingRouter = Router();

// In-memory OTP store (5-minute TTL) for zero-cost pilot OTP verification
const otpStore = new Map<string, { code: string; expiresAt: number }>();

function derivePhoneSecret(normalizedPhone: string): string {
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY || 'tradeflow-nagpur-salt';
  return crypto.createHmac('sha256', salt).update(normalizedPhone).digest('hex').slice(0, 32);
}

const phoneSendSchema = z.object({
  phone: z.string().min(10).max(15),
});

/**
 * POST /onboarding/phone-otp/send
 * Issues a 6-digit OTP for +91 mobile login (no paid SMS gateway required during pilot).
 */
onboardingRouter.post('/phone-otp/send', async (req: Request, res: Response) => {
  const parsed = phoneSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    return;
  }

  const digits = parsed.data.phone.replace(/[^\d]/g, '').slice(-10);
  if (digits.length !== 10) {
    res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number' });
    return;
  }

  const normalized = `91${digits}`;
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otpStore.set(normalized, { code, expiresAt: Date.now() + 5 * 60 * 1000 });

  res.json({
    ok: true,
    phone: normalized,
    // Surfaced in pilot mode when no SMS provider is connected so users can verify immediately
    pilotOtp: process.env.SMS_PROVIDER ? undefined : code,
  });
});

const phoneVerifySchema = z.object({
  phone: z.string().min(10).max(15),
  otp: z.string().length(6),
});

/**
 * POST /onboarding/phone-otp/verify
 * Verifies the 6-digit OTP, creates/loads the Supabase Auth account, returns a real session,
 * and tells the client whether the user already belongs to a distributor workspace.
 */
onboardingRouter.post('/phone-otp/verify', async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  const parsed = phoneVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the 6-digit OTP' });
    return;
  }

  const digits = parsed.data.phone.replace(/[^\d]/g, '').slice(-10);
  const normalized = `91${digits}`;
  const record = otpStore.get(normalized);

  if (!record || Date.now() > record.expiresAt || record.code !== parsed.data.otp) {
    res.status(401).json({ error: 'Invalid or expired OTP. Tap resend to get a fresh code.' });
    return;
  }
  otpStore.delete(normalized);

  const syntheticEmail = `${normalized}@tradeflow.nagpur.local`;
  const derivedPassword = derivePhoneSecret(normalized);

  const authClient = createEphemeralSupabaseClient();
  if (!authClient) {
    res.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  // Attempt sign-in on an isolated client so getSupabaseAdmin() keeps service_role privileges
  let signInRes = await authClient.auth.signInWithPassword({
    email: syntheticEmail,
    password: derivedPassword,
  });

  if (signInRes.error || !signInRes.data.session) {
    const createRes = await supabase.auth.admin.createUser({
      email: syntheticEmail,
      password: derivedPassword,
      email_confirm: true,
      user_metadata: { phone_number: normalized },
    });

    if (createRes.error && !createRes.error.message.toLowerCase().includes('already')) {
      res.status(500).json({ error: createRes.error.message });
      return;
    }

    signInRes = await authClient.auth.signInWithPassword({
      email: syntheticEmail,
      password: derivedPassword,
    });
  }

  if (signInRes.error || !signInRes.data.session || !signInRes.data.user) {
    res.status(500).json({ error: signInRes.error?.message || 'Could not establish session' });
    return;
  }

  let { data: staff } = await supabase
    .from('staff_users')
    .select('id, client_id')
    .eq('auth_user_id', signInRes.data.user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (!staff) {
    const { data: byPhone } = await supabase
      .from('staff_users')
      .select('id, client_id')
      .eq('phone_number', normalized)
      .eq('is_active', true)
      .maybeSingle();

    if (byPhone) {
      await supabase
        .from('staff_users')
        .update({ auth_user_id: signInRes.data.user.id })
        .eq('id', byPhone.id);
      staff = byPhone;
    }
  }

  res.json({
    ok: true,
    hasWorkspace: Boolean(staff),
    session: {
      access_token: signInRes.data.session.access_token,
      refresh_token: signInRes.data.session.refresh_token,
    },
  });
});

const setupSchema = z.object({
  business_name: z.string().min(2),
  gstin: z.string().optional(),
  einvoice_required: z.boolean().default(false),
  staff_name: z.string().min(2).default('Owner'),
  phone_number: z.string().min(10),
  verticals: z.array(z.string()).optional(),
});

/**
 * POST /onboarding/setup
 * Bootstraps a new distributor tenant (clients + owner staff_users row).
 */
onboardingRouter.post('/setup', async (req: Request, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Supabase environment variables are not configured' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization token' });
    return;
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser(authHeader.slice(7).trim());
  if (userErr || !userData.user) {
    res.status(401).json({ error: 'Invalid session' });
    return;
  }

  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid setup details', details: parsed.error.flatten() });
    return;
  }

  const { data: existingStaff } = await supabase
    .from('staff_users')
    .select('id, client_id')
    .eq('auth_user_id', userData.user.id)
    .maybeSingle();

  if (existingStaff) {
    res.json({ ok: true, alreadySetup: true, staff: existingStaff });
    return;
  }

  const digits = parsed.data.phone_number.replace(/[^\d]/g, '').slice(-10);
  const normalizedPhone = `91${digits}`;

  const { data: existingByPhone } = await supabase
    .from('staff_users')
    .select('id, client_id, name, role')
    .eq('phone_number', normalizedPhone)
    .maybeSingle();

  if (existingByPhone) {
    await supabase
      .from('staff_users')
      .update({ auth_user_id: userData.user.id })
      .eq('id', existingByPhone.id);
    res.json({ ok: true, linkedExisting: true, staff: existingByPhone });
    return;
  }

  const { data: client, error: clientErr } = await supabase
    .from('clients')
    .insert({
      business_name: parsed.data.business_name.trim(),
      gstin: parsed.data.gstin?.trim() || null,
      einvoice_required: parsed.data.einvoice_required,
    })
    .select('id, business_name')
    .single();

  if (clientErr || !client) {
    res.status(500).json({ error: clientErr?.message || 'Failed to create client' });
    return;
  }

  const { data: staff, error: staffErr } = await supabase
    .from('staff_users')
    .insert({
      client_id: client.id,
      auth_user_id: userData.user.id,
      name: parsed.data.staff_name.trim(),
      phone_number: normalizedPhone,
      role: 'owner',
    })
    .select('id, client_id, name, role')
    .single();

  if (staffErr || !staff) {
    res.status(500).json({ error: staffErr?.message || 'Failed to create staff profile' });
    return;
  }

  res.status(201).json({ ok: true, client, staff });
});

/**
 * POST /onboarding/load-samples
 * Day-1 Launchpad: imports all 20 Nagpur SKUs from master_catalog with realistic MRPs,
 * Nagpur carpenter slang aliases, and opening shade/batch stock so new shops can test in 10 seconds.
 */
onboardingRouter.post('/load-samples', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;

  const { data: existingRows } = await supabase
    .from('client_items')
    .select('master_item_id')
    .eq('client_id', clientId);

  const existingMasterIds = new Set(
    (existingRows || []).map((r) => r.master_item_id).filter(Boolean)
  );

  const { data: masterRows, error } = await supabase.from('master_catalog').select('*').limit(60);
  if (error || !masterRows?.length) {
    res.status(500).json({ error: 'Master catalog is empty. Run seed.sql in Supabase first.' });
    return;
  }

  let imported = 0;
  for (const m of masterRows) {
    if (existingMasterIds.has(m.id)) continue;

    const specs = (m.specs as Record<string, unknown> | null) || {};
    const isShadeTracked =
      typeof specs.track_batch_shade === 'boolean'
        ? specs.track_batch_shade
        : m.category === 'tiles' || m.category === 'laminates' || m.category === 'panels';
    const aliases = Array.isArray(specs.aliases) ? specs.aliases.map(String) : [];
    const mrp = typeof specs.mrp === 'number' ? specs.mrp : 1200;
    const altUom = typeof specs.alt_uom === 'string' ? specs.alt_uom : null;
    const conversionFactor =
      typeof specs.conversion_factor === 'number' ? specs.conversion_factor : null;
    const rack =
      m.category === 'tiles'
        ? 'Yard-T1'
        : m.category === 'panels'
          ? 'Rack-P1'
          : m.category === 'glue'
            ? 'Chem-C1'
            : 'Rack-A2';

    const { data: ci } = await supabase
      .from('client_items')
      .insert({
        client_id: clientId,
        master_item_id: m.id,
        item_name: m.item_name,
        brand: m.brand,
        category: m.category,
        hsn_code: m.hsn_code,
        gst_rate: m.gst_rate ?? 18,
        mrp,
        base_uom: m.base_uom,
        alt_uom: altUom,
        conversion_factor: conversionFactor,
        track_batch_shade: isShadeTracked,
        default_rack: rack,
        specs,
        ai_aliases: aliases,
      })
      .select('id')
      .single();

    if (ci) {
      imported += 1;
      const batchCode = isShadeTracked ? 'Shade A' : 'DEFAULT';
      const { data: batch } = await supabase
        .from('item_batches')
        .insert({
          client_id: clientId,
          item_id: ci.id,
          batch_shade_code: batchCode,
          rack_location: rack,
          qty_available: 40,
        })
        .select('id')
        .single();

      if (batch) {
        await supabase.from('stock_ledger').insert({
          client_id: clientId,
          item_id: ci.id,
          batch_id: batch.id,
          movement_type: 'stock_in',
          qty_change: 40,
          balance_after: 40,
          reference_type: 'manual',
          note: 'Master Catalog 2026 Load',
          created_by: staffUserId,
        });
      }
    }
  }

  res.json({ ok: true, imported });
});
