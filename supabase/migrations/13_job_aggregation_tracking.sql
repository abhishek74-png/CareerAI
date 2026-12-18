-- =========================================================================
-- Migration 13: External Job Aggregation Tracking
-- Adds source sync tracking (external_id, last_synced_at) on public.jobs
-- and prevents duplicate external imports while preserving existing RLS,
-- constraints, and admin job postings.
-- Safe, transactional, idempotent. Do NOT execute automatically without review.
-- =========================================================================

BEGIN;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS external_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

-- Prevent duplicate external imports from the same provider
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_source_external_id
  ON public.jobs (lower(trim(COALESCE(source, ''))), external_id)
  WHERE external_id IS NOT NULL;

-- Fast sorting/filtering by latest sync timestamp
CREATE INDEX IF NOT EXISTS idx_jobs_last_synced_at
  ON public.jobs (last_synced_at DESC);

COMMIT;
