import { Response, NextFunction } from 'express';
import { AuthedRequest, StaffContext } from './auth';

const GODOWN_HIDDEN_KEYS = new Set([
  'mrp',
  'unit_rate',
  'last_purchase_cost',
  'cost_snapshot',
  'min_selling_price',
  'subtotal_taxable',
  'total_cgst',
  'total_sgst',
  'total_igst',
  'total_amount',
  'paid_amount',
  'balance_due',
  'credit_limit',
  'opening_balance',
  'current_balance',
  'commission',
  'commission_amount',
  'commission_pct',
  'bank_accounts',
  'galla_closings',
  'margin',
  'margin_pct',
]);

const COUNTER_HIDDEN_KEYS = new Set([
  'last_purchase_cost',
  'cost_snapshot',
  'margin',
  'margin_pct',
  'commission_ledger',
  'commission_amount',
]);

function stripKeysDeep(val: unknown, forbidden: Set<string>): unknown {
  if (Array.isArray(val)) return val.map((v) => stripKeysDeep(v, forbidden));
  if (val && typeof val === 'object' && !(val instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (forbidden.has(k)) continue;
      if (k.startsWith('margin') || k.startsWith('commission')) {
        if (forbidden === GODOWN_HIDDEN_KEYS) continue;
      }
      out[k] = stripKeysDeep(v, forbidden);
    }
    return out;
  }
  return val;
}

/**
 * Mandatory Role-Based DTO Sanitizer.
 * Strips all prices, totals, costs, banks, and commissions for Godown Boy Mode.
 */
export function sanitizeForRole<T>(role: StaffContext['role'], payload: T): T {
  if (role === 'owner') return payload;
  if (role === 'godown') return stripKeysDeep(payload, GODOWN_HIDDEN_KEYS) as T;
  if (role === 'counter' || role === 'salesman') {
    return stripKeysDeep(payload, COUNTER_HIDDEN_KEYS) as T;
  }
  if (role === 'ca_readonly') {
    return stripKeysDeep(payload, new Set(['commission_ledger', 'commission_amount'])) as T;
  }
  return payload;
}

/** Blocks write methods for CA Read-Only role. */
export function blockCaWrites(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (req.staff?.role === 'ca_readonly' && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    res.status(403).json({ error: 'CA Read-Only account cannot modify records', code: 'CA_READONLY' });
    return;
  }
  next();
}
