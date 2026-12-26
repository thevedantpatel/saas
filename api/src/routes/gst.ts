import { Router, Response } from 'express';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { parseGstinLocally } from '../services/gstin';

export const gstRouter = Router();

interface NormalizedGstPayload {
  legal_name: string | null;
  trade_name: string | null;
  status: string | null;
  taxpayer_type: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  state_code: string | null;
  pincode: string | null;
  raw_json: Record<string, unknown> | null;
}

function normalizeLiveGstResponse(raw: Record<string, unknown>, fallbackState: string | null, fallbackStateCode: string | null): NormalizedGstPayload {
  const root = (raw.data as Record<string, unknown>) || (raw.taxpayerInfo as Record<string, unknown>) || raw;
  const pradr = (root.pradr as Record<string, unknown>) || {};
  const addr = (pradr.addr as Record<string, unknown>) || {};

  const addrParts = [addr.bno, addr.bnm, addr.flno, addr.st, addr.loc]
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean);

  const address =
    (typeof pradr.adr === 'string' && pradr.adr.trim()) ||
    (typeof root.address === 'string' && root.address.trim()) ||
    addrParts.join(', ') ||
    null;

  const city =
    (typeof addr.dst === 'string' && addr.dst.trim()) ||
    (typeof addr.city === 'string' && addr.city.trim()) ||
    (typeof root.city === 'string' && root.city.trim()) ||
    null;

  const state =
    (typeof addr.stcd === 'string' && addr.stcd.trim()) ||
    (typeof root.state === 'string' && root.state.trim()) ||
    fallbackState ||
    null;

  const pincode =
    (typeof addr.pncd === 'string' && addr.pncd.trim()) ||
    (typeof root.pincode === 'string' && root.pincode.trim()) ||
    null;

  return {
    legal_name: (root.lgnm as string) || (root.legal_name as string) || null,
    trade_name: (root.tradeNam as string) || (root.trade_name as string) || null,
    status: (root.sts as string) || (root.status as string) || 'Active',
    taxpayer_type: (root.dty as string) || (root.taxpayer_type as string) || null,
    address,
    city,
    state,
    state_code: fallbackStateCode,
    pincode,
    raw_json: raw,
  };
}

// GET /gst/lookup/:gstin — 30-day cached GSTIN Master Data Fetch with local checksum/state fallback
gstRouter.get('/lookup/:gstin', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const rawGstin = String(req.params.gstin || '');
  const parsed = parseGstinLocally(rawGstin);

  if (!parsed.validFormat) {
    res.status(400).json({
      ok: false,
      error: 'Enter a valid 15-character Indian GSTIN (e.g. 27AAPFU0939F1ZV)',
    });
    return;
  }

  const supabase = getSupabaseAdmin();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // 1. Check 30-day cache in Supabase (gracefully ignore if migration 004 not run yet)
  if (supabase) {
    try {
      const { data: cached, error } = await supabase
        .from('gstin_cache')
        .select('*')
        .eq('gstin', parsed.gstin)
        .gte('fetched_at', thirtyDaysAgo)
        .maybeSingle();

      if (!error && cached && (cached.legal_name || cached.trade_name)) {
        res.json({
          ok: true,
          source: 'cache',
          gstin: parsed.gstin,
          checksum_valid: parsed.checksumValid,
          pan: parsed.pan,
          entity_type: parsed.entityType,
          legal_name: cached.legal_name,
          trade_name: cached.trade_name,
          status: cached.status,
          taxpayer_type: cached.taxpayer_type,
          address: cached.address,
          city: cached.city,
          state: cached.state || parsed.state,
          state_code: cached.state_code || parsed.stateCode,
          pincode: cached.pincode,
        });
        return;
      }
    } catch {
      // Ignore cache error if migration pending
    }
  }

  // 2. Call optional live GST Lookup provider if configured in Railway env
  const apiUrl = (process.env.GST_LOOKUP_API_URL || '').trim();
  const apiKey = (process.env.GST_LOOKUP_API_KEY || '').trim();

  if (apiUrl && apiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const targetUrl = apiUrl.includes('{gstin}')
        ? apiUrl.replace('{gstin}', encodeURIComponent(parsed.gstin))
        : `${apiUrl.replace(/\/$/, '')}/${encodeURIComponent(parsed.gstin)}`;

      const r = await fetch(targetUrl, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'x-api-key': apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (r.ok) {
        const json = (await r.json()) as Record<string, unknown>;
        const norm = normalizeLiveGstResponse(json, parsed.state, parsed.stateCode);

        if (supabase && (norm.legal_name || norm.trade_name)) {
          try {
            await supabase.from('gstin_cache').upsert({
              gstin: parsed.gstin,
              legal_name: norm.legal_name,
              trade_name: norm.trade_name,
              status: norm.status,
              taxpayer_type: norm.taxpayer_type,
              address: norm.address,
              city: norm.city,
              state: norm.state,
              state_code: norm.state_code,
              pincode: norm.pincode,
              raw_json: norm.raw_json,
              fetched_at: new Date().toISOString(),
            });
          } catch {
            // Non-blocking cache write
          }
        }

        res.json({
          ok: true,
          source: 'live',
          gstin: parsed.gstin,
          checksum_valid: parsed.checksumValid,
          pan: parsed.pan,
          entity_type: parsed.entityType,
          legal_name: norm.legal_name,
          trade_name: norm.trade_name,
          status: norm.status,
          taxpayer_type: norm.taxpayer_type,
          address: norm.address,
          city: norm.city,
          state: norm.state,
          state_code: norm.state_code,
          pincode: norm.pincode,
        });
        return;
      }
    } catch {
      // Fall through to checksum_only gracefully
    } finally {
      clearTimeout(timer);
    }
  }

  // 3. Always return deterministic local GSTIN checksum + state + PAN entity info
  res.json({
    ok: true,
    source: 'checksum_only',
    gstin: parsed.gstin,
    checksum_valid: parsed.checksumValid,
    pan: parsed.pan,
    entity_type: parsed.entityType,
    legal_name: null,
    trade_name: null,
    status: parsed.checksumValid ? 'Format & State Verified' : 'Invalid Checksum Digit',
    taxpayer_type: null,
    address: null,
    city: null,
    state: parsed.state,
    state_code: parsed.stateCode,
    pincode: null,
    note: apiUrl && apiKey
      ? 'Live GST portal lookup timed out; verified format, state & checksum locally.'
      : 'Connect GST_LOOKUP_API_URL & GST_LOOKUP_API_KEY in Railway to auto-fill Legal Name & Address.',
  });
});
