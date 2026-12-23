-- ============================================================================
-- Migration 003: Support custom DC / GST Invoice / Return prefixes from
-- clients.template_settings inside atomic stock RPCs (GST Rule 46b <= 16 chars)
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
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client not found'; END IF;

  SELECT * INTO v_doc FROM documents WHERE id = p_document_id AND client_id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document not found'; END IF;
  IF v_doc.status = 'approved' THEN
    RETURN jsonb_build_object('status', 'already_approved', 'doc_number', v_doc.doc_number);
  END IF;

  SELECT * INTO v_party FROM parties WHERE id = v_doc.party_id AND client_id = p_client_id;
  IF v_client.einvoice_required = true
     AND v_doc.doc_type = 'invoice'
     AND v_party.gstin IS NOT NULL
     AND trim(v_party.gstin) <> '' THEN
    RAISE EXCEPTION 'E_INVOICE_BLOCK: Clients above Rs 5 Cr turnover must issue a Delivery Challan for B2B GST parties.';
  END IF;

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

    IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found for item %', v_line.item_id; END IF;
    IF v_batch.qty_available < v_line.qty THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK: Available % < requested % for batch %',
        v_batch.qty_available, v_line.qty, v_batch.batch_shade_code;
    END IF;

    v_new_balance := v_batch.qty_available - v_line.qty;
    UPDATE item_batches SET qty_available = v_new_balance, updated_at = now() WHERE id = v_batch.id;

    INSERT INTO stock_ledger (
      client_id, item_id, batch_id, movement_type, qty_change,
      balance_after, reference_type, reference_id, note, created_by
    ) VALUES (
      p_client_id, v_line.item_id, v_batch.id, 'order_deduct', -v_line.qty,
      v_new_balance, 'document', p_document_id, 'Order approved', p_staff_user_id
    );
  END LOOP;

  IF EXTRACT(MONTH FROM now()) >= 4 THEN
    v_fy := to_char(now(), 'YY') || '-' || to_char(now() + interval '1 year', 'YY');
  ELSE
    v_fy := to_char(now() - interval '1 year', 'YY') || '-' || to_char(now(), 'YY');
  END IF;

  IF v_doc.doc_type = 'invoice' THEN
    UPDATE clients SET inv_seq = inv_seq + 1 WHERE id = p_client_id RETURNING inv_seq INTO v_seq;
    v_prefix := COALESCE(NULLIF(trim(v_client.template_settings->>'inv_prefix'), ''), 'INV');
  ELSE
    UPDATE clients SET dc_seq = dc_seq + 1 WHERE id = p_client_id RETURNING dc_seq INTO v_seq;
    v_prefix := COALESCE(NULLIF(trim(v_client.template_settings->>'dc_prefix'), ''), 'DC');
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

CREATE OR REPLACE FUNCTION process_return_atomic(
  p_client_id UUID,
  p_parent_document_id UUID,
  p_return_doc_id UUID,
  p_staff_user_id UUID,
  p_return_note TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_client RECORD;
  v_elem JSONB;
  v_batch RECORD;
  v_qty NUMERIC(12,3);
  v_condition TEXT;
  v_new_balance NUMERIC(12,3);
  v_seq BIGINT;
  v_prefix TEXT;
  v_fy TEXT;
  v_doc_number TEXT;
BEGIN
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client not found'; END IF;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_elem->>'qty')::NUMERIC(12,3);
    v_condition := COALESCE(v_elem->>'condition', 'good');
    IF v_qty <= 0 THEN RAISE EXCEPTION 'Return qty must be > 0'; END IF;

    SELECT * INTO v_batch FROM item_batches
    WHERE id = (v_elem->>'batch_id')::UUID AND client_id = p_client_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found for return'; END IF;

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
  v_prefix := COALESCE(NULLIF(trim(v_client.template_settings->>'ret_prefix'), ''), 'RET');
  v_doc_number := v_prefix || '/' || v_fy || '/' || lpad(v_seq::TEXT, 4, '0');

  UPDATE documents
  SET status = 'approved',
      doc_number = v_doc_number,
      return_note = p_return_note
  WHERE id = p_return_doc_id AND client_id = p_client_id;

  RETURN jsonb_build_object('status', 'approved', 'doc_number', v_doc_number);
END;
$$;
