import { SupabaseClient } from '@supabase/supabase-js';

/**
 * Checks whether a GST-book entry on `dateIso` (YYYY-MM-DD) falls on or before
 * the tenant's configured `gst_lock_until` date in `clients.template_settings`.
 */
export async function checkGstPeriodLock(
  supabase: SupabaseClient,
  clientId: string,
  bookType: 'gst' | 'memo',
  dateIso: string
): Promise<{ locked: boolean; lockUntil?: string }> {
  if (bookType !== 'gst') return { locked: false };
  const { data } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', clientId)
    .maybeSingle();
  const lockUntil = (data?.template_settings as { gst_lock_until?: string | null } | null)?.gst_lock_until;
  if (!lockUntil || !/^\d{4}-\d{2}-\d{2}$/.test(lockUntil)) {
    return { locked: false };
  }
  const cleanDate = String(dateIso || '').slice(0, 10);
  if (cleanDate && cleanDate <= lockUntil) {
    return { locked: true, lockUntil };
  }
  return { locked: false };
}
