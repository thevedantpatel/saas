import { Router, Response } from 'express';
import crypto from 'crypto';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { ramUpload } from '../middleware/upload';
import { getSupabaseAdmin } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/dbErrors';
import { parseBankStatementBuffer, scoreBankLineMatch } from '../services/bankMatcher';

export const reconcileRouter = Router();

// GET /reconcile/lines
reconcileRouter.get('/lines', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const { data, error } = await supabase
    .from('bank_reconciliation_lines')
    .select('*, parties(name), bank_accounts(account_name)')
    .eq('client_id', clientId)
    .order('txn_date', { ascending: false })
    .limit(100);

  if (isMissingSchemaError(error)) {
    res.json({ ok: true, migrationPending: true, lines: [] });
    return;
  }
  res.json({ ok: true, lines: data || [] });
});

// POST /reconcile/upload (RAM-only CSV/XLSX statement parser + weighted AI matcher)
reconcileRouter.post('/upload', requireStaffAuth, ramUpload.single('file'), async (req: AuthedRequest, res: Response) => {
  if (!req.file?.buffer) {
    res.status(400).json({ error: 'Upload a CSV or XLSX bank statement' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const bankAccountId = String(req.body?.bank_account_id || '') || null;

  const parsedLines = await parseBankStatementBuffer(req.file.buffer, req.file.originalname || 'statement.csv');
  (req.file as unknown as { buffer: Buffer | null }).buffer = null;

  if (parsedLines.length === 0) {
    res.status(400).json({ error: 'No transactions found in uploaded statement' });
    return;
  }

  const [partiesRes, docsRes] = await Promise.all([
    supabase.from('parties').select('id, name').eq('client_id', clientId).eq('is_active', true),
    supabase
      .from('documents')
      .select('party_id, total_amount, paid_amount, due_date, created_at')
      .eq('client_id', clientId)
      .eq('status', 'approved')
      .in('doc_type', ['invoice', 'challan']),
  ]);

  const parties = partiesRes.data || [];
  const openBills = (docsRes.data || [])
    .map((d) => ({
      party_id: d.party_id,
      balance_due: Math.max(0, Number(d.total_amount || 0) - Number(d.paid_amount || 0)),
      due_date: d.due_date,
      created_at: String(d.created_at),
    }))
    .filter((b) => b.balance_due > 0.01);

  const insertRows = parsedLines.slice(0, 100).map((l) => {
    const match = scoreBankLineMatch(l, parties, openBills);
    return {
      client_id: clientId,
      bank_account_id: bankAccountId,
      txn_date: l.txn_date,
      description: l.description.slice(0, 240),
      utr_ref: l.utr_ref,
      amount: l.amount,
      direction: l.direction,
      suggested_party_id: match.suggested_party_id,
      match_score: match.match_score,
      status: 'pending',
    };
  });

  const { data, error } = await supabase.from('bank_reconciliation_lines').insert(insertRows).select('*');
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.status(201).json({ ok: true, count: (data || []).length, lines: data || [] });
});

// POST /reconcile/confirm — 1-tap confirm creates a receipt/payment voucher & marks line matched
reconcileRouter.post('/confirm', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const lineId = String(req.body?.line_id || '');
  const partyId = String(req.body?.party_id || '') || null;
  const bookType = req.body?.book_type === 'memo' ? 'memo' : 'gst';

  const { data: line } = await supabase
    .from('bank_reconciliation_lines')
    .select('*')
    .eq('id', lineId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (!line || line.status === 'matched') {
    res.status(404).json({ error: 'Reconciliation line not found or already matched' });
    return;
  }

  let bankAccId = line.bank_account_id || req.body?.bank_account_id;
  if (!bankAccId) {
    const { data: firstBank } = await supabase
      .from('bank_accounts')
      .select('id')
      .eq('client_id', clientId)
      .in('account_type', ['bank', 'upi', 'cash'])
      .limit(1)
      .maybeSingle();
    bankAccId = firstBank?.id;
  }

  const { data: vchRes, error: vchErr } = await supabase.rpc('record_voucher_atomic', {
    p_client_id: clientId,
    p_voucher_type: line.direction === 'debit' ? 'payment' : 'receipt',
    p_book_type: bookType,
    p_voucher_date: line.txn_date,
    p_party_id: partyId || line.suggested_party_id || null,
    p_bank_account_id: bankAccId,
    p_contra_to_account_id: null,
    p_payment_mode: 'neft_rtgs',
    p_reference_no: line.utr_ref || null,
    p_expense_category: null,
    p_amount: Number(line.amount),
    p_narration: `Bank Match: ${line.description}`,
    p_idempotency_key: crypto.randomUUID(),
    p_created_by: staffUserId,
    p_pending_handover: false,
    p_allocations: [],
  });

  if (vchErr) {
    res.status(409).json({ error: vchErr.message });
    return;
  }

  const vchId = (vchRes as { voucher_id?: string } | null)?.voucher_id || null;
  await supabase
    .from('bank_reconciliation_lines')
    .update({ status: 'matched', matched_voucher_id: vchId, suggested_party_id: partyId || line.suggested_party_id })
    .eq('id', lineId);

  res.json({ ok: true, voucher: vchRes });
});

// POST /reconcile/ignore
reconcileRouter.post('/ignore', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  await supabase
    .from('bank_reconciliation_lines')
    .update({ status: 'ignored' })
    .eq('id', String(req.body?.line_id || ''))
    .eq('client_id', req.staff!.clientId);
  res.json({ ok: true });
});
