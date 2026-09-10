REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_approve(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_approve(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.reject_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_target_standing() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_daily_run_completion() FROM PUBLIC, anon, authenticated;