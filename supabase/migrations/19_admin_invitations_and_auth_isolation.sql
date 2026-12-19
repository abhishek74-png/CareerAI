-- ============================================================================
-- Migration 19: Admin Invitation Codes, Secure First-Admin Bootstrapping &
-- Auth Role Separation Hardening
-- Safe, transactional, idempotent. Do NOT execute automatically.
-- Preserves all existing candidate/admin accounts, profiles, and RLS policies.
-- ============================================================================

BEGIN;

-- Ensure pgcrypto is available for SHA-256 invitation hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Admin Invitations Table (single-use, hashed codes, optional email lock)
CREATE TABLE IF NOT EXISTS public.admin_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code_hash TEXT UNIQUE NOT NULL,
  invited_email VARCHAR(255),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  used_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  used_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  is_revoked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_invitations_active
  ON public.admin_invitations(code_hash)
  WHERE used_at IS NULL AND is_revoked = false;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_invitations TO authenticated;
ALTER TABLE public.admin_invitations ENABLE ROW LEVEL SECURITY;

-- Strict Admin-only RLS policies: Candidates can never read or write admin_invitations
DROP POLICY IF EXISTS "Admins manage admin_invitations" ON public.admin_invitations;
CREATE POLICY "Admins manage admin_invitations"
  ON public.admin_invitations
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 2. Harden enforce_profile_role_security() trigger to allow ONLY:
--    a) postgres / SQL Editor / service_role
--    b) existing active admins (public.is_admin())
--    c) the transaction-local flag set exclusively by SECURITY DEFINER redeem_admin_invitation()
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
  invite_verified TEXT;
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
  invite_verified := NULLIF(current_setting('careerai.admin_invite_verified', true), '');

  -- Allow SQL Editor / postgres migrations, service_role, or verified invite RPC transaction
  IF jwt_role = 'service_role'
     OR (jwt_role IS NULL AND caller_uid IS NULL)
     OR invite_verified = 'true' THEN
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

-- 3. Pre-validate an Admin invitation code safely without exposing table contents
CREATE OR REPLACE FUNCTION public.verify_admin_invite_code(
  p_code TEXT,
  p_email TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_invite RECORD;
  v_email TEXT := NULLIF(lower(btrim(COALESCE(p_email, ''))), '');
BEGIN
  IF p_code IS NULL OR length(btrim(p_code)) < 6 THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Invalid invitation code format.');
  END IF;

  v_hash := encode(extensions.digest(btrim(p_code), 'sha256'), 'hex');

  SELECT id, invited_email, used_at, expires_at, is_revoked
  INTO v_invite
  FROM public.admin_invitations
  WHERE code_hash = v_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Invitation code not found.');
  END IF;

  IF v_invite.is_revoked THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'This invitation code has been revoked.');
  END IF;

  IF v_invite.used_at IS NOT NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'This invitation code has already been redeemed.');
  END IF;

  IF v_invite.expires_at < NOW() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'This invitation code has expired.');
  END IF;

  IF v_invite.invited_email IS NOT NULL AND btrim(v_invite.invited_email) <> '' THEN
    IF v_email IS NULL OR lower(btrim(v_invite.invited_email)) <> v_email THEN
      RETURN jsonb_build_object('valid', false, 'reason', 'This invitation code is restricted to a different email address.');
    END IF;
  END IF;

  RETURN jsonb_build_object('valid', true, 'reason', 'Valid admin invitation code.');
END;
$$;

REVOKE ALL ON FUNCTION public.verify_admin_invite_code(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_admin_invite_code(TEXT, TEXT) TO anon, authenticated;

-- 4. Existing Admin RPC: create a single-use hashed Admin invitation
CREATE OR REPLACE FUNCTION public.create_admin_invitation(
  p_code TEXT,
  p_invited_email TEXT DEFAULT NULL,
  p_expires_hours INTEGER DEFAULT 48
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_hash TEXT;
  v_clean_email TEXT := NULLIF(lower(btrim(COALESCE(p_invited_email, ''))), '');
  v_hours INTEGER := LEAST(720, GREATEST(1, COALESCE(p_expires_hours, 48)));
  v_row RECORD;
BEGIN
  IF v_caller IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Only active administrators may issue admin invitations.'
      USING ERRCODE = '42501';
  END IF;

  IF p_code IS NULL OR length(btrim(p_code)) < 8 THEN
    RAISE EXCEPTION 'Invitation code must be at least 8 characters long.'
      USING ERRCODE = '22023';
  END IF;

  v_hash := encode(extensions.digest(btrim(p_code), 'sha256'), 'hex');

  INSERT INTO public.admin_invitations (code_hash, invited_email, created_by, expires_at)
  VALUES (v_hash, v_clean_email, v_caller, NOW() + make_interval(hours => v_hours))
  RETURNING id, invited_email, expires_at, created_at
  INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'invited_email', v_row.invited_email,
    'expires_at', v_row.expires_at,
    'created_at', v_row.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_admin_invitation(TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_admin_invitation(TEXT, TEXT, INTEGER) TO authenticated;

-- 5. Atomically redeem a valid Admin invitation code for the authenticated caller
CREATE OR REPLACE FUNCTION public.redeem_admin_invitation(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_auth_email TEXT;
  v_auth_name TEXT;
  v_hash TEXT;
  v_invite RECORD;
  v_profile RECORD;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required to redeem an administrator invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF p_code IS NULL OR length(btrim(p_code)) < 6 THEN
    RAISE EXCEPTION 'Invalid administrator invitation code.'
      USING ERRCODE = '22023';
  END IF;

  SELECT lower(email), COALESCE(raw_user_meta_data ->> 'full_name', split_part(email, '@', 1))
  INTO v_auth_email, v_auth_name
  FROM auth.users
  WHERE id = v_caller;

  IF v_auth_email IS NULL THEN
    RAISE EXCEPTION 'Authenticated user record not found.'
      USING ERRCODE = '42501';
  END IF;

  v_hash := encode(extensions.digest(btrim(p_code), 'sha256'), 'hex');

  SELECT *
  INTO v_invite
  FROM public.admin_invitations
  WHERE code_hash = v_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid administrator invitation code.'
      USING ERRCODE = '42501';
  END IF;

  IF v_invite.is_revoked THEN
    RAISE EXCEPTION 'This administrator invitation has been revoked.'
      USING ERRCODE = '42501';
  END IF;

  IF v_invite.used_at IS NOT NULL THEN
    RAISE EXCEPTION 'This administrator invitation has already been used.'
      USING ERRCODE = '42501';
  END IF;

  IF v_invite.expires_at < NOW() THEN
    RAISE EXCEPTION 'This administrator invitation has expired.'
      USING ERRCODE = '42501';
  END IF;

  IF v_invite.invited_email IS NOT NULL AND btrim(v_invite.invited_email) <> '' THEN
    IF lower(btrim(v_invite.invited_email)) <> v_auth_email THEN
      RAISE EXCEPTION 'This invitation code is restricted to a different email address.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE public.admin_invitations
  SET used_by = v_caller,
      used_at = NOW()
  WHERE id = v_invite.id;

  -- Mark verified inside current transaction so enforce_profile_role_security allows role='admin'
  PERFORM set_config('careerai.admin_invite_verified', 'true', true);

  INSERT INTO public.profiles (user_id, full_name, email, role, is_active)
  VALUES (v_caller, v_auth_name, v_auth_email, 'admin', true)
  ON CONFLICT (user_id) DO UPDATE
  SET role = 'admin',
      is_active = true,
      updated_at = NOW()
  RETURNING id, user_id, email, full_name, role, is_active
  INTO v_profile;

  RETURN jsonb_build_object(
    'id', v_profile.id,
    'user_id', v_profile.user_id,
    'email', v_profile.email,
    'full_name', v_profile.full_name,
    'role', v_profile.role,
    'is_active', v_profile.is_active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_admin_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_admin_invitation(TEXT) TO authenticated;

COMMIT;

-- ============================================================================
-- SECURE FIRST-ADMIN BOOTSTRAP INSTRUCTIONS (Run manually in SQL Editor ONLY
-- when authorizing your very first Administrator — NO automatic promotion):
--
-- Option A: Issue a one-time invitation code to register via /admin/register:
--   INSERT INTO public.admin_invitations (code_hash, invited_email, expires_at)
--   VALUES (
--     encode(extensions.digest('REPLACE_WITH_YOUR_STRONG_SECRET_CODE', 'sha256'), 'hex'),
--     'your-admin-email@example.com',
--     NOW() + INTERVAL '24 hours'
--   );
--
-- Option B: Authorize an existing registered account by exact email:
--   UPDATE public.profiles
--   SET role = 'admin', is_active = true
--   WHERE lower(email) = 'your-admin-email@example.com';
-- ============================================================================
