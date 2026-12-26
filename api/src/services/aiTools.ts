/**
 * CounterSlate Phase 3 AI Tools (RAM-only — NEVER stores images or audio!)
 */

export interface CompanionChip {
  label: string;
  searchHint: string;
  reason: string;
}

export interface GuardrailFlag {
  code: 'BELOW_COST' | 'THIN_MARGIN' | 'CREDIT_LIMIT' | 'QTY_ANOMALY' | 'SHADE_SPLIT';
  severity: 'danger' | 'warning';
  message: string;
}

/** Max 2 quiet 1-tap Smart Companion Chips based on building-material trade rules. */
export function getSmartCompanionChips(categoriesInCart: string[]): CompanionChip[] {
  const cats = categoriesInCart.map((c) => c.toLowerCase());
  const chips: CompanionChip[] = [];

  if (cats.some((c) => c.includes('ply') || c.includes('board') || c.includes('laminate'))) {
    if (!cats.some((c) => c.includes('glue') || c.includes('adhesive'))) {
      chips.push({ label: 'Fevicol / Adhesive', searchHint: 'fevicol', reason: 'Paired with Plywood' });
    }
    if (!cats.some((c) => c.includes('tape') || c.includes('edge'))) {
      chips.push({ label: 'Edge-Band Tape', searchHint: 'tape', reason: 'Paired with Laminates' });
    }
  }
  if (cats.some((c) => c.includes('tile'))) {
    chips.push({ label: 'Tile Adhesive', searchHint: 'adhesive', reason: 'Paired with Tiles' });
    chips.push({ label: 'Tile Spacers', searchHint: 'spacer', reason: 'Paired with Tiles' });
  }
  if (cats.some((c) => c.includes('pipe') || c.includes('pvc') || c.includes('cpvc'))) {
    chips.push({ label: 'Solvent Cement', searchHint: 'solvent', reason: 'Paired with Pipes' });
    chips.push({ label: 'Elbows / Couplers', searchHint: 'elbow', reason: 'Paired with Pipes' });
  }

  // Dedupe & cap strictly at 2 quiet chips
  const seen = new Set<string>();
  return chips.filter((c) => {
    if (seen.has(c.label)) return false;
    seen.add(c.label);
    return true;
  }).slice(0, 2);
}

/** Pure deterministic Pre-Approval Guardrails. */
export function computeOrderGuardrails(input: {
  orderTotal: number;
  partyOutstanding: number;
  partyCreditLimit: number;
  lines: Array<{
    itemName: string;
    qty: number;
    unitRate: number;
    minSellingPrice: number | null;
    shadeCodesUsed?: string[];
  }>;
}): GuardrailFlag[] {
  const flags: GuardrailFlag[] = [];

  if (input.partyCreditLimit > 0 && input.partyOutstanding + input.orderTotal > input.partyCreditLimit) {
    flags.push({
      code: 'CREDIT_LIMIT',
      severity: 'warning',
      message: `Exceeds credit limit (Due ₹${Math.round(input.partyOutstanding)} + Order ₹${Math.round(input.orderTotal)} > Limit ₹${Math.round(input.partyCreditLimit)})`,
    });
  }

  for (const l of input.lines) {
    if (l.minSellingPrice && l.minSellingPrice > 0 && l.unitRate > 0) {
      if (l.unitRate < l.minSellingPrice) {
        flags.push({
          code: 'BELOW_COST',
          severity: 'danger',
          message: `${l.itemName}: Rate ₹${l.unitRate} is below floor ₹${l.minSellingPrice}`,
        });
      } else if (l.unitRate < l.minSellingPrice * 1.05) {
        flags.push({
          code: 'THIN_MARGIN',
          severity: 'warning',
          message: `${l.itemName}: Thin margin (<5% above floor ₹${l.minSellingPrice})`,
        });
      }
    }
    if (l.qty >= 500) {
      flags.push({
        code: 'QTY_ANOMALY',
        severity: 'warning',
        message: `${l.itemName}: High quantity (${l.qty}) — double check unit (Boxes vs Sq.Ft)`,
      });
    }
    if (l.shadeCodesUsed && new Set(l.shadeCodesUsed).size > 1) {
      flags.push({
        code: 'SHADE_SPLIT',
        severity: 'warning',
        message: `${l.itemName}: Order spans multiple shade/batch lots`,
      });
    }
  }

  return flags;
}

/** Transcribe Hindi/Hinglish/Marathi/Gujarati/English voice note strictly in RAM via Groq Whisper. */
export async function transcribeAudioBuffer(
  buffer: Buffer,
  mimeType: string,
  filename = 'voice.ogg'
): Promise<{ transcript: string | null; follow_up_date: string | null; error?: string }> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { transcript: null, follow_up_date: null, error: 'GROQ_API_KEY not configured' };

  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType || 'audio/ogg' });
    form.append('file', blob, filename);
    form.append('model', 'whisper-large-v3-turbo');

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!res.ok) {
      return { transcript: null, follow_up_date: null, error: `Whisper HTTP ${res.status}` };
    }
    const json = (await res.json()) as { text?: string };
    const transcript = (json.text || '').trim();
    // Simple deterministic follow-up date hint ("tomorrow" / "kal")
    let followUp: string | null = null;
    if (/\b(tomorrow|kal)\b/i.test(transcript)) {
      followUp = new Date(Date.now() + 24 * 3600 * 1000 + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    }
    return { transcript, follow_up_date: followUp };
  } catch (err) {
    return {
      transcript: null,
      follow_up_date: null,
      error: err instanceof Error ? err.message : 'Transcription failed',
    };
  }
}

async function callGroqVisionJson<T>(buffer: Buffer, mimeType: string, prompt: string): Promise<T | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const model = process.env.GROQ_VISION_MODEL || 'llama-3.2-11b-vision-preview';
  const dataUrl = `data:${mimeType || 'image/jpeg'};base64,${buffer.toString('base64')}`;

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function parseUpiScreenshotBuffer(buffer: Buffer, mimeType: string) {
  return callGroqVisionJson<{
    amount?: number;
    utr?: string;
    date?: string;
    senderName?: string;
    upiApp?: string;
  }>(
    buffer,
    mimeType,
    'Extract Indian UPI/NEFT payment screenshot details as JSON with keys: amount (number), utr (string), date (YYYY-MM-DD), senderName (string), upiApp (string). Return null for unknown keys.'
  );
}

export async function parseVisitingCardBuffer(buffer: Buffer, mimeType: string) {
  return callGroqVisionJson<{
    contactPerson?: string;
    businessName?: string;
    phone?: string;
    email?: string;
    city?: string;
    gstin?: string;
    suggestedRole?: 'dealer' | 'contractor' | 'architect' | 'carpenter' | 'walk_in';
  }>(
    buffer,
    mimeType,
    'Extract Indian business visiting card details as JSON with keys: contactPerson, businessName, phone, email, city, gstin, suggestedRole (dealer|contractor|architect|carpenter|walk_in). Return null for unknown keys.'
  );
}
