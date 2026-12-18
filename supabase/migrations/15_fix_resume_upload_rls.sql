-- =========================================================================
-- Migration 15: Fix Resume Upload & Storage RLS Policies for Candidates
-- Ensures authenticated candidates can upload to their own {auth.uid()}/...
-- folder in private bucket 'resumes' and insert/manage their own rows in
-- public.resumes, while blocking all cross-user access.
-- Safe, transactional, idempotent. Do NOT execute without review.
-- =========================================================================

BEGIN;

-- 1. Ensure private 'resumes' storage bucket exists
INSERT INTO storage.buckets (id, name, public)
VALUES ('resumes', 'resumes', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 2. Ensure schema & table privileges exist for authenticated role
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.resumes TO authenticated;

-- 3. Ensure required ownership columns exist on public.resumes
ALTER TABLE public.resumes
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMPTZ DEFAULT NOW();

-- Keep RLS strictly enabled
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;

-- 4. Clean up legacy public.resumes policies and replace with explicit
--    USING + WITH CHECK policies anchored to auth.uid()
DROP POLICY IF EXISTS "Users access own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Users access own resumes table" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can select own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can insert own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can update own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Candidates can delete own resumes" ON public.resumes;

CREATE POLICY "Candidates can select own resumes"
  ON public.resumes
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (
      user_id IS NULL
      AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "Candidates can insert own resumes"
  ON public.resumes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "Candidates can update own resumes"
  ON public.resumes
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (
      user_id IS NULL
      AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "Candidates can delete own resumes"
  ON public.resumes
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (
      user_id IS NULL
      AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  );

-- 5. Clean up legacy storage.objects policies for 'resumes' and enforce
--    strict folder ownership: {auth.uid()}/{filename}
DROP POLICY IF EXISTS "Users can upload own resume storage" ON storage.objects;
DROP POLICY IF EXISTS "Users can view own resume storage" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own resume storage" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own resume storage" ON storage.objects;

CREATE POLICY "Users can upload own resume storage"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can view own resume storage"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can update own resume storage"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can delete own resume storage"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

COMMIT;
