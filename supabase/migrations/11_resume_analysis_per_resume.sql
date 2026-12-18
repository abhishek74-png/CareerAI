-- ====================================================================
-- Migration 11 (Final Verified Version): Per-Resume Analysis & Isolation
-- Idempotent, transactional, non-destructive migration for
-- public.resume_analysis and public.resumes.
--
-- Confirmed Live State Preserved:
--   - RLS already enabled on public.resumes and public.resume_analysis
--   - Existing PERMISSIVE ALL policies preserved untouched
--   - PRIMARY KEY (id)
--   - FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE
--   - FOREIGN KEY (resume_id)  REFERENCES public.resumes(id)  ON DELETE CASCADE
--   - UNIQUE (resume_id)       named resume_analysis_resume_id_unique
--   - FOREIGN KEY (user_id)    REFERENCES auth.users(id)      ON DELETE CASCADE
--
-- Confirmed Constraint Removed:
--   - UNIQUE (user_id)         named resume_analysis_user_id_key
-- ====================================================================

BEGIN;

-- 1. Ensure resumes.raw_text exists to persist extracted text per resume
ALTER TABLE public.resumes
  ADD COLUMN IF NOT EXISTS raw_text TEXT;

-- 2. Ensure dynamic scoring & AI metadata columns exist on public.resume_analysis
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS overall_score INT;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS ats_score INT;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS skill_score INT;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS experience_score INT;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS formatting_score INT;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS certifications JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS rubric_breakdown JSONB;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS score_explanations JSONB;
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS ai_provider VARCHAR(100);
ALTER TABLE public.resume_analysis ADD COLUMN IF NOT EXISTS ai_model VARCHAR(100);

-- 3. Remove static default score values only on verified existing score columns
DO $$
DECLARE
  col_name TEXT;
BEGIN
  FOREACH col_name IN ARRAY ARRAY[
    'overall_score',
    'ats_score',
    'skill_score',
    'experience_score',
    'formatting_score'
  ]
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'resume_analysis'
        AND column_name = col_name
    ) THEN
      EXECUTE format('ALTER TABLE public.resume_analysis ALTER COLUMN %I DROP DEFAULT', col_name);
    END IF;
  END LOOP;
END $$;

-- 4. Remove ONLY the obsolete UNIQUE(user_id) constraint: resume_analysis_user_id_key
--    Preserves PRIMARY KEY (id), all FOREIGN KEYs, and resume_analysis_resume_id_unique.
ALTER TABLE public.resume_analysis
  DROP CONSTRAINT IF EXISTS resume_analysis_user_id_key;

-- 5. Add non-unique composite index on (user_id, resume_id) for per-resume lookups
CREATE INDEX IF NOT EXISTS idx_resume_analysis_user_resume
  ON public.resume_analysis (user_id, resume_id);

-- 6. Preserve existing PERMISSIVE policies on both tables and add a RESTRICTIVE
--    ownership guard validating user_id, profile_id, and resume_id ownership.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'resume_analysis'
      AND policyname = 'Restrict resume_analysis to own user and own resume'
  ) THEN
    CREATE POLICY "Restrict resume_analysis to own user and own resume"
      ON public.resume_analysis
      AS RESTRICTIVE
      FOR ALL
      TO authenticated
      USING (
        (
          auth.uid() = user_id
          OR (
            user_id IS NULL
            AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
          )
        )
        AND (
          resume_id IS NULL
          OR EXISTS (
            SELECT 1
            FROM public.resumes r
            WHERE r.id = resume_id
              AND (
                r.user_id = auth.uid()
                OR (
                  r.user_id IS NULL
                  AND r.profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
                )
              )
          )
        )
      )
      WITH CHECK (
        (
          auth.uid() = user_id
          OR (
            user_id IS NULL
            AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
          )
        )
        AND (
          profile_id IS NULL
          OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
        )
        AND (
          resume_id IS NULL
          OR EXISTS (
            SELECT 1
            FROM public.resumes r
            WHERE r.id = resume_id
              AND (
                r.user_id = auth.uid()
                OR (
                  r.user_id IS NULL
                  AND r.profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
                )
              )
          )
        )
      );
  END IF;
END $$;

COMMIT;
