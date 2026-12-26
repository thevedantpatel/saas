'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Landmark,
  Wallet,
  Banknote,
  Check,
  X,
  Plus,
  RefreshCw,
  AlertCircle,
  Lock,
  Smartphone,
  CreditCard,
  ReceiptText,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getSupabaseBrowser } from '@/lib/supabase';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { formatINR } from '@/lib/format';
import {
  AccountsSummaryResponse,
  BankAccount,
  Party,
  PartyUnpaidBill,
  VoucherRow,
} from '@/lib/types';
import { OutstandingsPanel } from '@/components/money/OutstandingsPanel';
import { DaybookPanel } from '@/components/money/DaybookPanel';
import { BankMatcherPanel } from '@/components/money/BankMatcherPanel';
import { PdcChequesPanel } from '@/components/money/PdcChequesPanel';

type BookFilter = 'combined' | 'gst' | 'memo';
type SubTab = 'activity' | 'outstandings' | 'daybook' | 'bank_match' | 'pdc' | 'galla' | 'banks';
type PaymentMode = 'cash' | 'upi' | 'neft_rtgs' | 'cheque';

const MODE_LABELS: Record<string, string> = {
  cash: 'Cash',
  upi: 'UPI',
  neft_rtgs: 'Bank / NEFT',
  cheque: 'Cheque',
  card: 'Card',
};

const EXPENSE_CATEGORIES = [
  'Hamali / Loading',
  'Freight / Tempo Bhada',
  'Tea & Counter Snacks',
  'Cutting / Labour',
  'Electricity / Rent',
  'Courier / Misc',
];

export default function MoneyPage() {
  const { staff } = useStaff();
  const { showToast } = useToast();

  const [book, setBook] = useState<BookFilter>('combined');
  const [subTab, setSubTab] = useState<SubTab>('activity');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AccountsSummaryResponse | null>(null);
  const [parties, setParties] = useState<Party[]>([]);

  // Modal state
  const [modal, setModal] = useState<
    null | 'money_in' | 'money_out' | 'contra' | 'close_galla' | 'add_bank'
  >(null);
  const [submitting, setSubmitting] = useState(false);

  // Money In form
  const [inPartyId, setInPartyId] = useState('');
  const [inMode, setInMode] = useState<PaymentMode>('cash');
  const [inBook, setInBook] = useState<'gst' | 'memo'>('gst');
  const [inAccountId, setInAccountId] = useState('');
  const [inAmount, setInAmount] = useState('');
  const [inRef, setInRef] = useState('');
  const [inNote, setInNote] = useState('');
  const [inPendingHandover, setInPendingHandover] = useState(false);
  const [partyBills, setPartyBills] = useState<PartyUnpaidBill[]>([]);
  const [selectedBillIds, setSelectedBillIds] = useState<string[]>([]);
  const [loadingBills, setLoadingBills] = useState(false);

  // Money Out / Expense form
  const [outKind, setOutKind] = useState<'expense' | 'payment'>('expense');
  const [outPartyId, setOutPartyId] = useState('');
  const [outCategory, setOutCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [outMode, setOutMode] = useState<PaymentMode>('cash');
  const [outBook, setOutBook] = useState<'gst' | 'memo'>('memo');
  const [outAccountId, setOutAccountId] = useState('');
  const [outAmount, setOutAmount] = useState('');
  const [outRef, setOutRef] = useState('');
  const [outNote, setOutNote] = useState('');

  // Contra form
  const [contraFromId, setContraFromId] = useState('');
  const [contraToId, setContraToId] = useState('');
  const [contraAmount, setContraAmount] = useState('');
  const [contraNote, setContraNote] = useState('');

  // Close Galla form
  const [countedCash, setCountedCash] = useState('');
  const [gallaNote, setGallaNote] = useState('');

  // Add Bank form
  const [bankAccName, setBankAccName] = useState('');
  const [bankAccType, setBankAccType] = useState<'bank' | 'upi' | 'cash'>('bank');
  const [bankName, setBankName] = useState('');
  const [bankNumber, setBankNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankUpi, setBankUpi] = useState('');
  const [bankOpening, setBankOpening] = useState('0');
  const [bankDefaultPrint, setBankDefaultPrint] = useState(true);

  const loadSummary = useCallback(async (selectedBook: BookFilter = book) => {
    setLoading(true);
    try {
      const res = await apiFetch<AccountsSummaryResponse>(`/accounts/summary?book=${selectedBook}`);
      setSummary(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load Money & Galla', 'error');
    } finally {
      setLoading(false);
    }
  }, [book, showToast]);

  const loadParties = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { data } = await supabase
      .from('parties')
      .select('*')
      .eq('client_id', staff.client_id)
      .eq('is_active', true)
      .order('name');
    setParties((data || []) as Party[]);
  }, [staff.client_id]);

  useEffect(() => {
    void loadSummary(book);
  }, [book, loadSummary]);

  useEffect(() => {
    void loadParties();
  }, [loadParties]);

  const accounts = useMemo(() => summary?.accounts || [], [summary]);
  const cashAccount = useMemo(
    () => accounts.find((a) => a.account_type === 'cash') || accounts[0] || null,
    [accounts]
  );
  const bankAccounts = useMemo(
    () => accounts.filter((a) => a.account_type !== 'cash'),
    [accounts]
  );

  // Auto-select matching account when payment mode changes
  useEffect(() => {
    if (!accounts.length) return;
    if (inMode === 'cash' && cashAccount) {
      setInAccountId(cashAccount.id);
    } else if (inMode !== 'cash') {
      const preferred =
        inMode === 'upi'
          ? accounts.find((a) => a.account_type === 'upi') || bankAccounts[0] || cashAccount
          : bankAccounts[0] || cashAccount;
      if (preferred) setInAccountId(preferred.id);
    }
  }, [inMode, accounts, cashAccount, bankAccounts]);

  useEffect(() => {
    if (!accounts.length) return;
    if (outMode === 'cash' && cashAccount) {
      setOutAccountId(cashAccount.id);
    } else if (outMode !== 'cash') {
      const preferred = bankAccounts[0] || cashAccount;
      if (preferred) setOutAccountId(preferred.id);
    }
  }, [outMode, accounts, cashAccount, bankAccounts]);

  // Fetch unpaid bills when party or book changes inside Money In modal
  useEffect(() => {
    if (modal !== 'money_in' || !inPartyId) {
      setPartyBills([]);
      setSelectedBillIds([]);
      return;
    }
    let cancelled = false;
    setLoadingBills(true);
    apiFetch<{ ok: boolean; bills: PartyUnpaidBill[] }>(
      `/accounts/party-bills/${inPartyId}?book=${inBook}`
    )
      .then((res) => {
        if (cancelled) return;
        setPartyBills(res.bills || []);
        setSelectedBillIds((res.bills || []).map((b) => b.id));
      })
      .catch(() => {
        if (!cancelled) setPartyBills([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingBills(false);
      });
    return () => {
      cancelled = true;
    };
  }, [modal, inPartyId, inBook]);

  const openMoneyIn = () => {
    setInPartyId('');
    setInMode('cash');
    setInBook(book === 'memo' ? 'memo' : 'gst');
    setInAccountId(cashAccount?.id || '');
    setInAmount('');
    setInRef('');
    setInNote('');
    setInPendingHandover(false);
    setModal('money_in');
  };

  const openMoneyOut = (kind: 'expense' | 'payment' = 'expense') => {
    setOutKind(kind);
    setOutPartyId('');
    setOutCategory(EXPENSE_CATEGORIES[0]);
    setOutMode('cash');
    setOutBook(kind === 'expense' ? 'memo' : 'gst');
    setOutAccountId(cashAccount?.id || '');
    setOutAmount('');
    setOutRef('');
    setOutNote('');
    setModal('money_out');
  };

  const openContra = () => {
    setContraFromId(cashAccount?.id || accounts[0]?.id || '');
    setContraToId(bankAccounts[0]?.id || accounts[1]?.id || '');
    setContraAmount('');
    setContraNote('Cash deposited to bank');
    setModal('contra');
  };

  const openCloseGalla = () => {
    setCountedCash(String(Math.round(summary?.galla?.expectedClosing ?? 0)));
    setGallaNote('');
    setModal('close_galla');
  };

  const openAddBank = () => {
    setBankAccName('');
    setBankAccType('bank');
    setBankName('');
    setBankNumber('');
    setBankIfsc('');
    setBankUpi('');
    setBankOpening('0');
    setBankDefaultPrint(bankAccounts.length === 0);
    setModal('add_bank');
  };

  const handleSubmitMoneyIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(inAmount);
    if (!amt || amt <= 0) {
      showToast('Enter a valid amount', 'warning');
      return;
    }
    if (!inAccountId) {
      showToast('Select Cash or Bank account', 'warning');
      return;
    }

    // Build FIFO allocations across selected bills
    const allocations: Array<{ document_id: string; amount: number }> = [];
    if (!inPendingHandover && selectedBillIds.length > 0) {
      let rem = amt;
      for (const b of partyBills) {
        if (!selectedBillIds.includes(b.id) || rem <= 0.01) continue;
        const take = Math.min(rem, Number(b.balance_due));
        if (take > 0) {
          allocations.push({ document_id: b.id, amount: Number(take.toFixed(2)) });
          rem -= take;
        }
      }
    }

    setSubmitting(true);
    try {
      await apiFetch('/accounts/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          voucher_type: 'receipt',
          book_type: inBook,
          party_id: inPartyId || null,
          bank_account_id: inAccountId,
          payment_mode: inMode,
          reference_no: inRef.trim() || null,
          amount: amt,
          narration: inNote.trim() || null,
          pending_handover: inPendingHandover,
          allocations,
        }),
      });
      setModal(null);
      showToast(
        inPendingHandover
          ? `Logged pending cash handover (${formatINR(amt)}) — owner approval needed`
          : `Saved ${MODE_LABELS[inMode]} Receipt (${formatINR(amt)})`,
        'success'
      );
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save receipt', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitMoneyOut = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(outAmount);
    if (!amt || amt <= 0 || !outAccountId) {
      showToast('Enter a valid amount and account', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/accounts/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          voucher_type: outKind,
          book_type: outBook,
          party_id: outKind === 'payment' ? outPartyId || null : null,
          bank_account_id: outAccountId,
          payment_mode: outMode,
          reference_no: outRef.trim() || null,
          expense_category: outKind === 'expense' ? outCategory : null,
          amount: amt,
          narration: outNote.trim() || (outKind === 'expense' ? outCategory : null),
        }),
      });
      setModal(null);
      showToast(
        outKind === 'expense'
          ? `Added shop expense (${formatINR(amt)})`
          : `Saved payout (${formatINR(amt)})`,
        'success'
      );
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save entry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitContra = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(contraAmount);
    if (!amt || amt <= 0 || !contraFromId || !contraToId || contraFromId === contraToId) {
      showToast('Select two different accounts and a valid amount', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/accounts/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          voucher_type: 'contra',
          book_type: 'gst',
          bank_account_id: contraFromId,
          contra_to_account_id: contraToId,
          payment_mode: 'cash',
          amount: amt,
          narration: contraNote.trim() || 'Cash / Bank transfer',
        }),
      });
      setModal(null);
      showToast(`Transferred ${formatINR(amt)} between accounts`, 'success');
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transfer failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCloseGalla = async (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Number(countedCash);
    if (Number.isNaN(counted) || counted < 0) {
      showToast('Enter counted physical cash', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/accounts/galla/close', {
        method: 'POST',
        body: JSON.stringify({
          cash_account_id: summary?.galla?.cashAccountId,
          counted_closing: counted,
          note: gallaNote.trim() || null,
        }),
      });
      setModal(null);
      showToast('Evening cash drawer closing saved', 'success');
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not close Galla', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankAccName.trim()) {
      showToast('Enter an account display name', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/accounts', {
        method: 'POST',
        body: JSON.stringify({
          account_name: bankAccName.trim(),
          account_type: bankAccType,
          bank_name: bankName.trim() || null,
          account_number: bankNumber.trim() || null,
          ifsc_code: bankIfsc.trim().toUpperCase() || null,
          upi_id: bankUpi.trim() || null,
          opening_balance: Number(bankOpening) || 0,
          is_default_print: bankDefaultPrint,
        }),
      });
      setModal(null);
      showToast('Added account', 'success');
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add account', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmHandover = async (v: VoucherRow) => {
    try {
      await apiFetch(`/accounts/vouchers/${v.id}/confirm-handover`, { method: 'POST' });
      showToast(`Confirmed ${formatINR(Number(v.amount))} cash received into Galla`, 'success');
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not confirm cash handover', 'error');
    }
  };

  const handleSetDefaultBank = async (acc: BankAccount) => {
    try {
      await apiFetch(`/accounts/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_default_print: true }),
      });
      showToast(`${acc.account_name} set as default on GST Invoices`, 'success');
      await loadSummary(book);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update default bank', 'error');
    }
  };

  if (loading && !summary) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-56 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white border border-[#E7E4DC]" />
          ))}
        </div>
      </div>
    );
  }

  if (summary?.migrationPending) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-[#F0D2C5] bg-[#FBF1EC] p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C85A32] text-white">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#111827]">Activate Phase 2A Money &amp; Galla Tables</h1>
            <p className="text-sm text-[#5C6470]">
              Paste and run{' '}
              <code className="rounded bg-white px-1.5 py-0.5 text-xs font-semibold text-[#111827]">
                supabase/migrations/004_phase2a_money_galla_gstin.sql
              </code>{' '}
              once in your <strong>Supabase SQL Editor</strong>. It safely adds Cash/Bank Accounts,
              Vouchers, Bill Knock-off, Evening Galla Closing &amp; GSTIN Cache without touching any
              existing orders or stock.
            </p>
            <button
              type="button"
              onClick={() => void loadSummary(book)}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const galla = summary?.galla;
  const expectedClosing = galla?.expectedClosing ?? 0;
  const countedNum = Number(countedCash || 0);
  const liveVariance = Number((countedNum - expectedClosing).toFixed(2));
  const recentVouchers = summary?.recentVouchers || [];
  const pendingHandovers = summary?.pendingHandovers || [];
  const todayExpenses = recentVouchers.filter(
    (v) => v.voucher_type === 'expense' && v.voucher_date === summary?.today
  );

  return (
    <div className="space-y-5 pb-8">
      {/* Header + 3-Way Dual-Book Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
            Money &amp; Cash Drawer (Galla)
          </h1>
          <p className="text-xs text-[#5C6470] sm:text-sm">
            Record Cash, UPI, Bank &amp; Cheque entries, daily shop expenses, and evening Galla closing.
          </p>
        </div>

        <div className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-[#E7E4DC] bg-white p-1">
          {(
            [
              ['combined', 'Combined (Owner)'],
              ['gst', 'GST / Pakka (CA)'],
              ['memo', 'Unbilled DC / Memo'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setBook(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                book === k
                  ? 'bg-[#111827] text-white'
                  : 'text-[#5C6470] hover:bg-[#FAF9F6] hover:text-[#151921]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Quick Action Buttons */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={openMoneyIn}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#C85A32] px-3.5 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#B24C27] active:scale-[0.98]"
        >
          <ArrowDownLeft className="h-4 w-4" />
          <span>+ Money In</span>
        </button>
        <button
          type="button"
          onClick={() => openMoneyOut('expense')}
          className="flex items-center justify-center gap-2 rounded-xl border border-[#E7E4DC] bg-white px-3.5 py-3 text-xs font-semibold text-[#111827] transition hover:border-[#111827] active:scale-[0.98]"
        >
          <ArrowUpRight className="h-4 w-4 text-[#B91C1C]" />
          <span>− Expense / Payout</span>
        </button>
        <button
          type="button"
          onClick={openContra}
          disabled={accounts.length < 2}
          className="flex items-center justify-center gap-2 rounded-xl border border-[#E7E4DC] bg-white px-3.5 py-3 text-xs font-semibold text-[#111827] transition hover:border-[#111827] disabled:opacity-50"
        >
          <ArrowLeftRight className="h-4 w-4 text-[#5C6470]" />
          <span>Cash ↔ Bank</span>
        </button>
        <button
          type="button"
          onClick={openCloseGalla}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#111827] px-3.5 py-3 text-xs font-semibold text-white transition hover:opacity-90 active:scale-[0.98]"
        >
          <Banknote className="h-4 w-4" />
          <span>{galla?.closing ? 'Update Galla Close' : 'Close Galla'}</span>
        </button>
      </div>

      {/* Pending Salesman Cash Handovers */}
      {pendingHandovers.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
            Pending Salesman Cash Handovers ({pendingHandovers.length})
          </h2>
          {pendingHandovers.map((v) => (
            <div
              key={v.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/60 p-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-base font-bold text-[#111827]">
                    {formatINR(Number(v.amount))}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                    {v.parties?.name || 'Counter Customer'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#78350F]">
                  Collected by {v.staff_users?.name || 'Staff'} · Not added to Galla until you confirm
                  receiving the cash notes.
                </p>
              </div>
              {staff.role === 'owner' ? (
                <button
                  type="button"
                  onClick={() => void handleConfirmHandover(v)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Check className="h-3.5 w-3.5" />
                  Cash Received
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#92400E]">
                  <Lock className="h-3.5 w-3.5" /> Waiting for Owner
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 4 Calm Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4">
          <p className="text-xs font-medium text-[#5C6470]">
            Money In Today ({book === 'combined' ? 'All Books' : book === 'gst' ? 'GST / Pakka' : 'DC / Memo'})
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight text-[#111827]">
            {formatINR(summary?.totals?.moneyInToday || 0)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#0D7A52]">Cash, UPI, Bank &amp; Cheque</p>
        </div>

        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4">
          <p className="text-xs font-medium text-[#5C6470]">
            Pending Dues ({book === 'combined' ? 'All Books' : book === 'gst' ? 'GST / Pakka' : 'DC / Memo'})
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight text-[#C85A32]">
            {formatINR(
              summary?.receivables?.activeDue ??
                (book === 'gst'
                  ? summary?.receivables?.gstDue || 0
                  : book === 'memo'
                    ? summary?.receivables?.memoDue || 0
                    : summary?.receivables?.totalDue || 0)
            )}
          </p>
          <p className="mt-1 text-xs text-[#5C6470]">
            GST {formatINR(summary?.receivables?.gstDue || 0)} · Memo {formatINR(summary?.receivables?.memoDue || 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4">
          <p className="text-xs font-medium text-[#5C6470]">Expected Cash in Drawer (Galla)</p>
          <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight text-[#111827]">
            {formatINR(expectedClosing)}
          </p>
          <p className="mt-1 text-xs text-[#5C6470]">
            {galla?.closing
              ? `Closed · Counted ${formatINR(Number(galla.closing.counted_closing))}`
              : 'Open for today · Tap Close Galla at night'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4">
          <p className="text-xs font-medium text-[#5C6470]">Banks &amp; UPI Balance</p>
          <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight text-[#111827]">
            {formatINR(summary?.totals?.banksBalance || 0)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#C85A32]">
            {bankAccounts.length === 0
              ? 'Add your Bank / UPI account →'
              : `${bankAccounts.length} linked account${bankAccounts.length === 1 ? '' : 's'}`}
          </p>
        </div>
      </div>

      {/* 3 Simple Tabs (Zero-Training Owner UX) */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#E7E4DC] bg-white p-1.5">
          {[
            { id: 'today' as const, label: 'Today & Galla', active: subTab === 'activity' || subTab === 'galla' || subTab === 'daybook', target: 'activity' as SubTab },
            { id: 'dues' as const, label: 'Pending Dues', active: subTab === 'outstandings' || subTab === 'pdc', target: 'outstandings' as SubTab },
            { id: 'banks' as const, label: 'Banks & More', active: subTab === 'banks' || subTab === 'bank_match', target: 'banks' as SubTab },
          ].map((grp) => (
            <button
              key={grp.id}
              type="button"
              onClick={() => setSubTab(grp.target)}
              className={`rounded-xl px-2 py-2 text-xs font-bold transition ${
                grp.active ? 'bg-[#111827] text-white' : 'text-[#5C6470] hover:bg-[#FAF9F6] hover:text-[#111827]'
              }`}
            >
              {grp.label}
            </button>
          ))}
        </div>

        {/* Contextual sub-pills inside the active group */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(subTab === 'activity' || subTab === 'galla' || subTab === 'daybook'
            ? ([
                ['activity', `Entries (${recentVouchers.length})`],
                ['galla', `Galla & Expenses (${todayExpenses.length})`],
                ['daybook', 'Daybook'],
              ] as const)
            : subTab === 'outstandings' || subTab === 'pdc'
              ? ([
                  ['outstandings', 'Bill-Wise Dues'],
                  ['pdc', 'PDC Cheques'],
                ] as const)
              : ([
                  ['banks', `Banks & Cash (${accounts.length})`],
                  ['bank_match', 'Match Bank Statement'],
                ] as const)
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                subTab === key
                  ? 'border-[#F0D2C5] bg-[#FBF1EC] text-[#C85A32]'
                  : 'border-[#E7E4DC] bg-white text-[#5C6470] hover:text-[#151921]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'outstandings' && <OutstandingsPanel book={book} />}
      {subTab === 'daybook' && <DaybookPanel book={book} />}
      {subTab === 'bank_match' && (
        <BankMatcherPanel accounts={accounts} parties={parties} onMatched={() => void loadSummary(book)} />
      )}
      {subTab === 'pdc' && <PdcChequesPanel parties={parties} accounts={accounts} />}

      {/* Activity Tab */}
      {subTab === 'activity' && (
        <div className="space-y-2.5">
          {recentVouchers.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E4DC] bg-white p-10 text-center">
              <ReceiptText className="mx-auto h-7 w-7 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">No entries yet</p>
              <p className="mt-1 text-xs text-[#5C6470]">
                Tap <strong>+ Money In</strong> when a customer pays Cash, UPI, Bank, or Cheque.
              </p>
            </div>
          ) : (
            recentVouchers.map((v) => {
              const isIn = v.voucher_type === 'receipt';
              const isContra = v.voucher_type === 'contra';
              return (
                <div
                  key={v.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E7E4DC] bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="tabular-nums text-xs font-bold text-[#111827]">
                        {v.voucher_number}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isIn
                            ? 'bg-[#EAF8F2] text-[#0D7A52]'
                            : isContra
                              ? 'bg-[#F4F2EC] text-[#374151]'
                              : 'bg-[#FEE2E2] text-[#B91C1C]'
                        }`}
                      >
                        {v.voucher_type === 'receipt'
                          ? 'Money In'
                          : v.voucher_type === 'expense'
                            ? 'Expense'
                            : v.voucher_type === 'contra'
                              ? 'Cash ↔ Bank'
                              : 'Payout'}
                      </span>
                      <span className="rounded-full bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium text-[#5C6470] border border-[#E7E4DC]">
                        {MODE_LABELS[v.payment_mode] || v.payment_mode}
                      </span>
                      <span className="rounded-full bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium text-[#5C6470]">
                        {v.book_type === 'gst' ? 'GST' : 'Memo'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#111827]">
                      {v.parties?.name || v.expense_category || v.narration || 'Counter Entry'}
                    </p>
                    <p className="text-xs text-[#5C6470]">
                      {v.voucher_date} · {v.bank_accounts?.account_name || 'Account'}
                      {v.reference_no ? ` · Ref: ${v.reference_no}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div
                      className={`tabular-nums text-base font-bold ${
                        isIn ? 'text-[#0D7A52]' : isContra ? 'text-[#111827]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {isIn ? '+ ' : isContra ? '' : '− '}
                      {formatINR(Number(v.amount))}
                    </div>
                    {staff.role === 'owner' && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Void ${v.voucher_number}? This reverses the bank/cash balance.`)) return;
                          try {
                            await apiFetch(`/accounts/vouchers/${v.id}/void`, { method: 'POST' });
                            showToast(`Voided ${v.voucher_number}`, 'success');
                            void loadSummary(book);
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Void failed', 'error');
                          }
                        }}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Void
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Galla & Expenses Tab */}
      {subTab === 'galla' && galla && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5C6470]">Opening Cash (morning)</span>
              <span className="tabular-nums font-semibold">{formatINR(galla.openingCash)}</span>
            </div>
            <div className="flex justify-between text-[#0D7A52]">
              <span>+ Cash Collected Today</span>
              <span className="tabular-nums font-semibold">+ {formatINR(galla.cashIn)}</span>
            </div>
            <div className="flex justify-between text-[#B91C1C]">
              <span>− Daily Shop Expenses</span>
              <span className="tabular-nums font-semibold">− {formatINR(galla.cashOutExpenses)}</span>
            </div>
            <div className="flex justify-between text-[#B91C1C]">
              <span>− Cash Payouts (Suppliers / Comm.)</span>
              <span className="tabular-nums font-semibold">− {formatINR(galla.cashOutPayments)}</span>
            </div>
            <div className="flex justify-between text-[#5C6470]">
              <span>− Cash Deposited to Bank</span>
              <span className="tabular-nums font-semibold">− {formatINR(galla.cashToBankContra)}</span>
            </div>
            <div className="flex justify-between border-t border-[#E7E4DC] pt-2.5 text-base font-bold text-[#111827]">
              <span>Expected Cash in Drawer</span>
              <span className="tabular-nums">{formatINR(galla.expectedClosing)}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111827]">Today&apos;s Shop Expenses</h3>
              <button
                type="button"
                onClick={() => openMoneyOut('expense')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Expense
              </button>
            </div>
            {todayExpenses.length === 0 ? (
              <p className="text-xs text-[#5C6470]">
                No shop expenses logged today (hamali, tempo freight, tea, cutting, etc.).
              </p>
            ) : (
              <div className="divide-y divide-[#F0EEE8]">
                {todayExpenses.map((e) => (
                  <div key={e.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-[#111827]">{e.expense_category || 'Expense'}</p>
                      {e.narration && <p className="text-xs text-[#5C6470]">{e.narration}</p>}
                    </div>
                    <span className="tabular-nums font-semibold text-[#B91C1C]">
                      − {formatINR(Number(e.amount))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Banks & Cash Accounts Tab */}
      {subTab === 'banks' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openAddBank}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Bank / UPI Account
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {accounts.map((acc) => {
              const Icon =
                acc.account_type === 'cash'
                  ? Wallet
                  : acc.account_type === 'upi'
                    ? Smartphone
                    : Landmark;
              return (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E7E4DC] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FBF1EC] text-[#C85A32]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#111827]">{acc.account_name}</p>
                        <p className="text-xs text-[#5C6470]">
                          {acc.account_type === 'cash'
                            ? 'Physical Counter Drawer'
                            : [acc.bank_name, acc.account_number ? `••${acc.account_number.slice(-4)}` : null, acc.upi_id]
                                .filter(Boolean)
                                .join(' · ') || acc.account_type.toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <p className="tabular-nums text-base font-bold text-[#111827]">
                      {formatINR(Number(acc.current_balance))}
                    </p>
                  </div>
                  {acc.account_type !== 'cash' && (
                    <div className="flex items-center justify-between border-t border-[#F0EEE8] pt-2.5 text-xs">
                      {acc.is_default_print ? (
                        <span className="font-semibold text-[#0D7A52]">
                          ✓ Default on GST Invoices
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSetDefaultBank(acc)}
                          className="font-semibold text-[#C85A32] hover:underline"
                        >
                          Use on GST Invoices
                        </button>
                      )}
                      {acc.ifsc_code && (
                        <span className="font-mono text-[#5C6470]">{acc.ifsc_code}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== MODALS ===================== */}
      {modal === 'money_in' && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitMoneyIn}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl border border-[#E7E4DC] bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-[#111827]">Record Money In (Receipt)</h2>
                <label className="cursor-pointer rounded-full border border-[#F0D2C5] bg-[#FBF1EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C85A32]">
                  Read UPI Shot
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const fd = new FormData();
                        fd.append('file', file);
                        const res = await apiFetch<{
                          ok: boolean;
                          amount?: number;
                          utr?: string;
                          suggestedPartyId?: string | null;
                          message?: string;
                        }>('/ai/scan-upi', { method: 'POST', body: fd });
                        if (res.ok) {
                          setInMode('upi');
                          if (res.amount) setInAmount(String(res.amount));
                          if (res.utr) setInRef(res.utr);
                          if (res.suggestedPartyId) setInPartyId(res.suggestedPartyId);
                          showToast('UPI read in RAM — image discarded!', 'success');
                        } else {
                          showToast(res.message || 'Could not read screenshot', 'warning');
                        }
                      } catch {
                        showToast('UPI reader unavailable', 'warning');
                      }
                    }}
                  />
                </label>
              </div>
              <button type="button" onClick={() => setModal(null)} className="rounded-lg p-1 text-[#5C6470]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Strip */}
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['cash', 'Cash', Banknote],
                  ['upi', 'UPI', Smartphone],
                  ['neft_rtgs', 'Bank', Landmark],
                  ['cheque', 'Cheque', CreditCard],
                ] as const
              ).map(([m, label, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setInMode(m)}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                    inMode === m
                      ? 'border-[#C85A32] bg-[#FBF1EC] text-[#C85A32]'
                      : 'border-[#E7E4DC] bg-white text-[#5C6470]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInBook('gst')}
                className={`rounded-xl border py-2 text-xs font-semibold ${
                  inBook === 'gst'
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E7E4DC] text-[#5C6470]'
                }`}
              >
                GST / Pakka Book
              </button>
              <button
                type="button"
                onClick={() => setInBook('memo')}
                className={`rounded-xl border py-2 text-xs font-semibold ${
                  inBook === 'memo'
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E7E4DC] text-[#5C6470]'
                }`}
              >
                Unbilled DC / Memo
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C6470]">Customer / Party</label>
              <select
                value={inPartyId}
                onChange={(e) => setInPartyId(e.target.value)}
                className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base text-[#111827] sm:text-sm"
              >
                <option value="">Walk-in / Direct Cash Customer</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">Amount (₹) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  step="any"
                  inputMode="decimal"
                  value={inAmount}
                  onChange={(e) => setInAmount(e.target.value)}
                  placeholder="e.g. 25000"
                  className="tabular-nums w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base font-bold text-[#111827] sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">Deposit Into *</label>
                <select
                  required
                  value={inAccountId}
                  onChange={(e) => setInAccountId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base text-[#111827] sm:text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Unpaid Bills FIFO Knock-off */}
            {inPartyId && (
              <div className="space-y-2 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-3">
                <p className="text-xs font-semibold text-[#111827]">
                  Knock off unpaid {inBook === 'gst' ? 'GST bills' : 'DCs'} (oldest first)
                </p>
                {loadingBills ? (
                  <p className="text-xs text-[#5C6470]">Checking unpaid bills...</p>
                ) : partyBills.length === 0 ? (
                  <p className="text-xs text-[#5C6470]">
                    No unpaid {inBook === 'gst' ? 'GST' : 'Memo'} bills — saves as On Account / Advance.
                  </p>
                ) : (
                  <div className="max-h-36 space-y-1.5 overflow-y-auto">
                    {partyBills.map((b) => (
                      <label
                        key={b.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedBillIds.includes(b.id)}
                            onChange={(e) =>
                              setSelectedBillIds((prev) =>
                                e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                              )
                            }
                            className="h-4 w-4 accent-[#C85A32]"
                          />
                          <span className="font-semibold text-[#111827]">
                            {b.doc_number || 'DOC'}
                          </span>
                        </span>
                        <span className="tabular-nums font-bold text-[#111827]">
                          Due {formatINR(Number(b.balance_due))}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {inMode === 'cash' && (
              <label className="flex items-center gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/60 px-3 py-2.5 text-xs font-medium text-[#78350F]">
                <input
                  type="checkbox"
                  checked={inPendingHandover}
                  onChange={(e) => setInPendingHandover(e.target.checked)}
                  className="h-4 w-4 accent-[#B45309]"
                />
                Salesman collected at site (wait for Owner cash handover)
              </label>
            )}

            {inMode !== 'cash' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">
                  UTR / UPI Ref / Cheque No. (Optional)
                </label>
                <input
                  value={inRef}
                  onChange={(e) => setInRef(e.target.value)}
                  placeholder="e.g. UTR 436128901234"
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C6470]">Note (Optional)</label>
              <input
                value={inNote}
                onChange={(e) => setInNote(e.target.value)}
                placeholder="e.g. Against Baner site delivery"
                className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#C85A32] py-3 text-sm font-bold text-white hover:bg-[#B24C27] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Receipt'}
            </button>
          </form>
        </div>
      )}

      {modal === 'money_out' && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitMoneyOut}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-[#E7E4DC] bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">Money Out / Expense</h2>
              <button type="button" onClick={() => setModal(null)} className="rounded-lg p-1 text-[#5C6470]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOutKind('expense')}
                className={`rounded-xl border py-2 text-xs font-semibold ${
                  outKind === 'expense'
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E7E4DC] text-[#5C6470]'
                }`}
              >
                Daily Shop Expense
              </button>
              <button
                type="button"
                onClick={() => setOutKind('payment')}
                className={`rounded-xl border py-2 text-xs font-semibold ${
                  outKind === 'payment'
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E7E4DC] text-[#5C6470]'
                }`}
              >
                Party / Comm. Payout
              </button>
            </div>
            {outKind === 'expense' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">Category</label>
                <select
                  value={outCategory}
                  onChange={(e) => setOutCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">Pay To</label>
                <select
                  value={outPartyId}
                  onChange={(e) => setOutPartyId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  <option value="">Select Supplier / Architect / Staff</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">Amount (₹) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  step="any"
                  inputMode="decimal"
                  value={outAmount}
                  onChange={(e) => setOutAmount(e.target.value)}
                  placeholder="350"
                  className="tabular-nums w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base font-bold sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">Paid From</label>
                <select
                  value={outAccountId}
                  onChange={(e) => setOutAccountId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C6470]">Mode</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['cash', 'upi', 'neft_rtgs', 'cheque'] as PaymentMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setOutMode(m)}
                    className={`rounded-lg border py-2 text-xs font-semibold ${
                      outMode === m
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-[#E7E4DC] text-[#5C6470]'
                    }`}
                  >
                    {MODE_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>
            <input
              value={outNote}
              onChange={(e) => setOutNote(e.target.value)}
              placeholder="Note (e.g. Tempo driver paid at gate)"
              className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#111827] py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting ? 'Saving...' : outKind === 'expense' ? 'Save Expense' : 'Save Payout'}
            </button>
          </form>
        </div>
      )}

      {modal === 'contra' && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitContra}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-[#E7E4DC] bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">Cash ↔ Bank Transfer (Contra)</h2>
              <button type="button" onClick={() => setModal(null)} className="rounded-lg p-1 text-[#5C6470]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">From Account</label>
                <select
                  value={contraFromId}
                  onChange={(e) => setContraFromId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C6470]">To Account</label>
                <select
                  value={contraToId}
                  onChange={(e) => setContraToId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <input
              required
              type="number"
              min="1"
              step="any"
              inputMode="decimal"
              value={contraAmount}
              onChange={(e) => setContraAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="tabular-nums w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base font-bold sm:text-sm"
            />
            <input
              value={contraNote}
              onChange={(e) => setContraNote(e.target.value)}
              placeholder="Note"
              className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#111827] py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting ? 'Transferring...' : 'Confirm Transfer'}
            </button>
          </form>
        </div>
      )}

      {modal === 'close_galla' && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitCloseGalla}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-[#E7E4DC] bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">Evening Cash Drawer Closing</h2>
              <button type="button" onClick={() => setModal(null)} className="rounded-lg p-1 text-[#5C6470]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] p-3.5 text-sm">
              <span className="text-[#5C6470]">Expected Cash</span>
              <span className="tabular-nums text-lg font-bold text-[#111827]">
                {formatINR(expectedClosing)}
              </span>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C6470]">
                Actual Counted Cash in Drawer (₹)
              </label>
              <input
                required
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="tabular-nums w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base font-bold sm:text-sm"
              />
            </div>
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                Math.abs(liveVariance) < 0.01
                  ? 'bg-[#EAF8F2] text-[#0D7A52]'
                  : liveVariance < 0
                    ? 'bg-[#FEE2E2] text-[#B91C1C]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {Math.abs(liveVariance) < 0.01
                ? '✓ Exact Match (₹0 difference)'
                : liveVariance < 0
                  ? `Cash Short by ${formatINR(Math.abs(liveVariance))}`
                  : `Cash Excess by ${formatINR(liveVariance)}`}
            </div>
            <input
              value={gallaNote}
              onChange={(e) => setGallaNote(e.target.value)}
              placeholder="Optional note (e.g. ₹200 coins kept aside)"
              className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#111827] py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting ? 'Closing...' : 'Save Today’s Galla Closing'}
            </button>
          </form>
        </div>
      )}

      {modal === 'add_bank' && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitAddBank}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-t-3xl border border-[#E7E4DC] bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">Add Bank / UPI Account</h2>
              <button type="button" onClick={() => setModal(null)} className="rounded-lg p-1 text-[#5C6470]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['bank', 'upi', 'cash'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBankAccType(t)}
                  className={`rounded-lg border py-2 text-xs font-semibold uppercase ${
                    bankAccType === t
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-[#E7E4DC] text-[#5C6470]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              required
              value={bankAccName}
              onChange={(e) => setBankAccName(e.target.value)}
              placeholder="Display Name (e.g. HDFC Current A/c)"
              className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
            />
            {bankAccType === 'bank' && (
              <>
                <input
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Bank Name (e.g. HDFC Bank)"
                  className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    value={bankNumber}
                    onChange={(e) => setBankNumber(e.target.value)}
                    placeholder="Account Number"
                    className="tabular-nums w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
                  />
                  <input
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="IFSC Code"
                    className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base uppercase sm:text-sm"
                  />
                </div>
              </>
            )}
            <input
              value={bankUpi}
              onChange={(e) => setBankUpi(e.target.value)}
              placeholder="UPI ID (optional, e.g. shop@hdfcbank)"
              className="w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
            />
            <input
              type="number"
              step="any"
              value={bankOpening}
              onChange={(e) => setBankOpening(e.target.value)}
              placeholder="Opening Balance (₹)"
              className="tabular-nums w-full rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-base sm:text-sm"
            />
            {bankAccType !== 'cash' && (
              <label className="flex items-center gap-2 text-xs font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={bankDefaultPrint}
                  onChange={(e) => setBankDefaultPrint(e.target.checked)}
                  className="h-4 w-4 accent-[#C85A32]"
                />
                Print these bank details on GST Tax Invoices
              </label>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#111827] py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Account'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
