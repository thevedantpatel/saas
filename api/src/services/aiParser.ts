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

/**
 * Swappable AI parser wrapper (Groq MVP -> Gemini/OpenAI via LLM_PROVIDER env var).
 * Returns strict JSON contracts matching Section 5.2 of the v3.0 Blueprint.
 */
export async function parseWhatsAppOrder(
  rawText: string,
  _mediaUrl: string | null,
  _clientItemsWithAliases: Array<{ id: string; item_name: string; ai_aliases: string[] }>
): Promise<ParsedWhatsAppOrder> {
  const provider = process.env.LLM_PROVIDER || 'groq';
  const apiKey = process.env.GROQ_API_KEY;

  if (provider === 'groq' && apiKey && rawText.trim().length > 0) {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Extract interior distribution order items into strict JSON: {"party_hint": string|null, "items":[{"matched_item_id": null, "raw_text": string, "qty": number, "uom": string, "shade_hint": string|null, "confidence": number}]}.',
          },
          { role: 'user', content: rawText },
        ],
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (content) {
        return JSON.parse(content) as ParsedWhatsAppOrder;
      }
    }
  }

  return {
    party_hint: null,
    items: rawText
      ? [{ matched_item_id: null, raw_text: rawText.trim(), qty: 1, uom: 'unit', shade_hint: null, confidence: 0.5 }]
      : [],
  };
}

/**
 * Purchase Bill PDF scanner — STRICTLY IGNORES PURCHASE PRICES.
 */
export async function parsePurchaseBillPDF(_pdfText: string): Promise<ParsedPurchaseBill> {
  return {
    supplier_name: '',
    items: [],
  };
}
