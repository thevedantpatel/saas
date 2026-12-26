-- ============================================================================
-- CounterSlate MASTER MIGRATION: Phase 2A -> Phase 4 (Single Paste Script)
-- Safe & fully idempotent — safe even if 004 was already executed.
-- ============================================================================


-- >>>>>> BEGIN supabase/migrations/004_phase2a_money_galla_gstin.sql <<<<<<
-- ============================================================================
-- CounterSlate Phase 2A — Money, Banks, Cash Drawer (Galla), Vouchers & GSTIN
-- Run in Supabase SQL Editor (safe & idempotent — can be re-run anytime)
-- ============================================================================

-- 1. Extend existing parties & documents tables
ALTER TABLE parties
  ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credit_days INT NOT NULL DEFAULT 15;

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS book_type TEXT NOT NULL DEFAULT 'gst',
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_documents_book_type'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT chk_documents_book_type CHECK (book_type IN ('gst','memo'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_documents_payment_status'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT chk_documents_payment_status CHECK (payment_status IN ('unpaid','partial','paid','na'));
  END IF;
END $$;

-- Backfill existing challans as Memo book so Dual-Book switcher starts clean
UPDATE documents SET book_type = 'memo' WHERE doc_type = 'challan' AND book_type = 'gst';

-- 2. Helper: Indian Financial Year code in IST (e.g. '26-27')
CREATE OR REPLACE FUNCTION indian_fy_code(p_date DATE DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::DATE)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_yr INT := EXTRACT(YEAR FROM p_date)::INT;
  v_mo INT := EXTRACT(MONTH FROM p_date)::INT;
BEGIN
  IF v_mo >= 4 THEN
    RETURN lpad((v_yr % 100)::TEXT, 2, '0') || '-' || lpad(((v_yr + 1) % 100)::TEXT, 2, '0');
  ELSE
    RETURN lpad(((v_yr - 1) % 100)::TEXT, 2, '0') || '-' || lpad((v_yr % 100)::TEXT, 2, '0');
  END IF;
END;
$$;

-- 3. Bank, UPI & Cash Counter Accounts
CREATE TABLE IF NOT EXISTS bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('cash','bank','upi')),
  bank_name TEXT,
  account_number TEXT,
  ifsc_code TEXT,
  upi_id TEXT,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_default_print BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed a Cash Counter (Galla) account for every existing tenant that lacks one
INSERT INTO bank_accounts (client_id, account_name, account_type, opening_balance, current_balance, is_default_print, is_active)
SELECT c.id, 'Cash Counter (Galla)', 'cash', 0, 0, false, true
FROM clients c
WHERE NOT EXISTS (
  SELECT 1 FROM bank_accounts b WHERE b.client_id = c.id AND b.account_type = 'cash'
);

-- 4. FY-Scoped Voucher Sequences (RCP/26-27/0001, PAY/26-27/0001, EXP, CTR)
CREATE TABLE IF NOT EXISTS voucher_sequences (
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  fy_code TEXT NOT NULL,
  voucher_type TEXT NOT NULL CHECK (voucher_type IN ('receipt','payment','expense','contra')),
  next_seq BIGINT NOT NULL DEFAULT 1 CHECK (next_seq >= 1),
  PRIMARY KEY (client_id, fy_code, voucher_type)
);

-- 5. Vouchers (Receipts, Payments, Daily Shop Expenses & Cash<->Bank Contra)
CREATE TABLE IF NOT EXISTS vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  voucher_number TEXT NOT NULL,
  voucher_type TEXT NOT NULL CHECK (voucher_type IN ('receipt','payment','expense','contra')),
  book_type TEXT NOT NULL DEFAULT 'gst' CHECK (book_type IN ('gst','memo')),
  voucher_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::DATE,
  party_id UUID REFERENCES parties(id),
  bank_account_id UUID NOT NULL REFERENCES bank_accounts(id),
  contra_to_account_id UUID REFERENCES bank_accounts(id),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash','upi','neft_rtgs','cheque','card')),
  reference_no TEXT,
  expense_category TEXT,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('approved','pending_handover','rejected','cancelled')),
  handover_confirmed_by UUID REFERENCES staff_users(id),
  handover_confirmed_at TIMESTAMPTZ,
  narration TEXT,
  idempotency_key UUID NOT NULL,
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, idempotency_key)
);

-- 6. Bill-Wise Knock-Off Allocations
CREATE TABLE IF NOT EXISTS bill_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  voucher_id UUID NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  allocated_amount NUMERIC(14,2) NOT NULL CHECK (allocated_amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Daily Cash Drawer (Galla) Closing Snapshots
CREATE TABLE IF NOT EXISTS galla_closings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  closing_date DATE NOT NULL,
  cash_account_id UUID NOT NULL REFERENCES bank_accounts(id),
  opening_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  cash_in NUMERIC(14,2) NOT NULL DEFAULT 0,
  cash_out_expenses NUMERIC(14,2) NOT NULL DEFAULT 0,
  cash_out_payments NUMERIC(14,2) NOT NULL DEFAULT 0,
  cash_to_bank_contra NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_closing NUMERIC(14,2) NOT NULL DEFAULT 0,
  counted_closing NUMERIC(14,2) NOT NULL DEFAULT 0,
  variance NUMERIC(14,2) NOT NULL DEFAULT 0,
  note TEXT,
  closed_by UUID REFERENCES staff_users(id),
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, closing_date, cash_account_id)
);

-- 8. 30-Day Cached GSTIN Master Data
CREATE TABLE IF NOT EXISTS gstin_cache (
  gstin CHAR(15) PRIMARY KEY,
  legal_name TEXT,
  trade_name TEXT,
  status TEXT,
  taxpayer_type TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  state_code CHAR(2),
  pincode TEXT,
  raw_json JSONB,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_bank_accounts_client ON bank_accounts(client_id, is_active);
CREATE INDEX IF NOT EXISTS idx_vouchers_client_date ON vouchers(client_id, voucher_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vouchers_client_book ON vouchers(client_id, book_type, voucher_date DESC);
CREATE INDEX IF NOT EXISTS idx_vouchers_handover ON vouchers(client_id) WHERE approval_status = 'pending_handover';
CREATE INDEX IF NOT EXISTS idx_bill_alloc_voucher ON bill_allocations(voucher_id);
CREATE INDEX IF NOT EXISTS idx_bill_alloc_doc ON bill_allocations(document_id);
CREATE INDEX IF NOT EXISTS idx_galla_closings_lookup ON galla_closings(client_id, closing_date DESC);
CREATE INDEX IF NOT EXISTS idx_documents_receivables ON documents(client_id, book_type, payment_status) WHERE status = 'approved';

-- 10. Row-Level Security
ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE voucher_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE galla_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE gstin_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_bank_accounts ON bank_accounts;
CREATE POLICY tenant_bank_accounts ON bank_accounts FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_voucher_sequences ON voucher_sequences;
CREATE POLICY tenant_voucher_sequences ON voucher_sequences FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_vouchers ON vouchers;
CREATE POLICY tenant_vouchers ON vouchers FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_bill_allocations ON bill_allocations;
CREATE POLICY tenant_bill_allocations ON bill_allocations FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_galla_closings ON galla_closings;
CREATE POLICY tenant_galla_closings ON galla_closings FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS gstin_cache_read ON gstin_cache;
CREATE POLICY gstin_cache_read ON gstin_cache FOR SELECT TO authenticated USING (true);

-- 11. Atomic RPC #1: record_voucher_atomic
CREATE OR REPLACE FUNCTION record_voucher_atomic(
  p_client_id UUID,
  p_voucher_type TEXT,
  p_book_type TEXT,
  p_voucher_date DATE,
  p_party_id UUID,
  p_bank_account_id UUID,
  p_contra_to_account_id UUID,
  p_payment_mode TEXT,
  p_reference_no TEXT,
  p_expense_category TEXT,
  p_amount NUMERIC(14,2),
  p_narration TEXT,
  p_idempotency_key UUID,
  p_created_by UUID,
  p_pending_handover BOOLEAN DEFAULT false,
  p_allocations JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing RECORD;
  v_fy TEXT;
  v_prefix TEXT;
  v_seq BIGINT;
  v_voucher_number TEXT;
  v_voucher_id UUID;
  v_status TEXT;
  v_alloc JSONB;
  v_doc_id UUID;
  v_alloc_amt NUMERIC(14,2);
  v_doc RECORD;
  v_new_paid NUMERIC(14,2);
  v_first_id UUID;
  v_second_id UUID;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Voucher amount must be greater than zero';
  END IF;

  -- Idempotency check
  SELECT * INTO v_existing
  FROM vouchers
  WHERE client_id = p_client_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'voucher_id', v_existing.id,
      'voucher_number', v_existing.voucher_number,
      'approval_status', v_existing.approval_status
    );
  END IF;

  IF p_voucher_type = 'contra' THEN
    IF p_contra_to_account_id IS NULL OR p_contra_to_account_id = p_bank_account_id THEN
      RAISE EXCEPTION 'Contra transfer requires two different accounts';
    END IF;
  END IF;

  -- Verify primary account belongs to tenant
  PERFORM 1 FROM bank_accounts WHERE id = p_bank_account_id AND client_id = p_client_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bank or Cash account not found';
  END IF;

  v_fy := indian_fy_code(COALESCE(p_voucher_date, (now() AT TIME ZONE 'Asia/Kolkata')::DATE));
  v_prefix := CASE p_voucher_type
    WHEN 'receipt' THEN 'RCP'
    WHEN 'payment' THEN 'PAY'
    WHEN 'expense' THEN 'EXP'
    WHEN 'contra' THEN 'CTR'
    ELSE 'VCH'
  END;

  INSERT INTO voucher_sequences (client_id, fy_code, voucher_type, next_seq)
  VALUES (p_client_id, v_fy, p_voucher_type, 1)
  ON CONFLICT (client_id, fy_code, voucher_type) DO NOTHING;

  SELECT next_seq INTO v_seq
  FROM voucher_sequences
  WHERE client_id = p_client_id AND fy_code = v_fy AND voucher_type = p_voucher_type
  FOR UPDATE;

  UPDATE voucher_sequences
  SET next_seq = v_seq + 1
  WHERE client_id = p_client_id AND fy_code = v_fy AND voucher_type = p_voucher_type;

  v_voucher_number := v_prefix || '/' || v_fy || '/' || lpad(v_seq::TEXT, 4, '0');
  v_status := CASE WHEN p_pending_handover AND p_voucher_type = 'receipt' THEN 'pending_handover' ELSE 'approved' END;

  INSERT INTO vouchers (
    client_id, voucher_number, voucher_type, book_type, voucher_date,
    party_id, bank_account_id, contra_to_account_id, payment_mode,
    reference_no, expense_category, amount, approval_status,
    narration, idempotency_key, created_by
  ) VALUES (
    p_client_id, v_voucher_number, p_voucher_type, COALESCE(p_book_type, 'gst'),
    COALESCE(p_voucher_date, (now() AT TIME ZONE 'Asia/Kolkata')::DATE),
    p_party_id, p_bank_account_id, p_contra_to_account_id, p_payment_mode,
    p_reference_no, p_expense_category, p_amount, v_status,
    p_narration, p_idempotency_key, p_created_by
  )
  RETURNING id INTO v_voucher_id;

  -- Pending salesman cash handover does NOT affect Galla balance or bills yet
  IF v_status = 'pending_handover' THEN
    RETURN jsonb_build_object(
      'status', 'created',
      'voucher_id', v_voucher_id,
      'voucher_number', v_voucher_number,
      'approval_status', v_status
    );
  END IF;

  -- Update account balance(s) with deterministic lock ordering
  IF p_voucher_type = 'contra' THEN
    PERFORM 1 FROM bank_accounts WHERE id = p_contra_to_account_id AND client_id = p_client_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Destination account not found';
    END IF;
    v_first_id := LEAST(p_bank_account_id, p_contra_to_account_id);
    v_second_id := GREATEST(p_bank_account_id, p_contra_to_account_id);
    PERFORM id FROM bank_accounts WHERE id IN (v_first_id, v_second_id) ORDER BY id FOR UPDATE;

    UPDATE bank_accounts SET current_balance = current_balance - p_amount WHERE id = p_bank_account_id;
    UPDATE bank_accounts SET current_balance = current_balance + p_amount WHERE id = p_contra_to_account_id;
  ELSIF p_voucher_type = 'receipt' THEN
    PERFORM id FROM bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
    UPDATE bank_accounts SET current_balance = current_balance + p_amount WHERE id = p_bank_account_id;
  ELSE
    PERFORM id FROM bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
    UPDATE bank_accounts SET current_balance = current_balance - p_amount WHERE id = p_bank_account_id;
  END IF;

  -- Apply explicit bill-wise knock-off allocations (for receipts)
  IF p_voucher_type = 'receipt' AND jsonb_typeof(p_allocations) = 'array' THEN
    FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations)
    LOOP
      v_doc_id := (v_alloc->>'document_id')::UUID;
      v_alloc_amt := (v_alloc->>'amount')::NUMERIC(14,2);
      IF v_doc_id IS NULL OR v_alloc_amt IS NULL OR v_alloc_amt <= 0 THEN
        CONTINUE;
      END IF;

      SELECT * INTO v_doc
      FROM documents
      WHERE id = v_doc_id AND client_id = p_client_id
      FOR UPDATE;

      IF FOUND THEN
        INSERT INTO bill_allocations (client_id, voucher_id, document_id, allocated_amount)
        VALUES (p_client_id, v_voucher_id, v_doc_id, v_alloc_amt);

        v_new_paid := LEAST(v_doc.total_amount, COALESCE(v_doc.paid_amount, 0) + v_alloc_amt);
        UPDATE documents
        SET paid_amount = v_new_paid,
            payment_status = CASE
              WHEN v_new_paid >= COALESCE(v_doc.total_amount, 0) - 0.01 THEN 'paid'
              WHEN v_new_paid > 0 THEN 'partial'
              ELSE 'unpaid'
            END
        WHERE id = v_doc_id;
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'status', 'created',
    'voucher_id', v_voucher_id,
    'voucher_number', v_voucher_number,
    'approval_status', v_status
  );
END;
$$;

-- 12. Atomic RPC #2: confirm_cash_handover_atomic
CREATE OR REPLACE FUNCTION confirm_cash_handover_atomic(
  p_client_id UUID,
  p_voucher_id UUID,
  p_owner_staff_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_vch RECORD;
  v_remaining NUMERIC(14,2);
  v_doc RECORD;
  v_due NUMERIC(14,2);
  v_take NUMERIC(14,2);
  v_new_paid NUMERIC(14,2);
BEGIN
  SELECT * INTO v_vch
  FROM vouchers
  WHERE id = p_voucher_id AND client_id = p_client_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voucher not found';
  END IF;

  IF v_vch.approval_status = 'approved' THEN
    RETURN jsonb_build_object('status', 'already_approved', 'voucher_id', v_vch.id);
  END IF;

  IF v_vch.approval_status <> 'pending_handover' THEN
    RAISE EXCEPTION 'Voucher cannot be confirmed from status %', v_vch.approval_status;
  END IF;

  UPDATE vouchers
  SET approval_status = 'approved',
      handover_confirmed_by = p_owner_staff_id,
      handover_confirmed_at = now()
  WHERE id = v_vch.id;

  PERFORM id FROM bank_accounts WHERE id = v_vch.bank_account_id FOR UPDATE;
  UPDATE bank_accounts
  SET current_balance = current_balance + v_vch.amount
  WHERE id = v_vch.bank_account_id;

  -- Auto-FIFO allocate against oldest unpaid bills matching book_type
  IF v_vch.party_id IS NOT NULL THEN
    v_remaining := v_vch.amount;
    FOR v_doc IN
      SELECT * FROM documents
      WHERE client_id = p_client_id
        AND party_id = v_vch.party_id
        AND book_type = v_vch.book_type
        AND status = 'approved'
        AND doc_type IN ('invoice','challan')
        AND COALESCE(total_amount, 0) > COALESCE(paid_amount, 0) + 0.01
      ORDER BY created_at ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remaining <= 0.01;
      v_due := COALESCE(v_doc.total_amount, 0) - COALESCE(v_doc.paid_amount, 0);
      v_take := LEAST(v_remaining, v_due);

      INSERT INTO bill_allocations (client_id, voucher_id, document_id, allocated_amount)
      VALUES (p_client_id, v_vch.id, v_doc.id, v_take);

      v_new_paid := COALESCE(v_doc.paid_amount, 0) + v_take;
      UPDATE documents
      SET paid_amount = v_new_paid,
          payment_status = CASE
            WHEN v_new_paid >= COALESCE(v_doc.total_amount, 0) - 0.01 THEN 'paid'
            ELSE 'partial'
          END
      WHERE id = v_doc.id;

      v_remaining := v_remaining - v_take;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'status', 'approved',
    'voucher_id', v_vch.id,
    'voucher_number', v_vch.voucher_number
  );
END;
$$;
-- >>>>>> END supabase/migrations/004_phase2a_money_galla_gstin.sql <<<<<<


-- >>>>>> BEGIN supabase/migrations/005_phase2b_khata_quotes_clubbing.sql <<<<<<
-- ============================================================================
-- CounterSlate Phase 2B — Dual-Book Khata, Quotations & Club/Partial DC->Bill
-- Run in Supabase SQL Editor (safe & idempotent — can be re-run anytime)
-- Requires: 004_phase2a_money_galla_gstin.sql
-- ============================================================================

-- 1. Extend documents & document_items for partial/full DC -> GST Invoice conversion
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS conversion_status TEXT NOT NULL DEFAULT 'none';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_documents_conversion_status'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT chk_documents_conversion_status CHECK (conversion_status IN ('none','partial','full'));
  END IF;
END $$;

ALTER TABLE document_items
  ADD COLUMN IF NOT EXISTS converted_qty NUMERIC(14,3) NOT NULL DEFAULT 0;

-- 2. Dual-Book Party Ledger Entries (Chronological Debit/Credit audit trail)
CREATE TABLE IF NOT EXISTS party_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  book_type TEXT NOT NULL CHECK (book_type IN ('gst','memo')),
  entry_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::DATE,
  ref_type TEXT NOT NULL,
  ref_id UUID,
  ref_number TEXT,
  debit NUMERIC(14,2) NOT NULL DEFAULT 0,
  credit NUMERIC(14,2) NOT NULL DEFAULT 0,
  narration TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. DC -> GST Invoice Link Table (Zero Double-Counting + Partial tracking)
CREATE TABLE IF NOT EXISTS dc_invoice_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  dc_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  invoice_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  dc_item_id UUID REFERENCES document_items(id) ON DELETE SET NULL,
  converted_qty NUMERIC(14,3) NOT NULL CHECK (converted_qty > 0),
  converted_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Quotations & Quotation Items
CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  quote_number TEXT NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  site_name TEXT,
  quote_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::DATE,
  valid_until DATE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','converted','expired')),
  subtotal_taxable NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cgst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_sgst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_igst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_gst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  converted_document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  client_item_id UUID REFERENCES client_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  hsn_code TEXT,
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  uom TEXT NOT NULL DEFAULT 'Nos',
  unit_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- 5. Indexes
CREATE INDEX IF NOT EXISTS idx_party_ledger_lookup ON party_ledger_entries(client_id, party_id, book_type, entry_date, created_at);
CREATE INDEX IF NOT EXISTS idx_dc_links_dc ON dc_invoice_links(client_id, dc_document_id);
CREATE INDEX IF NOT EXISTS idx_dc_links_inv ON dc_invoice_links(client_id, invoice_document_id);
CREATE INDEX IF NOT EXISTS idx_quotations_client ON quotations(client_id, quote_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotation_items_qid ON quotation_items(quotation_id);

-- 6. RLS Policies
ALTER TABLE party_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE dc_invoice_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotation_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_party_ledger ON party_ledger_entries;
CREATE POLICY tenant_party_ledger ON party_ledger_entries FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_dc_links ON dc_invoice_links;
CREATE POLICY tenant_dc_links ON dc_invoice_links FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_quotations ON quotations;
CREATE POLICY tenant_quotations ON quotations FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_quotation_items ON quotation_items;
CREATE POLICY tenant_quotation_items ON quotation_items FOR ALL USING (client_id = current_client_id());

-- 7. Atomic RPC: Club or Partially Convert DCs -> 1 GST Tax Invoice
-- Zero double-counting: credits Memo ledger for converted value & debits GST ledger for invoice total
CREATE OR REPLACE FUNCTION club_or_convert_dcs_to_invoice_atomic(
  p_client_id UUID,
  p_party_id UUID,
  p_dc_items JSONB,
  p_invoice_date DATE,
  p_notes TEXT,
  p_created_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_client RECORD;
  v_party RECORD;
  v_is_interstate BOOLEAN := false;
  v_entry JSONB;
  v_dc_item_id UUID;
  v_req_qty NUMERIC(14,3);
  v_di RECORD;
  v_dc RECORD;
  v_item RECORD;
  v_pending_qty NUMERIC(14,3);
  v_unit_rate NUMERIC(14,2);
  v_taxable NUMERIC(14,2);
  v_gst_rate NUMERIC(5,2);
  v_cgst NUMERIC(14,2);
  v_sgst NUMERIC(14,2);
  v_igst NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_memo_credit NUMERIC(14,2);
  v_sub_taxable NUMERIC(14,2) := 0;
  v_tot_cgst NUMERIC(14,2) := 0;
  v_tot_sgst NUMERIC(14,2) := 0;
  v_tot_igst NUMERIC(14,2) := 0;
  v_tot_amount NUMERIC(14,2) := 0;
  v_inv_id UUID;
  v_inv_num TEXT;
  v_fy TEXT;
  v_prefix TEXT := 'INV';
  v_seq BIGINT;
  v_dc_ids UUID[] := ARRAY[]::UUID[];
  v_dc_id UUID;
  v_all_converted BOOLEAN;
  v_any_converted BOOLEAN;
  v_credit_days INT := 15;
  v_inv_date DATE := COALESCE(p_invoice_date, (now() AT TIME ZONE 'Asia/Kolkata')::DATE);
BEGIN
  IF jsonb_typeof(p_dc_items) <> 'array' OR jsonb_array_length(p_dc_items) = 0 THEN
    RAISE EXCEPTION 'Select at least one DC line item to convert';
  END IF;

  SELECT * INTO v_client FROM clients WHERE id = p_client_id;
  SELECT * INTO v_party FROM parties WHERE id = p_party_id AND client_id = p_client_id;
  IF v_client.id IS NULL OR v_party.id IS NULL THEN
    RAISE EXCEPTION 'Client or Party not found';
  END IF;

  v_credit_days := COALESCE(v_party.credit_days, 15);
  v_is_interstate := (
    COALESCE(trim(v_party.state), '') <> '' AND
    COALESCE(trim(v_client.state), '') <> '' AND
    lower(trim(v_party.state)) <> lower(trim(v_client.state))
  );

  v_fy := indian_fy_code(v_inv_date);
  IF v_client.template_settings IS NOT NULL AND COALESCE(v_client.template_settings->>'invoice_prefix', '') <> '' THEN
    v_prefix := v_client.template_settings->>'invoice_prefix';
  END IF;

  SELECT count(*) + 1 INTO v_seq
  FROM documents
  WHERE client_id = p_client_id AND doc_type = 'invoice' AND status = 'approved';

  v_inv_num := v_prefix || '/' || v_fy || '/' || lpad(v_seq::TEXT, 4, '0');

  -- Create shell GST invoice
  INSERT INTO documents (
    client_id, doc_number, doc_type, book_type, status, party_id,
    idempotency_key, subtotal_taxable, total_cgst, total_sgst, total_igst,
    total_amount, due_date, paid_amount, payment_status, return_note, created_by
  ) VALUES (
    p_client_id, v_inv_num, 'invoice', 'gst', 'approved', p_party_id,
    gen_random_uuid(), 0, 0, 0, 0, 0, v_inv_date + v_credit_days, 0, 'unpaid',
    NULLIF(trim(COALESCE(p_notes, '')), ''), p_created_by
  )
  RETURNING id INTO v_inv_id;

  -- Process each DC line atomically
  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_dc_items)
  LOOP
    v_dc_item_id := (v_entry->>'dc_item_id')::UUID;
    v_req_qty := COALESCE((v_entry->>'qty')::NUMERIC(14,3), 0);

    IF v_dc_item_id IS NULL OR v_req_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid DC item or quantity';
    END IF;

    SELECT * INTO v_di
    FROM document_items
    WHERE id = v_dc_item_id AND client_id = p_client_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'DC line item not found: %', v_dc_item_id;
    END IF;

    SELECT * INTO v_dc
    FROM documents
    WHERE id = v_di.document_id AND client_id = p_client_id
    FOR UPDATE;

    IF v_dc.doc_type <> 'challan' OR v_dc.status <> 'approved' THEN
      RAISE EXCEPTION 'Only approved Delivery Challans can be converted';
    END IF;

    IF v_dc.party_id <> p_party_id THEN
      RAISE EXCEPTION 'All clubbed DCs must belong to the same party';
    END IF;

    v_pending_qty := COALESCE(v_di.qty, 0) - COALESCE(v_di.converted_qty, 0);
    IF v_req_qty > v_pending_qty + 0.001 THEN
      RAISE EXCEPTION 'Requested qty % exceeds pending qty % on DC %', v_req_qty, v_pending_qty, v_dc.doc_number;
    END IF;

    SELECT * INTO v_item FROM client_items WHERE id = v_di.item_id;
    v_unit_rate := COALESCE(NULLIF((v_entry->>'unit_rate')::NUMERIC(14,2), 0), COALESCE(v_di.unit_rate, 0));
    IF v_unit_rate <= 0 AND v_item.mrp IS NOT NULL THEN
      v_unit_rate := v_item.mrp;
    END IF;

    v_taxable := round(v_req_qty * v_unit_rate, 2);
    v_gst_rate := COALESCE(v_di.gst_rate, COALESCE(v_item.gst_rate, 18));
    IF v_is_interstate THEN
      v_cgst := 0;
      v_sgst := 0;
      v_igst := round(v_taxable * v_gst_rate / 100, 2);
    ELSE
      v_cgst := round(v_taxable * (v_gst_rate / 2) / 100, 2);
      v_sgst := round(v_taxable * (v_gst_rate / 2) / 100, 2);
      v_igst := 0;
    END IF;
    v_line_total := v_taxable + v_cgst + v_sgst + v_igst;

    INSERT INTO document_items (
      client_id, document_id, item_id, batch_id, shade_code, qty, uom,
      mrp, discount_pct, unit_rate, taxable_value, gst_rate,
      cgst_amount, sgst_amount, igst_amount, line_total
    ) VALUES (
      p_client_id, v_inv_id, v_di.item_id, v_di.batch_id, v_di.shade_code, v_req_qty, v_di.uom,
      COALESCE(v_di.mrp, v_unit_rate), COALESCE(v_di.discount_pct, 0), v_unit_rate, v_taxable, v_gst_rate,
      v_cgst, v_sgst, v_igst, v_line_total
    );

    -- Original Memo value attributable to this converted portion (proportional to DC line_total)
    IF COALESCE(v_di.qty, 0) > 0 THEN
      v_memo_credit := round((COALESCE(v_di.line_total, 0) / v_di.qty) * v_req_qty, 2);
    ELSE
      v_memo_credit := 0;
    END IF;

    INSERT INTO dc_invoice_links (
      client_id, dc_document_id, invoice_document_id, dc_item_id, converted_qty, converted_amount
    ) VALUES (
      p_client_id, v_dc.id, v_inv_id, v_di.id, v_req_qty, v_memo_credit
    );

    UPDATE document_items
    SET converted_qty = COALESCE(converted_qty, 0) + v_req_qty
    WHERE id = v_di.id;

    -- Offset Memo ledger so Combined Khata never double-counts
    IF v_memo_credit > 0 THEN
      INSERT INTO party_ledger_entries (
        client_id, party_id, book_type, entry_date, ref_type, ref_id, ref_number,
        debit, credit, narration
      ) VALUES (
        p_client_id, p_party_id, 'memo', v_inv_date, 'dc_converted', v_inv_id, v_inv_num,
        0, v_memo_credit, 'Converted DC ' || COALESCE(v_dc.doc_number, '') || ' to GST Invoice ' || v_inv_num
      );
    END IF;

    v_sub_taxable := v_sub_taxable + v_taxable;
    v_tot_cgst := v_tot_cgst + v_cgst;
    v_tot_sgst := v_tot_sgst + v_sgst;
    v_tot_igst := v_tot_igst + v_igst;
    v_tot_amount := v_tot_amount + v_line_total;

    IF NOT (v_dc.id = ANY(v_dc_ids)) THEN
      v_dc_ids := array_append(v_dc_ids, v_dc.id);
    END IF;
  END LOOP;

  -- Update invoice totals
  UPDATE documents
  SET subtotal_taxable = v_sub_taxable,
      total_cgst = v_tot_cgst,
      total_sgst = v_tot_sgst,
      total_igst = v_tot_igst,
      total_amount = v_tot_amount
  WHERE id = v_inv_id;

  -- Debit GST ledger once for the full GST invoice amount
  INSERT INTO party_ledger_entries (
    client_id, party_id, book_type, entry_date, ref_type, ref_id, ref_number,
    debit, credit, narration
  ) VALUES (
    p_client_id, p_party_id, 'gst', v_inv_date, 'invoice', v_inv_id, v_inv_num,
    v_tot_amount, 0, 'Clubbed/Converted GST Invoice ' || v_inv_num
  );

  -- Update conversion_status on each source DC
  FOREACH v_dc_id IN ARRAY v_dc_ids
  LOOP
    SELECT
      bool_and(COALESCE(converted_qty, 0) >= COALESCE(qty, 0) - 0.001),
      bool_or(COALESCE(converted_qty, 0) > 0.001)
    INTO v_all_converted, v_any_converted
    FROM document_items
    WHERE document_id = v_dc_id;

    UPDATE documents
    SET conversion_status = CASE
      WHEN v_all_converted THEN 'full'
      WHEN v_any_converted THEN 'partial'
      ELSE 'none'
    END
    WHERE id = v_dc_id;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'invoice_id', v_inv_id,
    'invoice_number', v_inv_num,
    'total_amount', v_tot_amount,
    'source_dc_count', array_length(v_dc_ids, 1)
  );
END;
$$;

-- 8. Atomic RPC: Convert Quotation -> Draft Order (Challan or Invoice)
CREATE OR REPLACE FUNCTION convert_quotation_to_draft_atomic(
  p_client_id UUID,
  p_quotation_id UUID,
  p_target_doc_type TEXT,
  p_created_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_q RECORD;
  v_qi RECORD;
  v_doc_id UUID;
  v_book_type TEXT;
  v_taxable NUMERIC(14,2);
  v_cgst NUMERIC(14,2);
  v_sgst NUMERIC(14,2);
BEGIN
  IF p_target_doc_type NOT IN ('challan','invoice') THEN
    RAISE EXCEPTION 'Target document type must be challan or invoice';
  END IF;

  SELECT * INTO v_q
  FROM quotations
  WHERE id = p_quotation_id AND client_id = p_client_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quotation not found';
  END IF;

  IF v_q.status = 'converted' AND v_q.converted_document_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already_converted', true, 'document_id', v_q.converted_document_id);
  END IF;

  v_book_type := CASE WHEN p_target_doc_type = 'challan' THEN 'memo' ELSE 'gst' END;

  INSERT INTO documents (
    client_id, doc_type, book_type, status, party_id, idempotency_key,
    subtotal_taxable, total_cgst, total_sgst, total_igst, total_amount,
    return_note, created_by
  ) VALUES (
    p_client_id, p_target_doc_type, v_book_type, 'draft', v_q.party_id, gen_random_uuid(),
    v_q.subtotal_taxable, v_q.total_cgst, v_q.total_sgst, v_q.total_igst, v_q.total_amount,
    'From Quote ' || v_q.quote_number || COALESCE(' - ' || v_q.notes, ''), p_created_by
  )
  RETURNING id INTO v_doc_id;

  FOR v_qi IN SELECT * FROM quotation_items WHERE quotation_id = v_q.id
  LOOP
    IF v_qi.client_item_id IS NULL THEN
      CONTINUE;
    END IF;
    v_taxable := round(v_qi.quantity * v_qi.unit_rate * (1 - COALESCE(v_qi.discount_pct, 0) / 100), 2);
    v_cgst := round(v_taxable * (COALESCE(v_qi.gst_rate, 18) / 2) / 100, 2);
    v_sgst := v_cgst;

    INSERT INTO document_items (
      client_id, document_id, item_id, qty, uom, mrp, discount_pct,
      unit_rate, taxable_value, gst_rate, cgst_amount, sgst_amount, igst_amount, line_total
    ) VALUES (
      p_client_id, v_doc_id, v_qi.client_item_id, v_qi.quantity, v_qi.uom,
      v_qi.unit_rate, COALESCE(v_qi.discount_pct, 0),
      round(v_qi.unit_rate * (1 - COALESCE(v_qi.discount_pct, 0) / 100), 2),
      v_taxable, COALESCE(v_qi.gst_rate, 18), v_cgst, v_sgst, 0, v_taxable + v_cgst + v_sgst
    );
  END LOOP;

  UPDATE quotations
  SET status = 'converted', converted_document_id = v_doc_id
  WHERE id = v_q.id;

  RETURN jsonb_build_object('ok', true, 'document_id', v_doc_id, 'doc_type', p_target_doc_type);
END;
$$;
-- >>>>>> END supabase/migrations/005_phase2b_khata_quotes_clubbing.sql <<<<<<


-- >>>>>> BEGIN supabase/migrations/006_phase2c_party360_sites_notes.sql <<<<<<
-- ============================================================================
-- CounterSlate Phase 2C — Living 360° Party Card, Sites, Notes & Referrals
-- Run in Supabase SQL Editor (safe & idempotent — can be re-run anytime)
-- Requires: 005_phase2b_khata_quotes_clubbing.sql
-- ============================================================================

-- 1. Extend parties for referral graph & CRM stage tracking
ALTER TABLE parties
  ADD COLUMN IF NOT EXISTS referred_by_party_id UUID REFERENCES parties(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS crm_stage TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS last_order_at TIMESTAMPTZ;

-- 2. Party Sites / Projects (multi-site builders & interior contractors)
CREATE TABLE IF NOT EXISTS party_sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  site_name TEXT NOT NULL,
  address TEXT,
  contact_name TEXT,
  contact_phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Party Notes & Follow-Up Memos (Typed or 5s Voice Memo transcript)
CREATE TABLE IF NOT EXISTS party_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  note_text TEXT NOT NULL,
  follow_up_date DATE,
  source TEXT NOT NULL DEFAULT 'typed' CHECK (source IN ('typed','voice_memo')),
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Link documents optionally to a specific site
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES party_sites(id) ON DELETE SET NULL;

-- 5. Indexes & RLS
CREATE INDEX IF NOT EXISTS idx_party_sites_party ON party_sites(client_id, party_id, is_active);
CREATE INDEX IF NOT EXISTS idx_party_notes_party ON party_notes(client_id, party_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_parties_referrer ON parties(client_id, referred_by_party_id);

ALTER TABLE party_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE party_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_party_sites ON party_sites;
CREATE POLICY tenant_party_sites ON party_sites FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_party_notes ON party_notes;
CREATE POLICY tenant_party_notes ON party_notes FOR ALL USING (client_id = current_client_id());
-- >>>>>> END supabase/migrations/006_phase2c_party360_sites_notes.sql <<<<<<


-- >>>>>> BEGIN supabase/migrations/007_phase3_roles_ai_crm_reconcile.sql <<<<<<
-- ============================================================================
-- CounterSlate Phase 3 — Staff Role Lock, AI Bank Reconciliation & Audit Logs
-- Run in Supabase SQL Editor (safe & idempotent — can be re-run anytime)
-- Requires: 006_phase2c_party360_sites_notes.sql
-- ============================================================================

-- 1. Expand staff_users.role check constraint to include salesman & ca_readonly
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users
  ADD CONSTRAINT staff_users_role_check
  CHECK (role IN ('owner','counter','godown','salesman','ca_readonly'));

-- 2. Extend parties & clients
ALTER TABLE parties
  ADD COLUMN IF NOT EXISTS assigned_salesman_id UUID REFERENCES staff_users(id) ON DELETE SET NULL;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS plan_tier TEXT NOT NULL DEFAULT 'pro',
  ADD COLUMN IF NOT EXISTS preferred_lang TEXT NOT NULL DEFAULT 'en';

-- 3. Bank Statement Reconciliation Lines (AI Matcher)
CREATE TABLE IF NOT EXISTS bank_reconciliation_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  bank_account_id UUID REFERENCES bank_accounts(id) ON DELETE SET NULL,
  txn_date DATE NOT NULL,
  description TEXT NOT NULL,
  utr_ref TEXT,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  direction TEXT NOT NULL DEFAULT 'credit' CHECK (direction IN ('credit','debit')),
  suggested_party_id UUID REFERENCES parties(id) ON DELETE SET NULL,
  match_score NUMERIC(4,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','matched','ignored')),
  matched_voucher_id UUID REFERENCES vouchers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Security & Override Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  staff_user_id UUID REFERENCES staff_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  meta JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Indexes & RLS
CREATE INDEX IF NOT EXISTS idx_bank_recon_client_status ON bank_reconciliation_lines(client_id, status, txn_date DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_client ON audit_logs(client_id, created_at DESC);

ALTER TABLE bank_reconciliation_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_bank_recon ON bank_reconciliation_lines;
CREATE POLICY tenant_bank_recon ON bank_reconciliation_lines FOR ALL USING (client_id = current_client_id());

DROP POLICY IF EXISTS tenant_audit_logs ON audit_logs;
CREATE POLICY tenant_audit_logs ON audit_logs FOR ALL USING (client_id = current_client_id());
-- >>>>>> END supabase/migrations/007_phase3_roles_ai_crm_reconcile.sql <<<<<<


-- >>>>>> BEGIN supabase/migrations/008_phase4_godowns_logistics_gst_pdc.sql <<<<<<
-- ============================================================================
-- CounterSlate Phase 4 — Multi-Godown, Sales Orders, POD/LR, E-Way/IRN,
-- Purchase Bills, GSTR-2B Reconciliation & PDC Cheques
-- Run in Supabase SQL Editor (safe & idempotent — can be re-run anytime)
-- Requires: 007_phase3_roles_ai_crm_reconcile.sql
-- ============================================================================

-- 1. Multi-Godown table + auto-seed 'Main Godown' per tenant
CREATE TABLE IF NOT EXISTS godowns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO godowns (client_id, name, is_default, is_active)
SELECT c.id, 'Main Godown', true, true
FROM clients c
WHERE NOT EXISTS (
  SELECT 1 FROM godowns g WHERE g.client_id = c.id
);

ALTER TABLE item_batches
  ADD COLUMN IF NOT EXISTS godown_id UUID REFERENCES godowns(id) ON DELETE SET NULL;

UPDATE item_batches b
SET godown_id = g.id
FROM godowns g
WHERE g.client_id = b.client_id AND g.is_default = true AND b.godown_id IS NULL;

CREATE TABLE IF NOT EXISTS stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES client_items(id) ON DELETE CASCADE,
  from_batch_id UUID NOT NULL REFERENCES item_batches(id),
  to_batch_id UUID REFERENCES item_batches(id),
  from_godown_id UUID NOT NULL REFERENCES godowns(id),
  to_godown_id UUID NOT NULL REFERENCES godowns(id),
  shade_code TEXT,
  qty NUMERIC(14,3) NOT NULL CHECK (qty > 0),
  note TEXT,
  transferred_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Sales Orders (Partial Dispatch tracking)
CREATE TABLE IF NOT EXISTS sales_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  so_number TEXT NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  site_name TEXT,
  order_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::DATE,
  expected_delivery DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','partial','completed','cancelled')),
  notes TEXT,
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  client_item_id UUID NOT NULL REFERENCES client_items(id),
  item_name TEXT NOT NULL,
  uom TEXT NOT NULL DEFAULT 'Nos',
  ordered_qty NUMERIC(14,3) NOT NULL CHECK (ordered_qty > 0),
  dispatched_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  unit_rate NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- 3. Logistics, POD, E-Way Bill & E-Invoice IRN columns on documents
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS pod_image_data TEXT,
  ADD COLUMN IF NOT EXISTS lr_number TEXT,
  ADD COLUMN IF NOT EXISTS transporter_name TEXT,
  ADD COLUMN IF NOT EXISTS eway_bill_no TEXT,
  ADD COLUMN IF NOT EXISTS irn TEXT,
  ADD COLUMN IF NOT EXISTS ack_no TEXT,
  ADD COLUMN IF NOT EXISTS ack_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signed_qr_code TEXT;

-- 4. Purchase Bills & Items (for GSTR-2B reconciliation & supplier payables)
CREATE TABLE IF NOT EXISTS purchase_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  supplier_party_id UUID REFERENCES parties(id) ON DELETE SET NULL,
  supplier_name TEXT NOT NULL,
  supplier_gstin TEXT,
  supplier_inv_no TEXT NOT NULL,
  bill_date DATE NOT NULL,
  taxable_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  cgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  purchase_bill_id UUID NOT NULL REFERENCES purchase_bills(id) ON DELETE CASCADE,
  client_item_id UUID REFERENCES client_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  hsn_code TEXT,
  qty NUMERIC(14,3) NOT NULL,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- 5. Post-Dated Cheques (PDC) Lifecycle
CREATE TABLE IF NOT EXISTS pdc_cheques (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  bank_account_id UUID REFERENCES bank_accounts(id) ON DELETE SET NULL,
  cheque_number TEXT NOT NULL,
  drawer_bank TEXT,
  cheque_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  book_type TEXT NOT NULL DEFAULT 'gst' CHECK (book_type IN ('gst','memo')),
  status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held','deposited','cleared','bounced')),
  bounce_charges NUMERIC(14,2) NOT NULL DEFAULT 0,
  linked_voucher_id UUID REFERENCES vouchers(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. GSTR-2B Reconciliation Runs
CREATE TABLE IF NOT EXISTS gstr2b_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  return_period TEXT,
  summary JSONB NOT NULL DEFAULT '{}'::JSONB,
  results JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Indexes & RLS
CREATE INDEX IF NOT EXISTS idx_godowns_client ON godowns(client_id, is_active);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_client ON stock_transfers(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_orders_client ON sales_orders(client_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_bills_client ON purchase_bills(client_id, bill_date DESC);
CREATE INDEX IF NOT EXISTS idx_pdc_client_date ON pdc_cheques(client_id, status, cheque_date);

ALTER TABLE godowns ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE pdc_cheques ENABLE ROW LEVEL SECURITY;
ALTER TABLE gstr2b_reconciliations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_godowns ON godowns;
CREATE POLICY tenant_godowns ON godowns FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_stock_transfers ON stock_transfers;
CREATE POLICY tenant_stock_transfers ON stock_transfers FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_sales_orders ON sales_orders;
CREATE POLICY tenant_sales_orders ON sales_orders FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_sales_order_items ON sales_order_items;
CREATE POLICY tenant_sales_order_items ON sales_order_items FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_purchase_bills ON purchase_bills;
CREATE POLICY tenant_purchase_bills ON purchase_bills FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_purchase_bill_items ON purchase_bill_items;
CREATE POLICY tenant_purchase_bill_items ON purchase_bill_items FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_pdc_cheques ON pdc_cheques;
CREATE POLICY tenant_pdc_cheques ON pdc_cheques FOR ALL USING (client_id = current_client_id());
DROP POLICY IF EXISTS tenant_gstr2b_recon ON gstr2b_reconciliations;
CREATE POLICY tenant_gstr2b_recon ON gstr2b_reconciliations FOR ALL USING (client_id = current_client_id());

-- 8. Atomic RPC: Transfer stock preserving shade/batch between godowns
CREATE OR REPLACE FUNCTION transfer_stock_atomic(
  p_client_id UUID,
  p_from_batch_id UUID,
  p_to_godown_id UUID,
  p_qty NUMERIC(14,3),
  p_note TEXT,
  p_staff_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_from RECORD;
  v_to_batch_id UUID;
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Transfer quantity must be positive';
  END IF;

  SELECT * INTO v_from
  FROM item_batches
  WHERE id = p_from_batch_id AND client_id = p_client_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source batch not found';
  END IF;

  IF v_from.godown_id = p_to_godown_id THEN
    RAISE EXCEPTION 'Source and destination godowns must differ';
  END IF;

  IF COALESCE(v_from.qty_available, 0) < p_qty THEN
    RAISE EXCEPTION 'Insufficient stock in source batch (available: %)', v_from.qty_available;
  END IF;

  PERFORM 1 FROM godowns WHERE id = p_to_godown_id AND client_id = p_client_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Destination godown not found';
  END IF;

  UPDATE item_batches SET qty_available = qty_available - p_qty WHERE id = v_from.id;

  SELECT id INTO v_to_batch_id
  FROM item_batches
  WHERE client_id = p_client_id
    AND item_id = v_from.item_id
    AND godown_id = p_to_godown_id
    AND batch_shade_code = v_from.batch_shade_code
  FOR UPDATE;

  IF v_to_batch_id IS NULL THEN
    INSERT INTO item_batches (client_id, item_id, godown_id, batch_shade_code, qty_available, qty_damaged)
    VALUES (p_client_id, v_from.item_id, p_to_godown_id, v_from.batch_shade_code, p_qty, 0)
    RETURNING id INTO v_to_batch_id;
  ELSE
    UPDATE item_batches SET qty_available = qty_available + p_qty WHERE id = v_to_batch_id;
  END IF;

  INSERT INTO stock_transfers (
    client_id, item_id, from_batch_id, to_batch_id, from_godown_id, to_godown_id,
    shade_code, qty, note, transferred_by
  ) VALUES (
    p_client_id, v_from.item_id, v_from.id, v_to_batch_id, v_from.godown_id, p_to_godown_id,
    v_from.batch_shade_code, p_qty, p_note, p_staff_id
  );

  RETURN jsonb_build_object('ok', true, 'to_batch_id', v_to_batch_id, 'shade_code', v_from.batch_shade_code, 'qty', p_qty);
END;
$$;

-- 9. Atomic RPC: Bounce PDC Cheque (reverses bank balance if cleared + records bounce fee)
CREATE OR REPLACE FUNCTION bounce_pdc_atomic(
  p_client_id UUID,
  p_pdc_id UUID,
  p_bounce_charges NUMERIC(14,2),
  p_staff_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_pdc RECORD;
BEGIN
  SELECT * INTO v_pdc
  FROM pdc_cheques
  WHERE id = p_pdc_id AND client_id = p_client_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PDC cheque not found';
  END IF;

  IF v_pdc.status = 'bounced' THEN
    RETURN jsonb_build_object('ok', true, 'already_bounced', true);
  END IF;

  -- If previously cleared, reverse bank account balance
  IF v_pdc.status = 'cleared' AND v_pdc.bank_account_id IS NOT NULL THEN
    PERFORM id FROM bank_accounts WHERE id = v_pdc.bank_account_id FOR UPDATE;
    UPDATE bank_accounts
    SET current_balance = current_balance - v_pdc.amount
    WHERE id = v_pdc.bank_account_id;
  END IF;

  UPDATE pdc_cheques
  SET status = 'bounced',
      bounce_charges = COALESCE(p_bounce_charges, 0)
  WHERE id = v_pdc.id;

  -- Record ledger debit for bounced cheque + charges (when party_ledger_entries exists)
  INSERT INTO party_ledger_entries (
    client_id, party_id, book_type, entry_date, ref_type, ref_id, ref_number,
    debit, credit, narration
  ) VALUES (
    p_client_id, v_pdc.party_id, v_pdc.book_type, (now() AT TIME ZONE 'Asia/Kolkata')::DATE,
    'pdc_bounced', v_pdc.id, v_pdc.cheque_number,
    v_pdc.amount + COALESCE(p_bounce_charges, 0), 0,
    'Cheque bounced #' || v_pdc.cheque_number || CASE WHEN COALESCE(p_bounce_charges, 0) > 0 THEN ' (+₹' || p_bounce_charges || ' charges)' ELSE '' END
  );

  INSERT INTO audit_logs (client_id, staff_user_id, action, entity_type, entity_id, meta)
  VALUES (
    p_client_id, p_staff_id, 'pdc_bounced', 'pdc_cheques', v_pdc.id,
    jsonb_build_object('cheque_number', v_pdc.cheque_number, 'amount', v_pdc.amount, 'bounce_charges', COALESCE(p_bounce_charges, 0))
  );

  RETURN jsonb_build_object('ok', true, 'status', 'bounced', 'amount', v_pdc.amount, 'bounce_charges', COALESCE(p_bounce_charges, 0));
END;
$$;
-- >>>>>> END supabase/migrations/008_phase4_godowns_logistics_gst_pdc.sql <<<<<<

