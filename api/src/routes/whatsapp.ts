import { Router, Request, Response } from 'express';
import { getSupabaseAdmin } from '../lib/supabase';
import { parseWhatsAppOrder } from '../services/aiParser';

export const whatsappRouter = Router();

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
  // Acknowledge quickly so Meta never retries unnecessarily
  res.sendStatus(200);

  try {
    const entry = req.body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];
    if (!message) return;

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

    const parsed = await parseWhatsAppOrder(rawText, null, []);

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
