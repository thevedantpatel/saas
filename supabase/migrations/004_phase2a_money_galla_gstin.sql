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
