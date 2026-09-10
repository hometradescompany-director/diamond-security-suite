create or replace function public.claim_initial_owner()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  existing int;
begin
  if caller is null then
    return 'not_signed_in';
  end if;

  select count(*) into existing from public.user_roles where role = 'owner';
  if existing > 0 then
    return 'owner_already_exists';
  end if;

  insert into public.user_roles (user_id, role) values (caller, 'owner')
  on conflict (user_id, role) do nothing;

  insert into public.audit_events (event_kind, actor_user_id, subject, decision, detail)
  values ('authority.owner_bootstrapped', caller, 'authority_register', 'granted',
          jsonb_build_object('reason', 'first steward recorded because the register held no owner'));

  return 'owner_granted';
end;
$$;

revoke all on function public.claim_initial_owner() from public, anon;
grant execute on function public.claim_initial_owner() to authenticated;