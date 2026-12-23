-- Make account suspension effective in the database itself. Safe to run more than once.

-- True unless the signed-in user's profile is suspended or deleted. SECURITY DEFINER so
-- that it can be used in the rules of the profiles table without calling itself.
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status <> 'active'
  )
$$;
REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

-- Admins had no rule allowing them to change another user's profile, so "Suspend"
-- silently changed nothing. protect_profile_role_status still guards role and status.
DROP POLICY IF EXISTS "admins update profiles" ON public.profiles;
CREATE POLICY "admins update profiles" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Restrictive rules are combined with AND, so they apply on top of every existing rule.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'activity_events', 'admin_audit_logs', 'app_settings', 'complaint_library',
    'document_chunks', 'documents', 'favorites', 'guest_events', 'indexing_logs',
    'search_analytics', 'search_history', 'user_permissions', 'user_roles', 'user_sessions'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "active accounts only" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "active accounts only" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated '
      'USING ((SELECT public.is_active_user())) WITH CHECK ((SELECT public.is_active_user()))', t);
  END LOOP;
END;
$$;

-- A suspended user may still read their own profile, so the app can explain why it is closed.
DROP POLICY IF EXISTS "active accounts only" ON public.profiles;
CREATE POLICY "active accounts only" ON public.profiles AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (id = auth.uid() OR (SELECT public.is_active_user()))
  WITH CHECK ((SELECT public.is_active_user()));

-- The admin user list bypasses the rules above, so its own check must include status.
CREATE OR REPLACE FUNCTION public.can_view_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text IN ('admin', 'co_admin')
  ) AND NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = _user_id AND status <> 'active'
  )
$$;
