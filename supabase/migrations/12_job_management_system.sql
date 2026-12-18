-- ====================================================================
-- Migration 12 (Security-Hardened): Real Job Management, Duplicate Guard,
-- Active-Only Jobs RLS, Strict Saved Jobs Ownership & Profile Role Guard
-- ====================================================================

BEGIN;

-- 1. Add missing job lifecycle & audit columns (preserving existing data/FKs)
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS posted_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.jobs
SET posted_at = COALESCE(posted_at, created_at, NOW())
WHERE posted_at IS NULL;

-- 2. Prevent duplicate job listings by normalized (company, title, location, application_url)
--    Allows same job title in different locations while treating NULL and '' URLs consistently.
DROP INDEX IF EXISTS public.idx_jobs_unique_listing;
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_unique_listing
  ON public.jobs (
    lower(trim(company)),
    lower(trim(title)),
    lower(trim(location)),
    lower(trim(COALESCE(application_url, '')))
  );

CREATE INDEX IF NOT EXISTS idx_jobs_active_posted
  ON public.jobs (is_active, posted_at DESC);

-- 3. Replace "Public Jobs Read Policy" with active & non-expired filtering;
--    preserve existing "Admin Job Manage Policy" (only create if missing).
DROP POLICY IF EXISTS "Public Jobs Read Policy" ON public.jobs;
CREATE POLICY "Public Jobs Read Policy"
  ON public.jobs
  AS PERMISSIVE
  FOR SELECT
  TO PUBLIC
  USING (
    is_active = true
    AND (expires_at IS NULL OR expires_at > NOW())
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'jobs'
      AND policyname = 'Admin Job Manage Policy'
  ) THEN
    CREATE POLICY "Admin Job Manage Policy"
      ON public.jobs
      AS PERMISSIVE
      FOR ALL
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.user_id = auth.uid()
            AND profiles.role = 'admin'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.user_id = auth.uid()
            AND profiles.role = 'admin'
        )
      );
  END IF;
END $$;

-- 4. Drop legacy permissive saved_jobs policies (including "Users access own saved_jobs_all")
--    and enforce strict ownership via both PERMISSIVE and RESTRICTIVE policies so no
--    other permissive policy can allow mixed user_id/profile_id ownership or anon access.
DROP POLICY IF EXISTS "Users access own saved_jobs_all" ON public.saved_jobs;
DROP POLICY IF EXISTS "Users access own saved jobs" ON public.saved_jobs;
DROP POLICY IF EXISTS "Users access own saved_jobs" ON public.saved_jobs;
DROP POLICY IF EXISTS "Restrict saved_jobs to strict user ownership" ON public.saved_jobs;

CREATE POLICY "Users access own saved_jobs"
  ON public.saved_jobs
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (
    (user_id IS NOT NULL OR profile_id IS NOT NULL)
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  )
  WITH CHECK (
    (user_id IS NOT NULL OR profile_id IS NOT NULL)
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "Restrict saved_jobs to strict user ownership"
  ON public.saved_jobs
  AS RESTRICTIVE
  FOR ALL
  TO PUBLIC
  USING (
    auth.uid() IS NOT NULL
    AND (user_id IS NOT NULL OR profile_id IS NOT NULL)
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (user_id IS NOT NULL OR profile_id IS NOT NULL)
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (
      profile_id IS NULL
      OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    )
  );

-- 5. Preserve existing profile INSERT/UPDATE RLS policies and prevent role self-escalation
--    via BEFORE INSERT OR UPDATE trigger (allows SQL Editor/postgres, service_role, and
--    existing DB admins; forces ordinary signups to 'candidate' and blocks role updates).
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

  -- Allow direct SQL Editor / postgres migrations and backend service_role provisioning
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
    ) INTO is_existing_admin;
  END IF;

  IF is_existing_admin THEN
    IF TG_OP = 'INSERT' AND (NEW.role IS NULL OR btrim(NEW.role) = '') THEN
      NEW.role := 'candidate';
    END IF;
    RETURN NEW;
  END IF;

  -- Ordinary authenticated/anon users must always register as 'candidate' and cannot change role
  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS NOT NULL AND btrim(NEW.role) <> '' AND lower(btrim(NEW.role)) <> 'candidate' THEN
      RAISE EXCEPTION 'Forbidden: self-assigning profile role "%" is not allowed.', NEW.role
        USING ERRCODE = '42501';
    END IF;
    NEW.role := 'candidate';
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: only administrators or service-role may modify profile role.'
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

COMMIT;
