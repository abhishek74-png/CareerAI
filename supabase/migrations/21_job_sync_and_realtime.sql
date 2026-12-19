-- ============================================================================
-- Migration 21: Complete Admin-to-Candidate Job Synchronization & Realtime
-- Safe, transactional, idempotent. Do NOT execute without user review.
-- Ensures public.jobs lifecycle columns, strict RLS, and Realtime sync.
-- ============================================================================

BEGIN;

-- 1. Ensure public.jobs has all lifecycle, detail, and sync columns
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Engineering',
  ADD COLUMN IF NOT EXISTS responsibilities TEXT,
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS posted_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source VARCHAR(100) DEFAULT 'CareerAI Direct',
  ADD COLUMN IF NOT EXISTS external_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

-- Normalize status constraint cleanly
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'jobs_status_valid_check'
      AND conrelid = 'public.jobs'::regclass
  ) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_status_valid_check
      CHECK (lower(status) IN ('draft', 'published', 'unpublished', 'closed'));
  END IF;
END $$;

-- Safely backfill status/is_published/posted_at on existing rows without losing data
UPDATE public.jobs
SET
  status = CASE
    WHEN COALESCE(is_active, true) = false AND COALESCE(is_published, true) = false THEN 'unpublished'
    WHEN COALESCE(is_active, true) = false THEN 'closed'
    WHEN COALESCE(is_published, true) = false THEN 'unpublished'
    ELSE 'published'
  END,
  is_published = CASE
    WHEN lower(COALESCE(status, '')) IN ('draft', 'unpublished') THEN false
    ELSE COALESCE(is_published, COALESCE(is_active, true))
  END,
  posted_at = COALESCE(posted_at, created_at, NOW()),
  source = COALESCE(NULLIF(btrim(source), ''), 'CareerAI Direct'),
  category = COALESCE(NULLIF(btrim(category), ''), 'Engineering')
WHERE status IS NULL
   OR posted_at IS NULL
   OR source IS NULL
   OR category IS NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_published_active_posted
  ON public.jobs (is_active, is_published, status, posted_at DESC);

-- 2. Ensure non-recursive admin helper function exists
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND COALESCE(is_active, true) = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 3. Strict Candidate / Public Jobs Read Policy: ONLY published, active, non-expired jobs
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Jobs Read Policy" ON public.jobs;
CREATE POLICY "Public Jobs Read Policy"
  ON public.jobs
  AS PERMISSIVE
  FOR SELECT
  TO PUBLIC
  USING (
    is_active = true
    AND COALESCE(is_published, true) = true
    AND lower(COALESCE(status, 'published')) = 'published'
    AND (expires_at IS NULL OR expires_at > NOW())
  );

-- Preserve & ensure Admin full CRUD policy across draft/unpublished/closed/expired jobs
DROP POLICY IF EXISTS "Admin Job Manage Policy" ON public.jobs;
CREATE POLICY "Admin Job Manage Policy"
  ON public.jobs
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. Enable Supabase Realtime publication for public.jobs (for automatic live sync)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'jobs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.jobs;
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Notice enabling supabase_realtime on public.jobs: %', SQLERRM;
END $$;

COMMIT;
