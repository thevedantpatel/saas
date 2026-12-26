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
