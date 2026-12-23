import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { getSupabaseAdmin } from '../lib/supabase';
import { parseWhatsAppOrder } from '../services/aiParser';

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

// Meta Cloud API incoming message webhook
whatsappRouter.post('/', async (req: Request, res: Response) => {
  // Optional HMAC-SHA256 verification when META_APP_SECRET is configured
  const appSecret = process.env.META_APP_SECRET;
  const sigHeader = req.headers['x-hub-signature-256'];
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

  if (appSecret && typeof sigHeader === 'string' && rawBody) {
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
    if (sigHeader !== expected) {
      res.sendStatus(401);
      return;
    }
  }

  // Acknowledge immediately so Meta never times out or retries
  res.sendStatus(200);

  try {
    const entry = req.body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];
    if (!message) return;

    // MVP strictly supports text + photo captions only (no voice notes)
    if (message.type === 'audio') return;

    const senderPhone = String(message.from || '');
    const waMessageId = String(message.id || '');
    const rawText = String(message.text?.body || message.image?.caption || '');

    const supabase = getSupabaseAdmin();
    if (!supabase || !senderPhone || !waMessageId) return;

    const { data: staff } = await supabase
      .from('staff_users')
      .select('id, client_id')
      .eq('phone_number', senderPhone)
      .eq('is_active', true)
      .maybeSingle();

    if (!staff) return;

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

    await supabase.from('whatsapp_drafts').upsert(
      {
        client_id: staff.client_id,
        staff_user_id: staff.id,
        wa_message_id: waMessageId,
        sender_phone: senderPhone,
        raw_text: rawText,
        party_id: null, // Mandatory party selection in Draft Review UI
        parsed_json: parsed,
        status: 'needs_review',
      },
      { onConflict: 'client_id,wa_message_id', ignoreDuplicates: true }
    );
  } catch (err) {
    console.error('WhatsApp webhook processing error:', err);
  }
});
