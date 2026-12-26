import { Router, Response } from 'express';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { ramUpload } from '../middleware/upload';
import { getSupabaseAdmin } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/dbErrors';
import {
  computeOrderGuardrails,
  getSmartCompanionChips,
  parseUpiScreenshotBuffer,
  parseVisitingCardBuffer,
  transcribeAudioBuffer,
} from '../services/aiTools';

export const aiRouter = Router();

// POST /ai/scan-upi (RAM-only — image buffer discarded immediately)
aiRouter.post('/scan-upi', requireStaffAuth, ramUpload.single('file'), async (req: AuthedRequest, res: Response) => {
  if (!req.file?.buffer) {
    res.status(400).json({ error: 'Upload a UPI/NEFT screenshot image' });
    return;
  }
  const parsed = await parseUpiScreenshotBuffer(req.file.buffer, req.file.mimetype);
  // Explicitly release buffer reference
  (req.file as unknown as { buffer: Buffer | null }).buffer = null;

  if (!parsed) {
    res.json({ ok: false, message: 'Could not read screenshot — fill details manually or set GROQ_VISION_MODEL.' });
    return;
  }

  let suggestedPartyId: string | null = null;
  if (parsed.senderName) {
    const supabase = getSupabaseAdmin()!;
    const { data: parties } = await supabase
      .from('parties')
      .select('id, name')
      .eq('client_id', req.staff!.clientId)
      .eq('is_active', true);
    const needle = parsed.senderName.toLowerCase();
    const hit = (parties || []).find((p) => {
      const first = p.name.toLowerCase().split(' ')[0];
      return first.length >= 3 && needle.includes(first);
    });
    if (hit) suggestedPartyId = hit.id;
  }

  res.json({ ok: true, ...parsed, suggestedPartyId });
});

// POST /ai/scan-card (RAM-only — image buffer discarded immediately)
aiRouter.post('/scan-card', requireStaffAuth, ramUpload.single('file'), async (req: AuthedRequest, res: Response) => {
  if (!req.file?.buffer) {
    res.status(400).json({ error: 'Upload or snap a visiting card image' });
    return;
  }
  const parsed = await parseVisitingCardBuffer(req.file.buffer, req.file.mimetype);
  (req.file as unknown as { buffer: Buffer | null }).buffer = null;

  if (!parsed) {
    res.json({ ok: false, message: 'Could not read visiting card — fill details manually or set GROQ_VISION_MODEL.' });
    return;
  }
  res.json({ ok: true, ...parsed });
});

// POST /ai/voice-memo (RAM-only — audio buffer discarded immediately)
aiRouter.post('/voice-memo', requireStaffAuth, ramUpload.single('audio'), async (req: AuthedRequest, res: Response) => {
  if (!req.file?.buffer) {
    res.status(400).json({ error: 'Upload a short audio voice memo' });
    return;
  }
  const out = await transcribeAudioBuffer(req.file.buffer, req.file.mimetype, req.file.originalname || 'memo.ogg');
  (req.file as unknown as { buffer: Buffer | null }).buffer = null;

  if (!out.transcript) {
    res.status(502).json({ ok: false, error: out.error || 'Could not transcribe audio' });
    return;
  }
  res.json({ ok: true, transcript: out.transcript, follow_up_date: out.follow_up_date });
});

// POST /ai/guardrails (deterministic companion chips + pre-approval risk flags)
aiRouter.post('/guardrails', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const categories = Array.isArray(req.body?.categories) ? req.body.categories.map(String) : [];
  const chips = getSmartCompanionChips(categories);
  const flags = computeOrderGuardrails({
    orderTotal: Number(req.body?.orderTotal || 0),
    partyOutstanding: Number(req.body?.partyOutstanding || 0),
    partyCreditLimit: Number(req.body?.partyCreditLimit || 0),
    lines: Array.isArray(req.body?.lines) ? req.body.lines : [],
  });
  res.json({ ok: true, chips, flags });
});

// GET /ai/crm-radar (Silent buyers & stalled quotations)
aiRouter.get('/crm-radar', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const nowMs = Date.now();

  const [partiesRes, docsRes, quotesRes] = await Promise.all([
    supabase.from('parties').select('id, name, phone, party_type').eq('client_id', clientId).eq('is_active', true),
    supabase
      .from('documents')
      .select('party_id, total_amount, created_at')
      .eq('client_id', clientId)
      .eq('status', 'approved')
      .in('doc_type', ['invoice', 'challan'])
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('quotations')
      .select('id, quote_number, party_id, total_amount, quote_date, status, parties(name)')
      .eq('client_id', clientId)
      .in('status', ['draft', 'sent'])
      .order('quote_date', { ascending: true })
      .limit(50),
  ]);

  const lastOrderByParty = new Map<string, string>();
  const countByParty = new Map<string, number>();
  for (const d of docsRes.data || []) {
    if (!lastOrderByParty.has(d.party_id)) lastOrderByParty.set(d.party_id, String(d.created_at));
    countByParty.set(d.party_id, (countByParty.get(d.party_id) || 0) + 1);
  }

  const silentBuyers = (partiesRes.data || [])
    .map((p) => {
      const last = lastOrderByParty.get(p.id);
      if (!last) return null;
      const daysSince = Math.floor((nowMs - new Date(last).getTime()) / 86400000);
      if (daysSince < 30) return null;
      return {
        party_id: p.id,
        party_name: p.name,
        phone: p.phone,
        party_type: p.party_type,
        days_since_order: daysSince,
        total_orders: countByParty.get(p.id) || 0,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.days_since_order - a.days_since_order)
    .slice(0, 15);

  const stalledQuotes = isMissingSchemaError(quotesRes.error)
    ? []
    : (quotesRes.data || [])
        .map((q) => {
          const daysOpen = Math.floor((nowMs - new Date(`${q.quote_date}T00:00:00Z`).getTime()) / 86400000);
          if (daysOpen < 3) return null;
          const pObj = Array.isArray(q.parties) ? q.parties[0] : q.parties;
          return {
            id: q.id,
            quote_number: q.quote_number,
            party_name: pObj?.name || 'Party',
            total_amount: Number(q.total_amount || 0),
            days_open: daysOpen,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

  res.json({ ok: true, silentBuyers, stalledQuotes });
});
