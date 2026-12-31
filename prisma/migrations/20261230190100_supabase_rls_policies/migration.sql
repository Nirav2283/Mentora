-- Migration: 20261230190100_supabase_rls_policies
-- Purpose: Enable Supabase PostgreSQL Row Level Security (RLS) on all protected tables,
--          revoke broad anon/authenticated PostgREST privileges, and define tenant-aware policies.
--
-- IMPORTANT BEFORE APPLYING:
-- 1. First create/verify a dedicated non-superuser, non-BYPASSRLS runtime role (e.g. `mentora_app`)
--    and update DATABASE_URL only AFTER testing on an isolated staging copy.
-- 2. Because Mentora uses custom cookie sessions via Prisma (not Supabase Auth JWTs),
--    Prisma routes MUST pass `SET LOCAL app.college_id = ...` / `SET LOCAL app.user_role = ...`
--    inside a transaction for tenant-scoped queries BEFORE enabling FORCE ROW LEVEL SECURITY
--    for the runtime role.
-- 3. Enabling RLS + revoking `anon`/`authenticated` grants IMMEDIATELY blocks direct Supabase
--    Data API (PostgREST) leaks without breaking Prisma if Prisma uses a separate trusted role.

-- Step 1: Revoke direct PostgREST access for public Supabase roles (safe default-deny)
DO $$
DECLARE
  r RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
  END IF;
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
  END LOOP;
END $$;

-- Step 2: Helper functions reading transaction-local session context
CREATE OR REPLACE FUNCTION public.mentora_current_college_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.college_id', true), '')::INTEGER;
$$;

CREATE OR REPLACE FUNCTION public.mentora_current_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_role', true), '');
$$;

-- Step 3: Tenant-isolated policies (deny-by-default if no session context is set)
DROP POLICY IF EXISTS colleges_tenant_isolation ON public."Colleges";
CREATE POLICY colleges_tenant_isolation ON public."Colleges"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS college_settings_tenant_isolation ON public."CollegeSettings";
CREATE POLICY college_settings_tenant_isolation ON public."CollegeSettings"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS institutes_tenant_isolation ON public."Institutes";
CREATE POLICY institutes_tenant_isolation ON public."Institutes"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS departments_tenant_isolation ON public."Departments";
CREATE POLICY departments_tenant_isolation ON public."Departments"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS users_tenant_isolation ON public."Users";
CREATE POLICY users_tenant_isolation ON public."Users"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS students_tenant_isolation ON public."Students";
CREATE POLICY students_tenant_isolation ON public."Students"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS mentors_tenant_isolation ON public."Mentors";
CREATE POLICY mentors_tenant_isolation ON public."Mentors"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS student_mentors_tenant_isolation ON public."StudentMentors";
CREATE POLICY student_mentors_tenant_isolation ON public."StudentMentors"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS mentoring_sessions_tenant_isolation ON public."MentoringSessions";
CREATE POLICY mentoring_sessions_tenant_isolation ON public."MentoringSessions"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."StudentMentors" sm
      WHERE sm."StudentMentorID" = "MentoringSessions"."StudentMentorID"
        AND sm."CollegeID" = public.mentora_current_college_id()
    )
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."StudentMentors" sm
      WHERE sm."StudentMentorID" = "MentoringSessions"."StudentMentorID"
        AND sm."CollegeID" = public.mentora_current_college_id()
    )
  );

DROP POLICY IF EXISTS pre_mentoring_intakes_tenant_isolation ON public."PreMentoringIntakes";
CREATE POLICY pre_mentoring_intakes_tenant_isolation ON public."PreMentoringIntakes"
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  )
  WITH CHECK (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

-- Step 4: Super Admin / Platform-only tables
DROP POLICY IF EXISTS billing_orders_super_admin_or_tenant_read ON public."BillingOrders";
CREATE POLICY billing_orders_super_admin_or_tenant_read ON public."BillingOrders"
  FOR SELECT
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS billing_orders_super_admin_write ON public."BillingOrders";
CREATE POLICY billing_orders_super_admin_write ON public."BillingOrders"
  FOR ALL
  USING (public.mentora_current_role() = 'SUPER_ADMIN')
  WITH CHECK (public.mentora_current_role() = 'SUPER_ADMIN');

DROP POLICY IF EXISTS manual_payments_super_admin_only ON public."ManualPayments";
CREATE POLICY manual_payments_super_admin_only ON public."ManualPayments"
  FOR ALL
  USING (public.mentora_current_role() = 'SUPER_ADMIN')
  WITH CHECK (public.mentora_current_role() = 'SUPER_ADMIN');

DROP POLICY IF EXISTS subscription_terms_tenant_read ON public."SubscriptionTerms";
CREATE POLICY subscription_terms_tenant_read ON public."SubscriptionTerms"
  FOR SELECT
  USING (
    public.mentora_current_role() = 'SUPER_ADMIN'
    OR "CollegeID" = public.mentora_current_college_id()
  );

DROP POLICY IF EXISTS subscription_terms_super_admin_write ON public."SubscriptionTerms";
CREATE POLICY subscription_terms_super_admin_write ON public."SubscriptionTerms"
  FOR ALL
  USING (public.mentora_current_role() = 'SUPER_ADMIN')
  WITH CHECK (public.mentora_current_role() = 'SUPER_ADMIN');

DROP POLICY IF EXISTS audit_logs_super_admin_only ON public."SubscriptionAuditLogs";
CREATE POLICY audit_logs_super_admin_only ON public."SubscriptionAuditLogs"
  FOR ALL
  USING (public.mentora_current_role() = 'SUPER_ADMIN')
  WITH CHECK (public.mentora_current_role() = 'SUPER_ADMIN');

-- Step 5: Credential / Auth tables — server-only (no direct anon/authenticated access)
DROP POLICY IF EXISTS user_passwords_deny_all ON public."UserPasswords";
CREATE POLICY user_passwords_deny_all ON public."UserPasswords"
  USING (public.mentora_current_role() = 'SYSTEM')
  WITH CHECK (public.mentora_current_role() = 'SYSTEM');

DROP POLICY IF EXISTS user_sessions_deny_all ON public."UserSessions";
CREATE POLICY user_sessions_deny_all ON public."UserSessions"
  USING (public.mentora_current_role() = 'SYSTEM')
  WITH CHECK (public.mentora_current_role() = 'SYSTEM');

DROP POLICY IF EXISTS login_otps_deny_all ON public."LoginOtps";
CREATE POLICY login_otps_deny_all ON public."LoginOtps"
  USING (public.mentora_current_role() = 'SYSTEM')
  WITH CHECK (public.mentora_current_role() = 'SYSTEM');

DROP POLICY IF EXISTS reset_tokens_deny_all ON public."PasswordResetTokens";
CREATE POLICY reset_tokens_deny_all ON public."PasswordResetTokens"
  USING (public.mentora_current_role() = 'SYSTEM')
  WITH CHECK (public.mentora_current_role() = 'SYSTEM');

DROP POLICY IF EXISTS verify_tokens_deny_all ON public."EmailVerificationTokens";
CREATE POLICY verify_tokens_deny_all ON public."EmailVerificationTokens"
  USING (public.mentora_current_role() = 'SYSTEM')
  WITH CHECK (public.mentora_current_role() = 'SYSTEM');

DROP POLICY IF EXISTS google_accounts_deny_all ON public."UserGoogleAccounts";
CREATE POLICY google_accounts_deny_all ON public."UserGoogleAccounts"
  USING (public.mentora_current_role() = 'SYSTEM')
  WITH CHECK (public.mentora_current_role() = 'SYSTEM');

-- Step 6: Public read-only catalog/lookup tables
DROP POLICY IF EXISTS subscription_plans_public_read ON public."SubscriptionPlans";
CREATE POLICY subscription_plans_public_read ON public."SubscriptionPlans"
  FOR SELECT USING ("IsPublished" = 1 OR public.mentora_current_role() = 'SUPER_ADMIN');

-- Step 7: Storage bucket privacy enforcement (run in Supabase SQL editor)
-- UPDATE storage.buckets SET public = false WHERE id = 'profile-images';
