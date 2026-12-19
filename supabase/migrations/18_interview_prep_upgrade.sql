-- 18_interview_prep_upgrade.sql
-- Safe, idempotent, transactional schema upgrade for CareerAI AI Interview Preparation
-- Preserves existing interview_sessions, interview_questions, and admin analytics RLS policies.

BEGIN;

-- 1. Extend interview_sessions with personalized setup & 5-dimension report columns
ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS experience_level VARCHAR(50) DEFAULT 'Fresher',
  ADD COLUMN IF NOT EXISTS difficulty VARCHAR(50) DEFAULT 'Medium',
  ADD COLUMN IF NOT EXISTS question_count INTEGER DEFAULT 5,
  ADD COLUMN IF NOT EXISTS problem_solving_score NUMERIC(3, 1) DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS project_score NUMERIC(3, 1) DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS readiness_assessment VARCHAR(100),
  ADD COLUMN IF NOT EXISTS improvement_plan JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS report_metadata JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- 2. Extend interview_questions with deterministic ordering, question type, coding metadata & retry count
ALTER TABLE public.interview_questions
  ADD COLUMN IF NOT EXISTS question_order INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS question_type VARCHAR(50) DEFAULT 'Technical',
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS attempt_count INTEGER DEFAULT 0;

-- 3. Helpful indexes for session history and question ordering
CREATE INDEX IF NOT EXISTS idx_interview_sessions_user_created
  ON public.interview_sessions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interview_sessions_profile_created
  ON public.interview_sessions(profile_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interview_questions_session_order
  ON public.interview_questions(session_id, question_order ASC, created_at ASC);

-- 4. Backfill user_id on existing interview_sessions from linked profiles when null
UPDATE public.interview_sessions AS s
SET user_id = p.user_id
FROM public.profiles AS p
WHERE s.profile_id = p.id
  AND s.user_id IS NULL
  AND p.user_id IS NOT NULL;

-- 5. Ensure table privileges for authenticated users and enforce strict RLS ownership
-- Preserves "Admins can read all interview_sessions" created in migration 17.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_questions TO authenticated;

ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users access own interviews" ON public.interview_sessions;
CREATE POLICY "Users access own interviews"
  ON public.interview_sessions
  FOR ALL
  TO authenticated
  USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR (
      profile_id IS NOT NULL
      AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  )
  WITH CHECK (
    (user_id IS NULL OR user_id = auth.uid())
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
    AND (user_id IS NOT NULL OR profile_id IS NOT NULL)
  );

DROP POLICY IF EXISTS "Users access own interview questions" ON public.interview_questions;
CREATE POLICY "Users access own interview questions"
  ON public.interview_questions
  FOR ALL
  TO authenticated
  USING (
    session_id IN (
      SELECT id
      FROM public.interview_sessions
      WHERE (user_id IS NOT NULL AND user_id = auth.uid())
         OR (
           profile_id IS NOT NULL
           AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
         )
    )
  )
  WITH CHECK (
    session_id IN (
      SELECT id
      FROM public.interview_sessions
      WHERE (user_id IS NOT NULL AND user_id = auth.uid())
         OR (
           profile_id IS NOT NULL
           AND profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
         )
    )
  );

COMMIT;
