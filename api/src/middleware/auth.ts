import { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin } from '../lib/supabase';
import { sanitizeForRole } from './rbac';

export interface StaffContext {
  authUserId: string;
  staffUserId: string;
  clientId: string;
  role: 'owner' | 'counter' | 'godown' | 'salesman' | 'ca_readonly';
  name: string;
}

export interface AuthedRequest extends Request {
  staff?: StaffContext;
}

const CA_READONLY_ALLOWED_POSTS = ['/ops/ask', '/gst/gstr2b/reconcile', '/ops/gst/gstr2b/reconcile'];

/**
 * Verifies the Supabase Bearer JWT and resolves the active staff_users record.
 * Never trusts client_id passed from the browser.
 */
export async function requireStaffAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Supabase environment variables are not configured' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }

  const { data: staff, error: staffError } = await supabase
    .from('staff_users')
    .select('id, client_id, role, name, is_active')
    .eq('auth_user_id', userData.user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (staffError || !staff) {
    res.status(403).json({ error: 'No active staff profile linked to this account' });
    return;
  }

  const role = staff.role as StaffContext['role'];
  req.staff = {
    authUserId: userData.user.id,
    staffUserId: staff.id,
    clientId: staff.client_id,
    role,
    name: staff.name,
  };

  // Enforce CA Read-Only write protection (allow read-only analysis POSTs)
  const fullPath = `${req.baseUrl || ''}${req.path || ''}`;
  if (
    role === 'ca_readonly' &&
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) &&
    !CA_READONLY_ALLOWED_POSTS.some((p) => fullPath.endsWith(p))
  ) {
    res.status(403).json({ error: 'CA Read-Only account cannot modify records', code: 'CA_READONLY' });
    return;
  }

  // Enforce mandatory DTO sanitization per role before sending JSON responses
  if (role !== 'owner') {
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => origJson(sanitizeForRole(role, body))) as Response['json'];
  }

  next();
}
