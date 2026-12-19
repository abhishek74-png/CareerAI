-- ============================================================================
-- Migration 20: Complete Recruitment, AI Candidate Evaluation,
-- Interview Scheduling, Reschedule Requests & In-App Notifications
-- Safe, transactional, idempotent. Do NOT execute automatically.
-- Reuses existing jobs, applications, profiles, resumes, resume_analysis.
-- Preserves all existing data, triggers, and CareerAI modules.
-- ============================================================================

BEGIN;

-- 1. Extend public.jobs with responsibilities, updated_at & explicit publish flag
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS responsibilities TEXT,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.jobs
SET is_published = COALESCE(is_active, true)
WHERE is_published IS NULL;

-- Active-only jobs RLS now checks both is_active and is_published
DROP POLICY IF EXISTS "Public Jobs Read Policy" ON public.jobs;
CREATE POLICY "Public Jobs Read Policy"
  ON public.jobs
  AS PERMISSIVE
  FOR SELECT
  TO PUBLIC
  USING (
    is_active = true
    AND COALESCE(is_published, true) = true
    AND (expires_at IS NULL OR expires_at > NOW())
  );

-- 2. Extend public.applications with full applicant form, resume link, admin notes & timeline history
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS full_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS current_location VARCHAR(255),
  ADD COLUMN IF NOT EXISTS education JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS college_university VARCHAR(255),
  ADD COLUMN IF NOT EXISTS graduation_year VARCHAR(20),
  ADD COLUMN IF NOT EXISTS skills TEXT[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS work_experience JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS projects JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS portfolio_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS github_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS linkedin_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS resume_id UUID REFERENCES public.resumes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resume_path TEXT,
  ADD COLUMN IF NOT EXISTS resume_file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS admin_notes TEXT,
  ADD COLUMN IF NOT EXISTS status_history JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS applied_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Backfill user_id from profiles when null
UPDATE public.applications AS a
SET user_id = p.user_id
FROM public.profiles AS p
WHERE a.profile_id = p.id
  AND a.user_id IS NULL
  AND p.user_id IS NOT NULL;

-- Prevent duplicate applications per candidate + job
CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_unique_user_job
  ON public.applications (user_id, job_id)
  WHERE user_id IS NOT NULL AND job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_applications_job_status
  ON public.applications (job_id, status, created_at DESC);

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.applications TO authenticated;

-- Candidate ownership + Admin management RLS on public.applications
DROP POLICY IF EXISTS "Users access own applications" ON public.applications;
DROP POLICY IF EXISTS "Candidates access own applications" ON public.applications;
CREATE POLICY "Candidates access own applications"
  ON public.applications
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

DROP POLICY IF EXISTS "Admins can update all applications" ON public.applications;
CREATE POLICY "Admins can update all applications"
  ON public.applications
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Allow authorized admins to securely download/view candidate resume files in private 'resumes' bucket
DROP POLICY IF EXISTS "Admins can view candidate resumes storage" ON storage.objects;
CREATE POLICY "Admins can view candidate resumes storage"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND public.is_admin()
  );

-- 3. AI Candidate Evaluation Reports per Application
CREATE TABLE IF NOT EXISTS public.application_ai_evaluations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  technical_skills_match INTEGER NOT NULL DEFAULT 0 CHECK (technical_skills_match >= 0 AND technical_skills_match <= 100),
  experience_match INTEGER NOT NULL DEFAULT 0 CHECK (experience_match >= 0 AND experience_match <= 100),
  education_match INTEGER NOT NULL DEFAULT 0 CHECK (education_match >= 0 AND education_match <= 100),
  project_relevance INTEGER NOT NULL DEFAULT 0 CHECK (project_relevance >= 0 AND project_relevance <= 100),
  ai_recommendation VARCHAR(50) NOT NULL DEFAULT 'Moderate Match',
  missing_skills TEXT[] DEFAULT '{}'::text[],
  strengths TEXT[] DEFAULT '{}'::text[],
  weaknesses TEXT[] DEFAULT '{}'::text[],
  relevant_experience_summary TEXT,
  report JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT application_ai_evaluations_app_unique UNIQUE (application_id)
);

CREATE INDEX IF NOT EXISTS idx_app_ai_eval_job_score
  ON public.application_ai_evaluations (job_id, overall_score DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.application_ai_evaluations TO authenticated;
ALTER TABLE public.application_ai_evaluations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage application_ai_evaluations" ON public.application_ai_evaluations;
CREATE POLICY "Admins manage application_ai_evaluations"
  ON public.application_ai_evaluations
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Candidates read own application_ai_evaluations" ON public.application_ai_evaluations;
CREATE POLICY "Candidates read own application_ai_evaluations"
  ON public.application_ai_evaluations
  FOR SELECT
  TO authenticated
  USING (candidate_id = auth.uid());

-- 4. Scheduled Recruitment Interviews (distinct from candidate practice interview_sessions)
CREATE TABLE IF NOT EXISTS public.interviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scheduled_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  round_name VARCHAR(100) NOT NULL,
  interview_date DATE NOT NULL,
  start_time VARCHAR(20) NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 45,
  time_zone VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata (IST)',
  interview_mode VARCHAR(30) NOT NULL DEFAULT 'Online',
  meeting_url VARCHAR(500),
  interview_location VARCHAR(500),
  interviewer_name VARCHAR(255) NOT NULL,
  interviewer_email VARCHAR(255) NOT NULL,
  instructions TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'Scheduled',
  feedback TEXT,
  final_result VARCHAR(50) DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_interviews_unique_active_round
  ON public.interviews (application_id, lower(trim(round_name)))
  WHERE status NOT IN ('Cancelled', 'Completed');

CREATE INDEX IF NOT EXISTS idx_interviews_candidate_date
  ON public.interviews (candidate_id, interview_date ASC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interviews TO authenticated;
ALTER TABLE public.interviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage interviews" ON public.interviews;
CREATE POLICY "Admins manage interviews"
  ON public.interviews
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Candidates read own interviews" ON public.interviews;
CREATE POLICY "Candidates read own interviews"
  ON public.interviews
  FOR SELECT
  TO authenticated
  USING (candidate_id = auth.uid());

-- 5. In-App Notifications (Interview Schedules, Status Updates, Reschedule Decisions)
CREATE TABLE IF NOT EXISTS public.interview_notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  interview_id UUID REFERENCES public.interviews(id) ON DELETE CASCADE,
  type VARCHAR(60) NOT NULL DEFAULT 'interview_scheduled',
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_notifications_user_created
  ON public.interview_notifications (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_notifications TO authenticated;
ALTER TABLE public.interview_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage interview_notifications" ON public.interview_notifications;
CREATE POLICY "Admins manage interview_notifications"
  ON public.interview_notifications
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users read own interview_notifications" ON public.interview_notifications;
CREATE POLICY "Users read own interview_notifications"
  ON public.interview_notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own notification read status" ON public.interview_notifications;
CREATE POLICY "Users update own notification read status"
  ON public.interview_notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 6. Candidate Interview Reschedule Requests (Admin Approval Required)
CREATE TABLE IF NOT EXISTS public.interview_reschedule_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  interview_id UUID NOT NULL REFERENCES public.interviews(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_date DATE NOT NULL,
  requested_time VARCHAR(20) NOT NULL,
  requested_time_zone VARCHAR(100) DEFAULT 'Asia/Kolkata (IST)',
  reason TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  admin_response_note TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reschedule_requests_interview
  ON public.interview_reschedule_requests (interview_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_reschedule_requests TO authenticated;
ALTER TABLE public.interview_reschedule_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage interview_reschedule_requests" ON public.interview_reschedule_requests;
CREATE POLICY "Admins manage interview_reschedule_requests"
  ON public.interview_reschedule_requests
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Candidates manage own reschedule requests" ON public.interview_reschedule_requests;
CREATE POLICY "Candidates manage own reschedule requests"
  ON public.interview_reschedule_requests
  FOR SELECT
  TO authenticated
  USING (candidate_id = auth.uid());

DROP POLICY IF EXISTS "Candidates insert own reschedule requests" ON public.interview_reschedule_requests;
CREATE POLICY "Candidates insert own reschedule requests"
  ON public.interview_reschedule_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    candidate_id = auth.uid()
    AND interview_id IN (
      SELECT id FROM public.interviews WHERE candidate_id = auth.uid()
    )
  );

COMMIT;
