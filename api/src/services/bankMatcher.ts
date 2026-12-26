import ExcelJS from 'exceljs';

export interface ParsedStatementLine {
  txn_date: string;
  description: string;
  utr_ref: string | null;
  amount: number;
  direction: 'credit' | 'debit';
}

export interface PartyCandidate {
  id: string;
  name: string;
}

export interface OpenBillCandidate {
  party_id: string;
  balance_due: number;
  due_date?: string | null;
  created_at: string;
}

export interface MatchResult {
  suggested_party_id: string | null;
  suggested_party_name: string | null;
  match_score: number;
  confidence: 'high' | 'medium' | 'low';
}

function norm(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function fuzzyNameOverlap(desc: string, partyName: string): number {
  const d = norm(desc);
  const tokens = norm(partyName).split(' ').filter((t) => t.length >= 3);
  if (tokens.length === 0) return 0;
  const hits = tokens.filter((t) => d.includes(t)).length;
  return hits / tokens.length;
}

/**
 * Weighted deterministic AI Bank Statement Matcher:
 * Score = 0.45 * amountExact + 0.35 * partyFuzzyMatch + 0.20 * dateWithin14d
 */
export function scoreBankLineMatch(
  line: ParsedStatementLine,
  parties: PartyCandidate[],
  openBills: OpenBillCandidate[]
): MatchResult {
  const lineMs = new Date(`${line.txn_date}T00:00:00Z`).getTime();
  let best: MatchResult = {
    suggested_party_id: null,
    suggested_party_name: null,
    match_score: 0,
    confidence: 'low',
  };

  for (const party of parties) {
    const nameScore = fuzzyNameOverlap(line.description, party.name);
    const bills = openBills.filter((b) => b.party_id === party.id);

    const amountExact = bills.some((b) => Math.abs(b.balance_due - line.amount) <= 2) ? 1 : 0;
    const dateWithin14d = bills.some((b) => {
      const refStr = String(b.due_date || b.created_at).slice(0, 10);
      const bMs = new Date(`${refStr}T00:00:00Z`).getTime();
      return !Number.isNaN(bMs) && !Number.isNaN(lineMs) && Math.abs(lineMs - bMs) <= 14 * 86400000;
    })
      ? 1
      : 0;

    const score = Math.round((0.45 * amountExact + 0.35 * nameScore + 0.2 * dateWithin14d) * 100) / 100;
    if (score > best.match_score) {
      best = {
        suggested_party_id: party.id,
        suggested_party_name: party.name,
        match_score: score,
        confidence: score >= 0.8 ? 'high' : score >= 0.45 ? 'medium' : 'low',
      };
    }
  }

  if (best.match_score < 0.3) {
    return { suggested_party_id: null, suggested_party_name: null, match_score: 0, confidence: 'low' };
  }
  return best;
}

function extractUtr(desc: string): string | null {
  const m = desc.match(/(?:UTR|NEFT|RTGS|IMPS|UPI)[\/\-\s:]*([A-Z0-9]{8,22})/i);
  return m ? m[1].toUpperCase() : null;
}

function normalizeDateCell(raw: unknown): string | null {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yr}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return null;
}

function parseAmount(raw: unknown): number {
  const cleaned = String(raw ?? '').replace(/[^0-9.\-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/** Parses HDFC/ICICI/SBI/Axis CSV or XLSX bank statements strictly in RAM. */
export async function parseBankStatementBuffer(
  buffer: Buffer,
  filename: string
): Promise<ParsedStatementLine[]> {
  const lines: ParsedStatementLine[] = [];
  const lower = filename.toLowerCase();

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = buffer.toString('utf8');
    const rows = text.split(/\r?\n/).filter((r) => r.trim().length > 0);
    if (rows.length < 2) return [];
    const header = rows[0].toLowerCase().split(',').map((h) => h.replace(/"/g, '').trim());
    const dateIdx = header.findIndex((h) => h.includes('date'));
    const descIdx = header.findIndex((h) => h.includes('desc') || h.includes('narration') || h.includes('particular'));
    const crIdx = header.findIndex((h) => h.includes('credit') || h.includes('deposit') || h === 'cr');
    const drIdx = header.findIndex((h) => h.includes('debit') || h.includes('withdraw') || h === 'dr');
    const amtIdx = header.findIndex((h) => h.includes('amount'));

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      const dateStr = normalizeDateCell(cols[dateIdx >= 0 ? dateIdx : 0]);
      if (!dateStr) continue;
      const desc = cols[descIdx >= 0 ? descIdx : 1] || 'Bank Entry';
      const cr = crIdx >= 0 ? parseAmount(cols[crIdx]) : 0;
      const dr = drIdx >= 0 ? parseAmount(cols[drIdx]) : 0;
      const amt = amtIdx >= 0 ? parseAmount(cols[amtIdx]) : 0;
      if (cr > 0) {
        lines.push({ txn_date: dateStr, description: desc, utr_ref: extractUtr(desc), amount: cr, direction: 'credit' });
      } else if (dr > 0) {
        lines.push({ txn_date: dateStr, description: desc, utr_ref: extractUtr(desc), amount: dr, direction: 'debit' });
      } else if (amt > 0) {
        lines.push({ txn_date: dateStr, description: desc, utr_ref: extractUtr(desc), amount: amt, direction: 'credit' });
      }
    }
    return lines;
  }

  // XLSX via ExcelJS in RAM
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  let dateCol = 1;
  let descCol = 2;
  let crCol = 0;
  let drCol = 0;
  let amtCol = 0;
  let headerRow = 0;

  ws.eachRow((row, rowNumber) => {
    if (headerRow > 0 || rowNumber > 20) return;
    const vals = (row.values as unknown[]).map((v) => String(v ?? '').toLowerCase());
    if (vals.some((v) => v.includes('date')) && vals.some((v) => v.includes('narration') || v.includes('desc') || v.includes('particular'))) {
      headerRow = rowNumber;
      dateCol = vals.findIndex((v) => v.includes('date'));
      descCol = vals.findIndex((v) => v.includes('narration') || v.includes('desc') || v.includes('particular'));
      crCol = vals.findIndex((v) => v.includes('credit') || v.includes('deposit'));
      drCol = vals.findIndex((v) => v.includes('debit') || v.includes('withdraw'));
      amtCol = vals.findIndex((v) => v.includes('amount'));
    }
  });

  if (headerRow === 0) return [];

  ws.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRow) return;
    const dateStr = normalizeDateCell(row.getCell(dateCol).value);
    if (!dateStr) return;
    const desc = String(row.getCell(descCol).value || 'Bank Entry').trim();
    const cr = crCol > 0 ? parseAmount(row.getCell(crCol).value) : 0;
    const dr = drCol > 0 ? parseAmount(row.getCell(drCol).value) : 0;
    const amt = amtCol > 0 ? parseAmount(row.getCell(amtCol).value) : 0;
    if (cr > 0) {
      lines.push({ txn_date: dateStr, description: desc, utr_ref: extractUtr(desc), amount: cr, direction: 'credit' });
    } else if (dr > 0) {
      lines.push({ txn_date: dateStr, description: desc, utr_ref: extractUtr(desc), amount: dr, direction: 'debit' });
    } else if (amt > 0) {
      lines.push({ txn_date: dateStr, description: desc, utr_ref: extractUtr(desc), amount: amt, direction: 'credit' });
    }
  });

  return lines;
}
