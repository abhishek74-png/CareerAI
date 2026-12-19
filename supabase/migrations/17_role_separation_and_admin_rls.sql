-- =========================================================================
-- Migration 17: Admin & Candidate Role Separation, Admin Read/Content RLS,
-- Candidate Account Lifecycle Status & Job Category Support
-- Safe, transactional, idempotent. Do NOT execute without user review.
-- =========================================================================

BEGIN;

-- 1. Optional lifecycle / taxonomy columns (preserving existing rows & defaults)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Engineering';

UPDATE public.jobs
SET category = COALESCE(NULLIF(btrim(category), ''), 'Engineering')
WHERE category IS NULL OR btrim(category) = '';

-- 2. Non-recursive Security-Definer helper to verify verified admin role
--    Avoids RLS infinite recursion when policies on public.profiles check admin role.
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

-- 3. Prevent role or status self-escalation on public.profiles
CREATE OR REPLACE FUNCTION public.enforce_profile_role_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT;
  caller_uid UUID;
  is_existing_admin BOOLEAN := FALSE;
BEGIN
  jwt_role := NULLIF(current_setting('request.jwt.claim.role', true), '');
  IF jwt_role IS NULL THEN
    BEGIN
      jwt_role := NULLIF((current_setting('request.jwt.claims', true)::jsonb ->> 'role'), '');
    EXCEPTION WHEN OTHERS THEN
      jwt_role := NULL;
    END;
  END IF;

  caller_uid := auth.uid();

  -- Allow SQL Editor / postgres migrations and backend service_role provisioning
  IF jwt_role = 'service_role' OR (jwt_role IS NULL AND caller_uid IS NULL) THEN
    IF TG_OP = 'INSERT' AND (NEW.role IS NULL OR btrim(NEW.role) = '') THEN
      NEW.role := 'candidate';
    END IF;
    RETURN NEW;
  END IF;

  IF caller_uid IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.user_id = caller_uid
        AND p.role = 'admin'
        AND COALESCE(p.is_active, true) = true
    ) INTO is_existing_admin;
  END IF;

  IF is_existing_admin THEN
    IF TG_OP = 'INSERT' AND (NEW.role IS NULL OR btrim(NEW.role) = '') THEN
      NEW.role := 'candidate';
    END IF;
    RETURN NEW;
  END IF;

  -- Ordinary users always receive 'candidate' on INSERT and cannot modify role or is_active on UPDATE
  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS NOT NULL AND btrim(NEW.role) <> '' AND lower(btrim(NEW.role)) <> 'candidate' THEN
      RAISE EXCEPTION 'Forbidden: self-assigning profile role "%" is not allowed.', NEW.role
        USING ERRCODE = '42501';
    END IF;
    NEW.role := 'candidate';
    NEW.is_active := true;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: only administrators or service-role may modify profile role.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Forbidden: only administrators may change account active status.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_profile_role_security ON public.profiles;
CREATE TRIGGER trg_enforce_profile_role_security
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_role_security();

-- 4. Admin read/management RLS policies (preserving all existing candidate isolation)
-- Profiles: admins can view all candidate accounts and update status
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Admins can read all profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update candidate profiles" ON public.profiles;
CREATE POLICY "Admins can update candidate profiles"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Applications, Resumes, Resume Analyses, Interview Sessions: admin read for platform analytics
DROP POLICY IF EXISTS "Admins can read all applications" ON public.applications;
CREATE POLICY "Admins can read all applications"
  ON public.applications
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all resume_analysis" ON public.resume_analysis;
CREATE POLICY "Admins can read all resume_analysis"
  ON public.resume_analysis
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all resumes" ON public.resumes;
CREATE POLICY "Admins can read all resumes"
  ON public.resumes
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all interview_sessions" ON public.interview_sessions;
CREATE POLICY "Admins can read all interview_sessions"
  ON public.interview_sessions
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Career Roles & Skills Platform Content: admin CRUD management (candidates retain SELECT only)
DROP POLICY IF EXISTS "Admin Career Roles Manage Policy" ON public.career_roles;
CREATE POLICY "Admin Career Roles Manage Policy"
  ON public.career_roles
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin Skills Manage Policy" ON public.skills;
CREATE POLICY "Admin Skills Manage Policy"
  ON public.skills
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

COMMIT;
