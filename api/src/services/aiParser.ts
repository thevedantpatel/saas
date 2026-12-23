export interface ParsedWhatsAppOrderItem {
  matched_item_id: string | null;
  raw_text: string;
  qty: number;
  uom: string;
  shade_hint: string | null;
  confidence: number;
}

export interface ParsedWhatsAppOrder {
  party_hint: string | null;
  items: ParsedWhatsAppOrderItem[];
}

export interface ParsedPurchaseBillItem {
  brand: string;
  item_name: string;
  category: string;
  hsn_code: string;
  gst_rate: number;
  qty: number;
  base_uom: string;
}

export interface ParsedPurchaseBill {
  supplier_name: string;
  items: ParsedPurchaseBillItem[];
}

async function callJsonLLM(systemPrompt: string, userPrompt: string): Promise<string | null> {
  const provider = (process.env.LLM_PROVIDER || 'groq').toLowerCase();

  if (provider === 'groq' && process.env.GROQ_API_KEY) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? null;
    }
  }

  if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        }),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
    }
  }

  return null;
}

/**
 * 1. parseWhatsAppOrder(rawText, mediaUrl, clientItemsWithAliases)
 * Matches raw WhatsApp forwarded messages against the tenant's SKU catalog + ai_aliases.
 */
export async function parseWhatsAppOrder(
  rawText: string,
  _mediaUrl: string | null,
  clientItemsWithAliases: Array<{ id: string; item_name: string; base_uom: string; ai_aliases: string[] }>
): Promise<ParsedWhatsAppOrder> {
  const catalogContext = clientItemsWithAliases
    .slice(0, 150)
    .map((i) => `${i.id} | ${i.item_name} (${i.base_uom}) | aliases: ${(i.ai_aliases || []).join(', ')}`)
    .join('\n');

  const systemPrompt = [
    'You extract B2B interior building-material orders (tiles, plywood, doors, laminates, glue, tapes) into strict JSON.',
    'Return ONLY JSON matching:',
    '{"party_hint": string|null, "items": [{"matched_item_id": "uuid"|null, "raw_text": string, "qty": number, "uom": string, "shade_hint": string|null, "confidence": number}]}',
    'Match matched_item_id from the provided catalog list using item_name or aliases when confident; otherwise null.',
  ].join('\n');

  const userPrompt = `CATALOG:\n${catalogContext || '(empty)'}\n\nMESSAGE:\n${rawText}`;
  const rawJson = rawText.trim() ? await callJsonLLM(systemPrompt, userPrompt) : null;

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as ParsedWhatsAppOrder;
      if (Array.isArray(parsed.items)) {
        return {
          party_hint: parsed.party_hint ?? null,
          items: parsed.items.map((it) => ({
            matched_item_id: it.matched_item_id || null,
            raw_text: String(it.raw_text || rawText),
            qty: Number(it.qty) > 0 ? Number(it.qty) : 1,
            uom: String(it.uom || 'unit'),
            shade_hint: it.shade_hint ?? null,
            confidence: typeof it.confidence === 'number' ? it.confidence : 0.7,
          })),
        };
      }
    } catch {
      // Fallback below
    }
  }

  // Deterministic regex fallback when no LLM key is configured
  const lines = rawText
    .split(/\r?\n|,/)
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    party_hint: null,
    items: lines.map((line) => {
      const qtyMatch = line.match(/(\d+(?:\.\d+)?)/);
      const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
      const lower = line.toLowerCase();
      const matched = clientItemsWithAliases.find(
        (c) =>
          lower.includes(c.item_name.toLowerCase()) ||
          (c.ai_aliases || []).some((a) => a && lower.includes(a.toLowerCase()))
      );
      return {
        matched_item_id: matched?.id ?? null,
        raw_text: line,
        qty,
        uom: matched?.base_uom || 'unit',
        shade_hint: null,
        confidence: matched ? 0.85 : 0.45,
      };
    }),
  };
}

/**
 * 2. parsePurchaseBillPDF(pdfText) -- STRICTLY IGNORES PURCHASE PRICES.
 */
export async function parsePurchaseBillPDF(pdfText: string): Promise<ParsedPurchaseBill> {
  const systemPrompt = [
    'You extract supplier purchase bill line items for an interior distributor.',
    'STRICT RULE: Completely IGNORE all purchase prices, rates, discounts, and totals. Never return any price fields.',
    'Return ONLY JSON matching:',
    '{"supplier_name": string, "items": [{"brand": string, "item_name": string, "category": "tiles"|"plywood"|"doors"|"laminates"|"glue"|"tapes", "hsn_code": string, "gst_rate": number, "qty": number, "base_uom": string}]}',
  ].join('\n');

  const rawJson = pdfText.trim() ? await callJsonLLM(systemPrompt, pdfText.slice(0, 12000)) : null;

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as ParsedPurchaseBill;
      if (Array.isArray(parsed.items)) {
        return {
          supplier_name: String(parsed.supplier_name || ''),
          items: parsed.items.map((it) => ({
            brand: String(it.brand || ''),
            item_name: String(it.item_name || ''),
            category: String(it.category || 'plywood'),
            hsn_code: String(it.hsn_code || ''),
            gst_rate: Number(it.gst_rate) || 18,
            qty: Number(it.qty) > 0 ? Number(it.qty) : 1,
            base_uom: String(it.base_uom || 'unit'),
          })),
        };
      }
    } catch {
      // Fallback below
    }
  }

  return { supplier_name: '', items: [] };
}
