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
