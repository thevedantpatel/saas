export type AskIntent =
  | 'overdue_parties'
  | 'item_stock'
  | 'party_due'
  | 'commission_pending'
  | 'today_pulse'
  | 'low_stock'
  | 'dead_stock'
  | 'brand_sales_month'
  | 'unknown';

/**
 * Safe deterministic intent classifier for "Ask Your Business".
 * STRICTLY allowlisted 8 intents — NEVER executes raw LLM-generated SQL.
 */
export function classifyAskIntent(rawQuery: string): { intent: AskIntent; keyword: string } {
  const q = String(rawQuery || '').toLowerCase().trim();
  if (!q) return { intent: 'today_pulse', keyword: '' };

  if (/(overdue|late|pending payment|who owes|receivable|baki|due list)/.test(q)) {
    return { intent: 'overdue_parties', keyword: '' };
  }
  if (/(dead stock|slow moving|not sold|unsold|90 days)/.test(q)) {
    return { intent: 'dead_stock', keyword: '' };
  }
  if (/(low stock|reorder|out of stock|shortage|khatam)/.test(q)) {
    return { intent: 'low_stock', keyword: '' };
  }
  if (/(commission|brokerage|architect|carpenter)/.test(q)) {
    return { intent: 'commission_pending', keyword: '' };
  }
  if (/(today|aaj|pulse|summary|sales today|money in)/.test(q)) {
    return { intent: 'today_pulse', keyword: '' };
  }
  if (/(brand|month sales|top brand|monthly)/.test(q)) {
    return { intent: 'brand_sales_month', keyword: '' };
  }
  if (/(stock|qty|how many|available|kitna)/.test(q)) {
    const kw = q.replace(/\b(stock|qty|how many|available|kitna|of|for|in|hai|is)\b/g, '').trim();
    return { intent: 'item_stock', keyword: kw };
  }
  if (/(due|balance|khata|owe)/.test(q)) {
    const kw = q.replace(/\b(due|balance|khata|owe|of|for|ka|ki|is|how much)\b/g, '').trim();
    return { intent: 'party_due', keyword: kw };
  }

  return { intent: 'unknown', keyword: q };
}
