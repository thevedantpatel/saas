-- ============================================================================
-- Migration 002: Custom DC / GST Bill Template & Branding Settings per Client
-- ============================================================================
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS template_settings JSONB NOT NULL DEFAULT '{}'::jsonb;
