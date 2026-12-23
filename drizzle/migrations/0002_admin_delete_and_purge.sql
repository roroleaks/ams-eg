-- Make "Delete user" and "Apply retention" work for admins. Safe to run more than once.

-- Admins could only remove their own activity. Security records (immutable) stay protected.
DROP POLICY IF EXISTS "admins delete activity" ON public.activity_events;
CREATE POLICY "admins delete activity" ON public.activity_events
  FOR DELETE TO authenticated
  USING (immutable = false AND public.has_role(auth.uid(), 'admin'::public.app_role));

-- Permanently deletes an account and everything that belongs to it.
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- IS NOT TRUE also refuses callers for whom a check returns nothing.
  IF (public.has_role(auth.uid(), 'admin'::public.app_role) AND public.is_active_user()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete yourself';
  END IF;
  -- Deleting an account also deletes the audit entries it wrote, so accounts that hold
  -- or have used admin rights can only be suspended.
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = p_user_id AND role::text IN ('admin', 'co_admin'))
     OR EXISTS (SELECT 1 FROM public.admin_audit_logs WHERE admin_id = p_user_id) THEN
    RAISE EXCEPTION 'This account has admin rights or an admin history. Suspend it instead, so the audit log is kept.';
  END IF;

  -- These two references would otherwise block the deletion.
  UPDATE public.app_settings SET updated_by = NULL WHERE updated_by = p_user_id;
  UPDATE public.complaint_library SET built_by = NULL WHERE built_by = p_user_id;

  DELETE FROM auth.users WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;
