-- =========================================================================
-- Migration 16: Corrective Four-Policy RLS Setup for public.resumes
-- Scoped strictly to public.resumes (preserves existing resume records,
-- storage.buckets, and existing storage.objects RLS policies).
-- Transactional, idempotent. Do NOT execute without user review.
-- =========================================================================

BEGIN;

-- Ensure privileges & RLS remain enabled on public.resumes
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.resumes TO authenticated;

ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;

-- Idempotent cleanup of any prior policy names on public.resumes
DROP POLICY IF EXISTS "Users access own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Users access own resumes table" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can select own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can insert own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can update own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can delete own resumes" ON public.resumes;

-- 1. SELECT: Authenticated user can read only their own resume rows
CREATE POLICY "Candidates can select own resumes"
  ON public.resumes
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (
      user_id IS NULL
      AND profile_id IN (
        SELECT id FROM public.profiles WHERE user_id = auth.uid()
      )
    )
  );

-- 2. INSERT: Require user_id = auth.uid() and profile_id NULL or owned by auth.uid()
CREATE POLICY "Candidates can insert own resumes"
  ON public.resumes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      profile_id IS NULL
      OR profile_id IN (
        SELECT id FROM public.profiles WHERE user_id = auth.uid()
      )
    )
  );

-- 3. UPDATE: Enforce ownership in both USING and WITH CHECK
CREATE POLICY "Candidates can update own resumes"
  ON public.resumes
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (
      user_id IS NULL
      AND profile_id IN (
        SELECT id FROM public.profiles WHERE user_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND (
      profile_id IS NULL
      OR profile_id IN (
        SELECT id FROM public.profiles WHERE user_id = auth.uid()
      )
    )
  );

-- 4. DELETE: Authenticated user can delete only their own resume rows
CREATE POLICY "Candidates can delete own resumes"
  ON public.resumes
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (
      user_id IS NULL
      AND profile_id IN (
        SELECT id FROM public.profiles WHERE user_id = auth.uid()
      )
    )
  );

COMMIT;
