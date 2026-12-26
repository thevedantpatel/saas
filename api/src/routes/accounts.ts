import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { checkGstPeriodLock } from '../lib/gstLock';

export const accountsRouter = Router();

function getIstDateString(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message && /bank_accounts|vouchers|galla_closings/i.test(err.message) && /does not exist|schema cache/i.test(err.message))
  );
}

const createAccountSchema = z.object({
  account_name: z.string().min(2).max(80),
  account_type: z.enum(['cash', 'bank', 'upi']),
  bank_name: z.string().max(80).optional().nullable(),
  account_number: z.string().max(40).optional().nullable(),
  ifsc_code: z.string().max(20).optional().nullable(),
  upi_id: z.string().max(80).optional().nullable(),
  opening_balance: z.number().finite().default(0),
  is_default_print: z.boolean().optional(),
});

const updateAccountSchema = createAccountSchema.partial().extend({
  is_active: z.boolean().optional(),
});

const createVoucherSchema = z.object({
  voucher_type: z.enum(['receipt', 'payment', 'expense', 'contra']),
  book_type: z.enum(['gst', 'memo']).default('gst'),
  voucher_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  party_id: z.string().uuid().optional().nullable(),
  bank_account_id: z.string().uuid(),
  contra_to_account_id: z.string().uuid().optional().nullable(),
  payment_mode: z.enum(['cash', 'upi', 'neft_rtgs', 'cheque', 'card']),
  reference_no: z.string().max(80).optional().nullable(),
  expense_category: z.string().max(40).optional().nullable(),
  amount: z.number().finite().positive(),
  narration: z.string().max(300).optional().nullable(),
  pending_handover: z.boolean().optional(),
  auto_fifo: z.boolean().optional(),
  idempotency_key: z.string().uuid().optional(),
  allocations: z
    .array(
      z.object({
        document_id: z.string().uuid(),
        amount: z.number().finite().positive(),
      })
    )
    .optional(),
});

const closeGallaSchema = z.object({
  closing_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  cash_account_id: z.string().uuid().optional(),
  counted_closing: z.number().finite().min(0),
  note: z.string().max(300).optional().nullable(),
});

async function syncDefaultBankToTemplateSettings(
  clientId: string,
  account: {
    account_name: string;
    bank_name?: string | null;
    account_number?: string | null;
    ifsc_code?: string | null;
    upi_id?: string | null;
  }
) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  const { data: client } = await supabase
    .from('clients')
    .select('template_settings')
    .eq('id', clientId)
    .maybeSingle();

  const existing = ((client?.template_settings as Record<string, unknown>) || {});
  const parts = [
    account.bank_name ? `Bank: ${account.bank_name}` : `Account: ${account.account_name}`,
    account.account_number ? `A/c: ${account.account_number}` : '',
    account.ifsc_code ? `IFSC: ${account.ifsc_code.toUpperCase()}` : '',
    account.upi_id ? `UPI: ${account.upi_id}` : '',
  ].filter(Boolean);

  await supabase
    .from('clients')
    .update({
      template_settings: {
        ...existing,
        bank_details: parts.join(' | '),
      },
    })
    .eq('id', clientId);
}

// GET /accounts/summary?book=combined|gst|memo&date=YYYY-MM-DD
accountsRouter.get('/summary', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const book = String(req.query.book || 'combined') as 'combined' | 'gst' | 'memo';
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : getIstDateString();

  // Check tables & fetch accounts
  let { data: accounts, error: accErr } = await supabase
    .from('bank_accounts')
    .select('*')
    .eq('client_id', clientId)
    .eq('is_active', true)
    .order('account_type', { ascending: true })
    .order('created_at', { ascending: true });

  if (isMissingTableError(accErr)) {
    res.json({
      ok: true,
      migrationPending: true,
      message: 'Run supabase/migrations/004_phase2a_money_galla_gstin.sql in Supabase SQL Editor to activate Money, Cash Drawer & GSTIN Cache.',
    });
    return;
  }

  if (accErr) {
    res.status(500).json({ error: accErr.message });
    return;
  }

  // Auto-seed Cash Counter if tenant has none
  if (!accounts || accounts.length === 0) {
    const { data: created } = await supabase
      .from('bank_accounts')
      .insert({
        client_id: clientId,
        account_name: 'Cash Counter (Galla)',
        account_type: 'cash',
        opening_balance: 0,
        current_balance: 0,
        is_default_print: false,
        is_active: true,
      })
      .select('*');
    accounts = created || [];
  }

  const cashAccount = accounts.find((a) => a.account_type === 'cash') || accounts[0];

  const [vouchersRes, handoversRes, prevClosingRes, todayClosingRes, docsRes, dcLinksRes] = await Promise.all([
    supabase
      .from('vouchers')
      .select('*, parties(name, party_type), bank_accounts!vouchers_bank_account_id_fkey(account_name, account_type)')
      .eq('client_id', clientId)
      .order('voucher_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('vouchers')
      .select('*, parties(name), staff_users!vouchers_created_by_fkey(name)')
      .eq('client_id', clientId)
      .eq('approval_status', 'pending_handover')
      .order('created_at', { ascending: false }),
    supabase
      .from('galla_closings')
      .select('closing_date, counted_closing')
      .eq('client_id', clientId)
      .eq('cash_account_id', cashAccount.id)
      .lt('closing_date', today)
      .order('closing_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('galla_closings')
      .select('*')
      .eq('client_id', clientId)
      .eq('cash_account_id', cashAccount.id)
      .eq('closing_date', today)
      .maybeSingle(),
    supabase
      .from('documents')
      .select('id, doc_type, book_type, total_amount, paid_amount, payment_status')
      .eq('client_id', clientId)
      .eq('status', 'approved')
      .in('doc_type', ['invoice', 'challan']),
    supabase
      .from('dc_invoice_links')
      .select('dc_document_id, converted_amount')
      .eq('client_id', clientId),
  ]);

  const convertedByDc = new Map<string, number>();
  if (!dcLinksRes.error && dcLinksRes.data) {
    for (const lnk of dcLinksRes.data as Array<{ dc_document_id: string; converted_amount: number }>) {
      convertedByDc.set(
        lnk.dc_document_id,
        (convertedByDc.get(lnk.dc_document_id) || 0) + Number(lnk.converted_amount || 0)
      );
    }
  }

  const allVouchers = (vouchersRes.data || []) as Array<{
    id: string;
    voucher_type: string;
    book_type: string;
    voucher_date: string;
    bank_account_id: string;
    contra_to_account_id: string | null;
    payment_mode: string;
    amount: number;
    approval_status: string;
    [key: string]: unknown;
  }>;

  const approvedVouchers = allVouchers.filter((v) => v.approval_status === 'approved');
  const filteredVouchers =
    book === 'combined' ? approvedVouchers : approvedVouchers.filter((v) => v.book_type === book);

  // Today Money In (all modes)
  const moneyInToday = filteredVouchers
    .filter((v) => v.voucher_date === today && v.voucher_type === 'receipt')
    .reduce((s, v) => s + Number(v.amount || 0), 0);

  // Galla calculation for today (uses Cash Counter account regardless of GST/Memo book toggle!)
  const todayCashVouchers = approvedVouchers.filter((v) => v.voucher_date === today);
  const cashInToday = todayCashVouchers
    .filter((v) => v.voucher_type === 'receipt' && v.bank_account_id === cashAccount.id)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashOutExpenses = todayCashVouchers
    .filter((v) => v.voucher_type === 'expense' && v.bank_account_id === cashAccount.id)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashOutPayments = todayCashVouchers
    .filter((v) => v.voucher_type === 'payment' && v.bank_account_id === cashAccount.id)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashToBankContra = todayCashVouchers
    .filter((v) => v.voucher_type === 'contra' && v.bank_account_id === cashAccount.id)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const bankToCashContra = todayCashVouchers
    .filter((v) => v.voucher_type === 'contra' && v.contra_to_account_id === cashAccount.id)
    .reduce((s, v) => s + Number(v.amount || 0), 0);

  const netTodayCashMovement =
    cashInToday + bankToCashContra - cashOutExpenses - cashOutPayments - cashToBankContra;

  // Opening cash = previous closing snapshot if available, else derive from current balance minus today's net cash movement
  const derivedOpeningCash = prevClosingRes.data
    ? Number(prevClosingRes.data.counted_closing || 0)
    : Number(cashAccount.current_balance || 0) - netTodayCashMovement;

  const expectedClosing = derivedOpeningCash + netTodayCashMovement;

  // Receivables summary (subtracting converted DC amounts so clubbed DCs never double-count)
  const allDocs = (docsRes.data || []) as Array<{
    id: string;
    book_type?: string;
    doc_type: string;
    total_amount: number;
    paid_amount?: number;
  }>;
  let gstDue = 0;
  let memoDue = 0;
  let unpaidCount = 0;
  for (const d of allDocs) {
    const converted = d.doc_type === 'challan' ? (convertedByDc.get(d.id) || 0) : 0;
    const due = Math.max(0, Number(d.total_amount || 0) - converted - Number(d.paid_amount || 0));
    if (due > 0.01) {
      unpaidCount++;
      const bType = d.doc_type === 'challan' || d.book_type === 'memo' ? 'memo' : 'gst';
      if (bType === 'memo') memoDue += due;
      else gstDue += due;
    }
  }
  const activeDue = book === 'gst' ? gstDue : book === 'memo' ? memoDue : gstDue + memoDue;

  const banksTotal = accounts
    .filter((a) => a.account_type !== 'cash')
    .reduce((s, a) => s + Number(a.current_balance || 0), 0);

  res.json({
    ok: true,
    migrationPending: false,
    today,
    book,
    accounts,
    totals: {
      moneyInToday,
      banksBalance: banksTotal,
      cashBalance: Number(cashAccount.current_balance || 0),
    },
    receivables: {
      gstDue: Math.round(gstDue * 100) / 100,
      memoDue: Math.round(memoDue * 100) / 100,
      totalDue: Math.round((gstDue + memoDue) * 100) / 100,
      activeDue: Math.round(activeDue * 100) / 100,
      unpaidCount,
    },
    galla: {
      cashAccountId: cashAccount.id,
      cashAccountName: cashAccount.account_name,
      openingCash: derivedOpeningCash,
      cashIn: cashInToday + bankToCashContra,
      cashOutExpenses,
      cashOutPayments,
      cashToBankContra,
      expectedClosing,
      closing: todayClosingRes.data || null,
    },
    pendingHandovers: handoversRes.data || [],
    recentVouchers: filteredVouchers.slice(0, 50),
  });
});

// POST /accounts — Add Bank / UPI / Cash account
accountsRouter.post('/', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = createAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bank/cash account details', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const body = parsed.data;

  if (body.is_default_print) {
    await supabase
      .from('bank_accounts')
      .update({ is_default_print: false })
      .eq('client_id', clientId);
  }

  const { data, error } = await supabase
    .from('bank_accounts')
    .insert({
      client_id: clientId,
      account_name: body.account_name.trim(),
      account_type: body.account_type,
      bank_name: body.bank_name?.trim() || null,
      account_number: body.account_number?.trim() || null,
      ifsc_code: body.ifsc_code?.trim().toUpperCase() || null,
      upi_id: body.upi_id?.trim() || null,
      opening_balance: body.opening_balance,
      current_balance: body.opening_balance,
      is_default_print: Boolean(body.is_default_print),
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  if (body.is_default_print) {
    await syncDefaultBankToTemplateSettings(clientId, data);
  }

  res.status(201).json({ ok: true, account: data });
});

// PATCH /accounts/:id — Edit or set default invoice print bank
accountsRouter.patch('/:id', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = updateAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload' });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const accountId = String(req.params.id);

  if (parsed.data.is_default_print) {
    await supabase
      .from('bank_accounts')
      .update({ is_default_print: false })
      .eq('client_id', clientId);
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.account_name !== undefined) updates.account_name = parsed.data.account_name.trim();
  if (parsed.data.bank_name !== undefined) updates.bank_name = parsed.data.bank_name?.trim() || null;
  if (parsed.data.account_number !== undefined) updates.account_number = parsed.data.account_number?.trim() || null;
  if (parsed.data.ifsc_code !== undefined) updates.ifsc_code = parsed.data.ifsc_code?.trim().toUpperCase() || null;
  if (parsed.data.upi_id !== undefined) updates.upi_id = parsed.data.upi_id?.trim() || null;
  if (parsed.data.is_default_print !== undefined) updates.is_default_print = parsed.data.is_default_print;
  if (parsed.data.is_active !== undefined) updates.is_active = parsed.data.is_active;

  const { data, error } = await supabase
    .from('bank_accounts')
    .update(updates)
    .eq('id', accountId)
    .eq('client_id', clientId)
    .select('*')
    .single();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  if (parsed.data.is_default_print && data) {
    await syncDefaultBankToTemplateSettings(clientId, data);
  }

  res.json({ ok: true, account: data });
});

// GET /accounts/party-bills/:partyId?book=combined|gst|memo
accountsRouter.get('/party-bills/:partyId', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const partyId = String(req.params.partyId);
  const book = String(req.query.book || 'combined');

  let query = supabase
    .from('documents')
    .select('id, doc_number, doc_type, book_type, total_amount, paid_amount, payment_status, created_at, due_date')
    .eq('client_id', clientId)
    .eq('party_id', partyId)
    .eq('status', 'approved')
    .in('doc_type', ['invoice', 'challan'])
    .order('created_at', { ascending: true });

  if (book === 'gst' || book === 'memo') {
    query = query.eq('book_type', book);
  }

  const { data, error } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const bills = (data || [])
    .map((d) => ({
      ...d,
      balance_due: Math.max(0, Number(d.total_amount || 0) - Number(d.paid_amount || 0)),
    }))
    .filter((d) => d.balance_due > 0.01);

  res.json({ ok: true, bills });
});

// POST /accounts/vouchers — Atomic Receipt / Payment / Expense / Contra
accountsRouter.post('/vouchers', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = createVoucherSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid voucher data', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const b = parsed.data;
  const idempotencyKey = b.idempotency_key || crypto.randomUUID();
  const voucherDate = b.voucher_date || getIstDateString();
  const lockCheck = await checkGstPeriodLock(
    supabase,
    clientId,
    b.book_type === 'memo' ? 'memo' : 'gst',
    voucherDate
  );
  if (lockCheck.locked) {
    res.status(403).json({
      error: `GST period is locked until ${lockCheck.lockUntil}. Unlock in Settings → CA & GST to post GST vouchers in this period.`,
      code: 'GST_PERIOD_LOCKED',
    });
    return;
  }

  let allocations = b.allocations || [];

  // Optional Auto-FIFO allocation on receipts if party selected & manual allocations empty
  if (b.voucher_type === 'receipt' && b.auto_fifo && b.party_id && allocations.length === 0 && !b.pending_handover) {
    const { data: unpaid } = await supabase
      .from('documents')
      .select('id, total_amount, paid_amount')
      .eq('client_id', clientId)
      .eq('party_id', b.party_id)
      .eq('book_type', b.book_type)
      .eq('status', 'approved')
      .in('doc_type', ['invoice', 'challan'])
      .order('created_at', { ascending: true });

    let remaining = b.amount;
    for (const d of unpaid || []) {
      if (remaining <= 0.01) break;
      const due = Math.max(0, Number(d.total_amount || 0) - Number(d.paid_amount || 0));
      if (due <= 0.01) continue;
      const take = Math.min(remaining, due);
      allocations.push({ document_id: d.id, amount: Number(take.toFixed(2)) });
      remaining -= take;
    }
  }

  const { data, error } = await supabase.rpc('record_voucher_atomic', {
    p_client_id: clientId,
    p_voucher_type: b.voucher_type,
    p_book_type: b.book_type,
    p_voucher_date: voucherDate,
    p_party_id: b.party_id || null,
    p_bank_account_id: b.bank_account_id,
    p_contra_to_account_id: b.contra_to_account_id || null,
    p_payment_mode: b.payment_mode,
    p_reference_no: b.reference_no?.trim() || null,
    p_expense_category: b.expense_category?.trim() || null,
    p_amount: b.amount,
    p_narration: b.narration?.trim() || null,
    p_idempotency_key: idempotencyKey,
    p_created_by: staffUserId,
    p_pending_handover: Boolean(b.pending_handover),
    p_allocations: allocations,
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  res.status(201).json({ ok: true, result: data });
});

// POST /accounts/vouchers/:id/confirm-handover — Owner confirms salesman handed over physical cash
accountsRouter.post('/vouchers/:id/confirm-handover', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  if (req.staff!.role !== 'owner') {
    res.status(403).json({ error: 'Only the shop owner can confirm cash handover' });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const voucherId = String(req.params.id);

  const { data, error } = await supabase.rpc('confirm_cash_handover_atomic', {
    p_client_id: clientId,
    p_voucher_id: voucherId,
    p_owner_staff_id: staffUserId,
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  res.json({ ok: true, result: data });
});

// POST /accounts/vouchers/:id/void — Owner voids a voucher and reverses account + document balances
accountsRouter.post('/vouchers/:id/void', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  if (req.staff!.role !== 'owner') {
    res.status(403).json({ error: 'Only Owner can void money entries' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const voucherId = String(req.params.id);

  const { data: vch, error: fetchErr } = await supabase
    .from('vouchers')
    .select('*')
    .eq('id', voucherId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (fetchErr || !vch) {
    res.status(404).json({ error: 'Voucher not found' });
    return;
  }
  if (vch.approval_status === 'voided' || vch.approval_status === 'rejected') {
    res.status(400).json({ error: 'Voucher is already voided' });
    return;
  }

  const amt = Number(vch.amount || 0);
  if (vch.approval_status === 'approved' && vch.bank_account_id) {
    const { data: acc } = await supabase
      .from('bank_accounts')
      .select('id, current_balance')
      .eq('id', vch.bank_account_id)
      .eq('client_id', clientId)
      .maybeSingle();

    if (acc) {
      let delta = 0;
      if (vch.voucher_type === 'receipt') delta = -amt;
      else if (vch.voucher_type === 'payment' || vch.voucher_type === 'expense') delta = amt;
      else if (vch.voucher_type === 'contra') delta = amt;

      if (delta !== 0) {
        await supabase
          .from('bank_accounts')
          .update({ current_balance: Math.round((Number(acc.current_balance || 0) + delta) * 100) / 100 })
          .eq('id', acc.id);
      }
    }

    if (vch.voucher_type === 'contra' && vch.contra_to_account_id) {
      const { data: toAcc } = await supabase
        .from('bank_accounts')
        .select('id, current_balance')
        .eq('id', vch.contra_to_account_id)
        .eq('client_id', clientId)
        .maybeSingle();
      if (toAcc) {
        await supabase
          .from('bank_accounts')
          .update({ current_balance: Math.round((Number(toAcc.current_balance || 0) - amt) * 100) / 100 })
          .eq('id', toAcc.id);
      }
    }

    // Reverse any linked bill allocations
    const { data: allocs } = await supabase
      .from('voucher_allocations')
      .select('document_id, allocated_amount')
      .eq('voucher_id', voucherId)
      .eq('client_id', clientId);

    for (const a of allocs || []) {
      const { data: d } = await supabase
        .from('documents')
        .select('id, paid_amount, total_amount')
        .eq('id', a.document_id)
        .eq('client_id', clientId)
        .maybeSingle();
      if (d) {
        const nextPaid = Math.max(0, Number(d.paid_amount || 0) - Number(a.allocated_amount || 0));
        await supabase
          .from('documents')
          .update({
            paid_amount: Math.round(nextPaid * 100) / 100,
            payment_status: nextPaid <= 0.01 ? 'unpaid' : nextPaid >= Number(d.total_amount || 0) - 0.01 ? 'paid' : 'partial',
          })
          .eq('id', d.id);
      }
    }
  }

  await supabase
    .from('vouchers')
    .update({
      approval_status: 'rejected',
      narration: `${vch.narration ? `${vch.narration} · ` : ''}[VOIDED]`,
    })
    .eq('id', voucherId)
    .eq('client_id', clientId);

  res.json({ ok: true, voidedId: voucherId });
});

// POST /accounts/galla/close — Save evening cash drawer closing snapshot
accountsRouter.post('/galla/close', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = closeGallaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid closing cash amount', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const closingDate = parsed.data.closing_date || getIstDateString();

  let cashAccountId = parsed.data.cash_account_id;
  if (!cashAccountId) {
    const { data: cashAcc } = await supabase
      .from('bank_accounts')
      .select('id')
      .eq('client_id', clientId)
      .eq('account_type', 'cash')
      .eq('is_active', true)
      .limit(1)
      .single();
    cashAccountId = cashAcc?.id;
  }

  if (!cashAccountId) {
    res.status(400).json({ error: 'No active Cash Counter account found' });
    return;
  }

  const [{ data: acc }, { data: prevClosing }, { data: todayVouchers }] = await Promise.all([
    supabase.from('bank_accounts').select('current_balance').eq('id', cashAccountId).single(),
    supabase
      .from('galla_closings')
      .select('counted_closing')
      .eq('client_id', clientId)
      .eq('cash_account_id', cashAccountId)
      .lt('closing_date', closingDate)
      .order('closing_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('vouchers')
      .select('voucher_type, bank_account_id, contra_to_account_id, amount, approval_status')
      .eq('client_id', clientId)
      .eq('voucher_date', closingDate)
      .eq('approval_status', 'approved'),
  ]);

  const list = todayVouchers || [];
  const cashIn = list
    .filter((v) => v.voucher_type === 'receipt' && v.bank_account_id === cashAccountId)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const bankToCash = list
    .filter((v) => v.voucher_type === 'contra' && v.contra_to_account_id === cashAccountId)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashOutExpenses = list
    .filter((v) => v.voucher_type === 'expense' && v.bank_account_id === cashAccountId)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashOutPayments = list
    .filter((v) => v.voucher_type === 'payment' && v.bank_account_id === cashAccountId)
    .reduce((s, v) => s + Number(v.amount || 0), 0);
  const cashToBankContra = list
    .filter((v) => v.voucher_type === 'contra' && v.bank_account_id === cashAccountId)
    .reduce((s, v) => s + Number(v.amount || 0), 0);

  const net = cashIn + bankToCash - cashOutExpenses - cashOutPayments - cashToBankContra;
  const openingCash = prevClosing
    ? Number(prevClosing.counted_closing || 0)
    : Number(acc?.current_balance || 0) - net;
  const expectedClosing = openingCash + net;
  const variance = Number((parsed.data.counted_closing - expectedClosing).toFixed(2));

  const { data, error } = await supabase
    .from('galla_closings')
    .upsert(
      {
        client_id: clientId,
        closing_date: closingDate,
        cash_account_id: cashAccountId,
        opening_cash: openingCash,
        cash_in: cashIn + bankToCash,
        cash_out_expenses: cashOutExpenses,
        cash_out_payments: cashOutPayments,
        cash_to_bank_contra: cashToBankContra,
        expected_closing: expectedClosing,
        counted_closing: parsed.data.counted_closing,
        variance,
        note: parsed.data.note?.trim() || null,
        closed_by: staffUserId,
        closed_at: new Date().toISOString(),
      },
      { onConflict: 'client_id,closing_date,cash_account_id' }
    )
    .select('*')
    .single();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true, closing: data });
});
