-- Run after the D-140 migration against fake data only; all changes roll back.
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values ('49000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'step-up@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username)
values ('49000000-0000-4000-8000-000000000001', 'fake.stepup', 'fake.stepup');
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values ('4a000000-0000-4000-8000-000000000001', '49000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal1');
insert into public.session_access_contexts (session_id, user_id, access_mode)
values ('4a000000-0000-4000-8000-000000000001', '49000000-0000-4000-8000-000000000001', 'named_remote');
insert into public.user_permissions (user_id, permission_code)
values ('49000000-0000-4000-8000-000000000001', 'users.manage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"49000000-0000-4000-8000-000000000001","session_id":"4a000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  if (select count(*) from public.user_profiles) <> 1
     or (select requires_mfa from public.get_my_access_context())
     or public.has_current_permission('users.manage')
     or exists (select 1 from public.list_managed_users()) then
    raise exception 'AAL1 ordinary access or protected denial failed';
  end if;
end $$;
set local request.jwt.claims = '{"sub":"49000000-0000-4000-8000-000000000001","session_id":"4a000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  if not public.has_current_permission('users.manage')
     or public.has_current_permission('audit.view')
     or not exists (select 1 from public.list_managed_users() where user_reference='49000000-0000-4000-8000-000000000001') then
    raise exception 'AAL2 protected permission failed';
  end if;
end $$;
reset role;
insert into public.session_revocations (session_id, user_id, reason_code)
values ('4a000000-0000-4000-8000-000000000001', '49000000-0000-4000-8000-000000000001', 'security_event');
set local role authenticated;
do $$ begin
  if (select count(*) from public.user_profiles) <> 0 or public.has_current_permission('users.manage') then
    raise exception 'Revoked AAL2 session retained access';
  end if;
end $$;
rollback;
