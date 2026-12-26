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
