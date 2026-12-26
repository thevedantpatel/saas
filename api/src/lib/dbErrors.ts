/**
 * Detects Postgres / PostgREST missing table, missing column, or missing RPC errors
 * so new Sprint 2A–4 routes gracefully return { ok: true, migrationPending: true }
 * instead of HTTP 500 before the user executes the SQL migration.
 */
export function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache')
  );
}
