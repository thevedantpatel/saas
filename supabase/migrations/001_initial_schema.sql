-- ============================================================================
-- Nagpur Interior Distribution SaaS — v3.0 Complete PostgreSQL Schema
-- 12 Tables (1 Global Master + 11 Tenant-Scoped with RLS) + 2 Atomic RPCs
-- Run in Supabase SQL Editor (ap-south-1 Mumbai)
-- ============================================================================

-- ============================================================================
-- 1. TENANTS & WHATSAPP STAFF ROUTING
-- ============================================================================
CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  gstin TEXT,
  city TEXT DEFAULT 'Nagpur',
  state TEXT DEFAULT 'Maharashtra',
  einvoice_required BOOLEAN NOT NULL DEFAULT false, -- TRUE if >5 Cr PAN turnover (Challan-only for B2B)
  plan_status TEXT NOT NULL DEFAULT 'pilot' CHECK (plan_status IN ('pilot','active','suspended')),
  dc_seq BIGINT NOT NULL DEFAULT 0,
  inv_seq BIGINT NOT NULL DEFAULT 0,
  ret_seq BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE staff_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  auth_user_id UUID UNIQUE, -- Maps to auth.users(id)
  name TEXT NOT NULL,
  phone_number TEXT UNIQUE NOT NULL, -- E.164 e.g. '919822012345'
  role TEXT NOT NULL CHECK (role IN ('owner','counter','godown')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- 2. GLOBAL MASTER CATALOG & PRIVATE CLIENT INVENTORY
-- ============================================================================
CREATE TABLE master_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL, -- tiles | plywood | doors | laminates | glue | tapes
  brand TEXT NOT NULL,
  item_name TEXT NOT NULL,
  hsn_code TEXT,
  gst_rate NUMERIC(5,2),
  base_uom TEXT NOT NULL,
  specs JSONB DEFAULT '{}'
);

CREATE TABLE client_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  master_item_id UUID REFERENCES master_catalog(id),
  tally_item_name TEXT,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  brand TEXT,
  hsn_code TEXT,
  gst_rate NUMERIC(5,2) DEFAULT 18.00,
  mrp NUMERIC(12,2), -- Blank on PDF import; filled via Quick MRP Grid
  base_uom TEXT NOT NULL,
  alt_uom TEXT,
  conversion_factor NUMERIC(10,3),
  track_batch_shade BOOLEAN NOT NULL DEFAULT false,
  min_selling_price NUMERIC(12,2),
  default_discount_pct NUMERIC(5,2) DEFAULT 0,
  min_stock_alert NUMERIC(12,2) DEFAULT 0,
  default_rack TEXT,
  specs JSONB DEFAULT '{}',
  ai_aliases TEXT[] DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Batch / Shade level stock buckets (DEFAULT batch used when track_batch_shade = false)
CREATE TABLE item_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES client_items(id) ON DELETE CASCADE,
  batch_shade_code TEXT NOT NULL DEFAULT 'DEFAULT',
  rack_location TEXT,
  qty_available NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (qty_available >= 0),
  qty_damaged NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (qty_damaged >= 0),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (client_id, item_id, batch_shade_code)
);

-- Immutable stock movement ledger
CREATE TABLE stock_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES client_items(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES item_batches(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('stock_in','order_deduct','return_good','return_damaged','adjustment')),
  qty_change NUMERIC(12,3) NOT NULL,
  balance_after NUMERIC(12,3) NOT NULL,
  reference_type TEXT, -- 'purchase_bill' | 'document' | 'manual'
  reference_id UUID,
  note TEXT,
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- 3. PARTIES & PRICING WATERFALL
-- ============================================================================
CREATE TABLE parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  party_type TEXT NOT NULL DEFAULT 'dealer' CHECK (party_type IN ('dealer','contractor','walk_in','architect','carpenter')),
  phone TEXT,
  gstin TEXT,
  address TEXT,
  city TEXT DEFAULT 'Nagpur',
  state TEXT DEFAULT 'Maharashtra',
  default_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE party_pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('item','brand','category')),
  item_id UUID REFERENCES client_items(id) ON DELETE CASCADE,
  brand TEXT,
  category TEXT,
  discount_pct NUMERIC(5,2) NOT NULL CHECK (discount_pct >= 0 AND discount_pct <= 100),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- 4. WHATSAPP DRAFTS, DOCUMENTS & COMMISSIONS
-- ============================================================================
CREATE TABLE whatsapp_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  staff_user_id UUID REFERENCES staff_users(id),
  wa_message_id TEXT NOT NULL,
  sender_phone TEXT NOT NULL,
  raw_text TEXT,
  media_path TEXT,
  party_id UUID REFERENCES parties(id), -- Always starts NULL; mandatory before Approval
  parsed_json JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','needs_review','approved','rejected','parse_failed')),
  linked_document_id UUID,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (client_id, wa_message_id)
);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  doc_number TEXT,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('challan','invoice','return')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','cancelled')),
  party_id UUID NOT NULL REFERENCES parties(id),
  referrer_party_id UUID REFERENCES parties(id), -- Walk-in Architect / Carpenter split attribution
  idempotency_key UUID NOT NULL,
  wa_draft_id UUID REFERENCES whatsapp_drafts(id),
  parent_document_id UUID REFERENCES documents(id), -- Populated on returns
  subtotal_taxable NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cgst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_sgst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_igst NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  pdf_path TEXT,
  return_note TEXT,
  created_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (client_id, idempotency_key)
);

ALTER TABLE whatsapp_drafts
  ADD CONSTRAINT fk_wa_draft_document
  FOREIGN KEY (linked_document_id) REFERENCES documents(id);

CREATE TABLE document_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES client_items(id),
  batch_id UUID REFERENCES item_batches(id),
  shade_code TEXT,
  qty NUMERIC(12,3) NOT NULL CHECK (qty > 0),
  uom TEXT NOT NULL,
  mrp NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  unit_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
  taxable_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  cgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  returned_qty NUMERIC(12,3) NOT NULL DEFAULT 0,
  return_condition TEXT CHECK (return_condition IN ('good','damaged')),
  return_note TEXT
);

-- Hidden commission ledger (never printed on customer bill)
CREATE TABLE commission_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  beneficiary_party_id UUID NOT NULL REFERENCES parties(id),
  beneficiary_role TEXT NOT NULL CHECK (beneficiary_role IN ('buyer','referrer')),
  calc_mode TEXT NOT NULL CHECK (calc_mode IN ('pct_taxable','flat_per_uom')),
  rate_value NUMERIC(12,2) NOT NULL,
  commission_amount NUMERIC(14,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'accrued' CHECK (status IN ('accrued','settled','void')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- 5. INDEXES FOR FAST QUERIES
-- ============================================================================
CREATE INDEX idx_client_items_client ON client_items(client_id);
CREATE INDEX idx_item_batches_lookup ON item_batches(client_id, item_id);
CREATE INDEX idx_stock_ledger_item ON stock_ledger(client_id, item_id, created_at DESC);
CREATE INDEX idx_parties_client ON parties(client_id);
CREATE INDEX idx_party_pricing_lookup ON party_pricing_rules(client_id, party_id);
CREATE INDEX idx_wa_drafts_status ON whatsapp_drafts(client_id, status, created_at DESC);
CREATE INDEX idx_documents_client_date ON documents(client_id, created_at DESC);
CREATE INDEX idx_document_items_doc ON document_items(document_id);
CREATE INDEX idx_commission_doc ON commission_ledger(document_id);

-- ============================================================================
-- 6. ROW-LEVEL SECURITY (RLS) ON ALL 11 PRIVATE TABLES
-- ============================================================================
CREATE OR REPLACE FUNCTION current_client_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT client_id FROM staff_users WHERE auth_user_id = auth.uid() AND is_active = true LIMIT 1;
$$;

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE item_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE party_pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE commission_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_clients ON clients FOR ALL USING (id = current_client_id());
CREATE POLICY tenant_staff_users ON staff_users FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_client_items ON client_items FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_item_batches ON item_batches FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_stock_ledger ON stock_ledger FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_parties ON parties FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_party_pricing_rules ON party_pricing_rules FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_whatsapp_drafts ON whatsapp_drafts FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_documents ON documents FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_document_items ON document_items FOR ALL USING (client_id = current_client_id());
CREATE POLICY tenant_commission_ledger ON commission_ledger FOR ALL USING (client_id = current_client_id());

-- master_catalog is intentionally global & read-only for authenticated users
ALTER TABLE master_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY master_catalog_read ON master_catalog FOR SELECT TO authenticated USING (true);

-- ============================================================================
-- 7. ATOMIC RPC #1: deduct_stock_atomic (Order Approval + E-Invoice Guard)
-- ============================================================================
CREATE OR REPLACE FUNCTION deduct_stock_atomic(
  p_client_id UUID,
  p_document_id UUID,
  p_staff_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_doc RECORD;
  v_client RECORD;
  v_party RECORD;
  v_line RECORD;
  v_batch RECORD;
  v_seq BIGINT;
  v_prefix TEXT;
  v_fy TEXT;
  v_new_balance NUMERIC(12,3);
BEGIN
  -- Lock client row for gap-free document numbering
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client not found';
  END IF;

  -- Lock document row
  SELECT * INTO v_doc FROM documents WHERE id = p_document_id AND client_id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document not found';
  END IF;
  IF v_doc.status = 'approved' THEN
    RETURN jsonb_build_object('status', 'already_approved', 'doc_number', v_doc.doc_number);
  END IF;

  -- Over-5 Cr E-Invoice Safeguard
  SELECT * INTO v_party FROM parties WHERE id = v_doc.party_id AND client_id = p_client_id;
  IF v_client.einvoice_required = true
     AND v_doc.doc_type = 'invoice'
     AND v_party.gstin IS NOT NULL
     AND trim(v_party.gstin) <> '' THEN
    RAISE EXCEPTION 'E_INVOICE_BLOCK: Clients above Rs 5 Cr turnover must issue a Delivery Challan for B2B GST parties.';
  END IF;

  -- Lock and deduct each batch in deterministic order to avoid deadlocks
  FOR v_line IN
    SELECT * FROM document_items
    WHERE document_id = p_document_id AND client_id = p_client_id
    ORDER BY batch_id ASC NULLS LAST, item_id ASC
  LOOP
    IF v_line.batch_id IS NULL THEN
      SELECT id INTO v_line.batch_id FROM item_batches
      WHERE client_id = p_client_id AND item_id = v_line.item_id
      ORDER BY qty_available DESC LIMIT 1;
    END IF;

    SELECT * INTO v_batch FROM item_batches
    WHERE id = v_line.batch_id AND client_id = p_client_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Batch not found for item %', v_line.item_id;
    END IF;
    IF v_batch.qty_available < v_line.qty THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK: Available % < requested % for batch %',
        v_batch.qty_available, v_line.qty, v_batch.batch_shade_code;
    END IF;

    v_new_balance := v_batch.qty_available - v_line.qty;

    UPDATE item_batches
    SET qty_available = v_new_balance, updated_at = now()
    WHERE id = v_batch.id;

    INSERT INTO stock_ledger (
      client_id, item_id, batch_id, movement_type, qty_change,
      balance_after, reference_type, reference_id, note, created_by
    ) VALUES (
      p_client_id, v_line.item_id, v_batch.id, 'order_deduct', -v_line.qty,
      v_new_balance, 'document', p_document_id, 'Order approved', p_staff_user_id
    );
  END LOOP;

  -- Financial year label (e.g. 26-27)
  IF EXTRACT(MONTH FROM now()) >= 4 THEN
    v_fy := to_char(now(), 'YY') || '-' || to_char(now() + interval '1 year', 'YY');
  ELSE
    v_fy := to_char(now() - interval '1 year', 'YY') || '-' || to_char(now(), 'YY');
  END IF;

  IF v_doc.doc_type = 'invoice' THEN
    UPDATE clients SET inv_seq = inv_seq + 1 WHERE id = p_client_id RETURNING inv_seq INTO v_seq;
    v_prefix := 'INV';
  ELSE
    UPDATE clients SET dc_seq = dc_seq + 1 WHERE id = p_client_id RETURNING dc_seq INTO v_seq;
    v_prefix := 'DC';
  END IF;

  UPDATE documents
  SET status = 'approved',
      doc_number = v_prefix || '/' || v_fy || '/' || lpad(v_seq::TEXT, 4, '0')
  WHERE id = p_document_id;

  RETURN jsonb_build_object(
    'status', 'approved',
    'doc_number', v_prefix || '/' || v_fy || '/' || lpad(v_seq::TEXT, 4, '0')
  );
END;
$$;

-- ============================================================================
-- 8. ATOMIC RPC #2: process_return_atomic (Good vs. Damaged Returns)
-- ============================================================================
CREATE OR REPLACE FUNCTION process_return_atomic(
  p_client_id UUID,
  p_parent_document_id UUID,
  p_return_doc_id UUID,
  p_staff_user_id UUID,
  p_return_note TEXT,
  p_items JSONB -- [{ "item_id": uuid, "batch_id": uuid, "qty": num, "condition": "good"|"damaged", "note": text }]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_elem JSONB;
  v_batch RECORD;
  v_qty NUMERIC(12,3);
  v_condition TEXT;
  v_new_balance NUMERIC(12,3);
  v_seq BIGINT;
  v_fy TEXT;
  v_doc_number TEXT;
BEGIN
  PERFORM 1 FROM clients WHERE id = p_client_id FOR UPDATE;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_elem->>'qty')::NUMERIC(12,3);
    v_condition := COALESCE(v_elem->>'condition', 'good');

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Return qty must be > 0';
    END IF;

    SELECT * INTO v_batch FROM item_batches
    WHERE id = (v_elem->>'batch_id')::UUID AND client_id = p_client_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Batch not found for return';
    END IF;

    IF v_condition = 'damaged' THEN
      v_new_balance := v_batch.qty_damaged + v_qty;
      UPDATE item_batches SET qty_damaged = v_new_balance, updated_at = now() WHERE id = v_batch.id;

      INSERT INTO stock_ledger (
        client_id, item_id, batch_id, movement_type, qty_change,
        balance_after, reference_type, reference_id, note, created_by
      ) VALUES (
        p_client_id, (v_elem->>'item_id')::UUID, v_batch.id, 'return_damaged', v_qty,
        v_new_balance, 'document', p_return_doc_id, COALESCE(v_elem->>'note', p_return_note), p_staff_user_id
      );
    ELSE
      v_new_balance := v_batch.qty_available + v_qty;
      UPDATE item_batches SET qty_available = v_new_balance, updated_at = now() WHERE id = v_batch.id;

      INSERT INTO stock_ledger (
        client_id, item_id, batch_id, movement_type, qty_change,
        balance_after, reference_type, reference_id, note, created_by
      ) VALUES (
        p_client_id, (v_elem->>'item_id')::UUID, v_batch.id, 'return_good', v_qty,
        v_new_balance, 'document', p_return_doc_id, COALESCE(v_elem->>'note', p_return_note), p_staff_user_id
      );
    END IF;
  END LOOP;

  IF EXTRACT(MONTH FROM now()) >= 4 THEN
    v_fy := to_char(now(), 'YY') || '-' || to_char(now() + interval '1 year', 'YY');
  ELSE
    v_fy := to_char(now() - interval '1 year', 'YY') || '-' || to_char(now(), 'YY');
  END IF;

  UPDATE clients SET ret_seq = ret_seq + 1 WHERE id = p_client_id RETURNING ret_seq INTO v_seq;
  v_doc_number := 'RET/' || v_fy || '/' || lpad(v_seq::TEXT, 4, '0');

  UPDATE documents
  SET status = 'approved',
      doc_number = v_doc_number,
      return_note = p_return_note
  WHERE id = p_return_doc_id AND client_id = p_client_id;

  RETURN jsonb_build_object('status', 'approved', 'doc_number', v_doc_number);
END;
$$;
