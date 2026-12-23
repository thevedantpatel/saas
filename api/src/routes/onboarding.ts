import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../lib/supabase';

export const onboardingRouter = Router();

const setupSchema = z.object({
  business_name: z.string().min(2),
  gstin: z.string().optional(),
  einvoice_required: z.boolean().default(false),
  staff_name: z.string().min(2),
  phone_number: z.string().min(10),
});

/**
 * POST /onboarding/setup
 * Bootstraps a new distributor tenant (clients + owner staff_users row) for a signed-in Supabase user
 * who does not yet belong to a tenant.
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

  const normalizedPhone = parsed.data.phone_number.replace(/[^\d]/g, '');
  const { data: staff, error: staffErr } = await supabase
    .from('staff_users')
    .insert({
      client_id: client.id,
      auth_user_id: userData.user.id,
      name: parsed.data.staff_name.trim(),
      phone_number: normalizedPhone.startsWith('91') ? normalizedPhone : `91${normalizedPhone}`,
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
