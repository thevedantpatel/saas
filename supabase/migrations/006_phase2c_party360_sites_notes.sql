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
