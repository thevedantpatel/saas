import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getSupabaseAdmin } from '../lib/supabase';
import { parseWhatsAppOrder } from '../services/aiParser';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';

export const whatsappRouter = Router();

/**
 * Replies ONLY to the forwarding staff member inside the 24-hour Meta session window.
 * Never auto-messages end-customers (Section 3.2).
 */
export async function sendStaffWhatsAppLink(toPhone: string, messageText: string): Promise<void> {
  const token = process.env.META_WA_ACCESS_TOKEN;
  const phoneId = process.env.META_WA_PHONE_NUMBER_ID;
  if (!token || !phoneId || !toPhone) return;

  await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'text',
      text: { body: messageText },
    }),
  }).catch((err) => console.error('Meta reply failed:', err));
}

// Meta Cloud API webhook verification handshake
whatsappRouter.get('/', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_WA_VERIFY_TOKEN) {
    res.status(200).send(String(challenge ?? ''));
    return;
  }
  res.sendStatus(403);
});

// One-click WABA -> App webhook subscription helper (protected by META_WA_VERIFY_TOKEN)
whatsappRouter.get('/subscribe-waba', async (req: Request, res: Response) => {
  const verifyToken = String(req.query['token'] || '');
  const wabaId = String(req.query['waba_id'] || '').replace(/\D/g, '');
  const accessToken = process.env.META_WA_ACCESS_TOKEN;

  if (!verifyToken || verifyToken !== process.env.META_WA_VERIFY_TOKEN) {
    res.status(403).json({ ok: false, error: 'Invalid verify token' });
    return;
  }
  if (!wabaId) {
    res.status(400).json({ ok: false, error: 'Missing waba_id query parameter' });
    return;
  }
  if (!accessToken) {
    res.status(503).json({ ok: false, error: 'META_WA_ACCESS_TOKEN is not set in Railway' });
    return;
  }

  try {
    const subRes = await fetch(`https://graph.facebook.com/v21.0/${wabaId}/subscribed_apps`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const subJson = await subRes.json().catch(() => ({}));

    const checkRes = await fetch(`https://graph.facebook.com/v21.0/${wabaId}/subscribed_apps`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const checkJson = await checkRes.json().catch(() => ({}));

    console.log(`[WA Subscribe] WABA ${wabaId} subscribe=${subRes.status}`, subJson);
    res.status(subRes.ok ? 200 : 502).json({
      ok: subRes.ok,
      waba_id: wabaId,
      subscribe_response: subJson,
      subscribed_apps: checkJson,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Subscription request failed',
    });
  }
});

function normalizeDigits(phone: string): string {
  return String(phone || '').replace(/\D/g, '');
}

function phonesMatch(a: string, b: string): boolean {
  const da = normalizeDigits(a);
  const db = normalizeDigits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  if (da.length >= 10 && db.length >= 10) {
    return da.slice(-10) === db.slice(-10);
  }
  return false;
}

// Meta Cloud API incoming message webhook
whatsappRouter.post('/', async (req: Request, res: Response) => {
  const appSecret = process.env.META_APP_SECRET;
  const sigHeader = req.headers['x-hub-signature-256'];
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

  if (appSecret && typeof sigHeader === 'string' && rawBody) {
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
    if (sigHeader !== expected) {
      console.warn('[WA Webhook] Invalid X-Hub-Signature-256 — check META_APP_SECRET in Railway');
      res.sendStatus(401);
      return;
    }
  }

  // Acknowledge immediately so Meta never times out or retries
  res.sendStatus(200);

  try {
    const entry = req.body?.entry?.[0];
    const changeObj = entry?.changes?.[0];
    const change = changeObj?.value;
    const message = change?.messages?.[0];
    if (!message) {
      console.log(
        `[WA Webhook] Non-message event (field=${changeObj?.field || 'unknown'}, statuses=${change?.statuses?.length || 0})`
      );
      return;
    }

    const senderPhone = String(message.from || '');
    const waMessageId = String(message.id || '');
    let rawText = String(message.text?.body || message.image?.caption || '').trim();

    if (message.type === 'audio' && message.audio?.id && process.env.META_WA_ACCESS_TOKEN) {
      try {
        const metaRes = await fetch(`https://graph.facebook.com/v21.0/${message.audio.id}`, {
          headers: { Authorization: `Bearer ${process.env.META_WA_ACCESS_TOKEN}` },
        });
        if (metaRes.ok) {
          const metaJson = (await metaRes.json()) as { url?: string; mime_type?: string };
          if (metaJson.url) {
            const mediaRes = await fetch(metaJson.url, {
              headers: { Authorization: `Bearer ${process.env.META_WA_ACCESS_TOKEN}` },
            });
            if (mediaRes.ok) {
              const audioBuf = Buffer.from(await mediaRes.arrayBuffer());
              const { transcribeAudioBuffer } = await import('../services/aiTools');
              const tr = await transcribeAudioBuffer(audioBuf, metaJson.mime_type || 'audio/ogg', 'wa-voice.ogg');
              if (tr.transcript) {
                rawText = tr.transcript;
                console.log(`[WA Webhook] Whisper transcribed audio: "${rawText.slice(0, 80)}"`);
              }
            }
          }
        }
      } catch (err) {
        console.warn('[WA Webhook] Voice transcription skipped:', err instanceof Error ? err.message : err);
      }
      if (!rawText) return;
    }

    console.log(`[WA Webhook] Incoming ${message.type} from ${senderPhone}: "${rawText.slice(0, 80)}"`);

    const supabase = getSupabaseAdmin();
    if (!supabase || !senderPhone || !waMessageId) return;

    // Flexible phone lookup (matches 91XXXXXXXXXX, +91XXXXXXXXXX, 10-digit, or spaced formats)
    let staff: { id: string; client_id: string; phone_number?: string } | null = null;
    const { data: exactStaff } = await supabase
      .from('staff_users')
      .select('id, client_id, phone_number')
      .eq('phone_number', senderPhone)
      .eq('is_active', true)
      .maybeSingle();

    if (exactStaff) {
      staff = exactStaff;
    } else {
      const { data: activeStaff } = await supabase
        .from('staff_users')
        .select('id, client_id, phone_number')
        .eq('is_active', true);
      staff = (activeStaff || []).find((s) => phonesMatch(s.phone_number, senderPhone)) || null;
    }

    if (!staff) {
      console.warn(`[WA Webhook] No active staff_users match for sender ${senderPhone}`);
      await sendStaffWhatsAppLink(
        senderPhone,
        `Your number (${senderPhone}) is not linked to a CounterSlate staff account yet. Please update your phone number in CounterSlate and try again.`
      );
      return;
    }

    const { data: catalog } = await supabase
      .from('client_items')
      .select('id, item_name, base_uom, ai_aliases')
      .eq('client_id', staff.client_id)
      .eq('is_active', true);

    const parsed = await parseWhatsAppOrder(
      rawText,
      null,
      (catalog || []).map((c) => ({
        id: c.id,
        item_name: c.item_name,
        base_uom: c.base_uom,
        ai_aliases: c.ai_aliases || [],
      }))
    );

    const { error: upsertErr } = await supabase.from('whatsapp_drafts').upsert(
      {
        client_id: staff.client_id,
        staff_user_id: staff.id,
        wa_message_id: waMessageId,
        sender_phone: senderPhone,
        raw_text: rawText,
        party_id: null,
        parsed_json: parsed,
        status: 'needs_review',
      },
      { onConflict: 'client_id,wa_message_id', ignoreDuplicates: true }
    );

    if (upsertErr) {
      console.error('[WA Webhook] Failed to save draft:', upsertErr.message);
      return;
    }

    const itemCount = Array.isArray(parsed.items) ? parsed.items.length : 0;
    console.log(`[WA Webhook] Saved draft for client ${staff.client_id} (${itemCount} items)`);
    await sendStaffWhatsAppLink(
      senderPhone,
      `Order draft received (${itemCount} ${itemCount === 1 ? 'item' : 'items'}) — open your CounterSlate WhatsApp AI Inbox to review and approve.`
    );
  } catch (err) {
    console.error('WhatsApp webhook processing error:', err);
  }
});

// ============================================================================
// POST /whatsapp/ingest — Staff pastes/forwards order text right inside the PWA
// Runs the live AI Parser against tenant catalog + ai_aliases & creates a draft
// ============================================================================
const ingestSchema = z.object({
  raw_text: z.string().min(2),
  sender_phone: z.string().optional(),
});

whatsappRouter.post('/ingest', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsedBody = ingestSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({ error: 'Please paste an order message (min 2 chars)' });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;

  const [{ data: catalog }, { data: staffRow }] = await Promise.all([
    supabase
      .from('client_items')
      .select('id, item_name, base_uom, ai_aliases')
      .eq('client_id', clientId)
      .eq('is_active', true),
    supabase.from('staff_users').select('phone_number').eq('id', staffUserId).single(),
  ]);

  const parsed = await parseWhatsAppOrder(
    parsedBody.data.raw_text,
    null,
    (catalog || []).map((c) => ({
      id: c.id,
      item_name: c.item_name,
      base_uom: c.base_uom,
      ai_aliases: c.ai_aliases || [],
    }))
  );

  const { data: draft, error } = await supabase
    .from('whatsapp_drafts')
    .insert({
      client_id: clientId,
      staff_user_id: staffUserId,
      wa_message_id: `manual-${crypto.randomUUID()}`,
      sender_phone: parsedBody.data.sender_phone || staffRow?.phone_number || '910000000000',
      raw_text: parsedBody.data.raw_text.trim(),
      party_id: null,
      parsed_json: parsed,
      status: 'needs_review',
    })
    .select('*')
    .single();

  if (error || !draft) {
    res.status(500).json({ error: error?.message || 'Could not create AI draft' });
    return;
  }

  res.status(201).json({ ok: true, draft });
});

// ============================================================================
// POST /whatsapp/learn — WhatsApp Slang Learner
// Appends clerk-corrected Nagpur slang phrases into client_items.ai_aliases
// ============================================================================
const learnSchema = z.object({
  mappings: z
    .array(
      z.object({
        item_id: z.string().uuid(),
        phrase: z.string().min(2).max(80),
      })
    )
    .min(1),
});

function cleanSlangPhrase(raw: string): string {
  // Strip leading quantities/units like "20 sh " or "5 box " so the learned alias is reusable
  return raw
    .replace(/^\s*\d+(?:\.\d+)?\s*(?:sh|sheets?|box(?:es)?|pcs?|pieces?|nos?|balti|drum|bucket|roll|rolls|kg)?\s+/i, '')
    .trim()
    .slice(0, 60);
}

whatsappRouter.post('/learn', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = learnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid slang learning payload' });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const learned: Array<{ item_id: string; alias: string }> = [];

  for (const m of parsed.data.mappings) {
    const cleaned = cleanSlangPhrase(m.phrase);
    if (cleaned.length < 2) continue;

    const { data: item } = await supabase
      .from('client_items')
      .select('id, ai_aliases')
      .eq('id', m.item_id)
      .eq('client_id', clientId)
      .maybeSingle();

    if (!item) continue;

    const existing: string[] = Array.isArray(item.ai_aliases) ? item.ai_aliases : [];
    const alreadyExists = existing.some((a) => a.toLowerCase() === cleaned.toLowerCase());
    if (!alreadyExists) {
      const nextAliases = [...existing, cleaned];
      const { error } = await supabase
        .from('client_items')
        .update({ ai_aliases: nextAliases })
        .eq('id', item.id);
      if (!error) {
        learned.push({ item_id: item.id, alias: cleaned });
      }
    }
  }

  res.json({ ok: true, learned });
});
