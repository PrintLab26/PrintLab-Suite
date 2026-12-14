-- Fake records and assertions are always rolled back.
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values ('47000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'mfa-gate@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username)
values ('47000000-0000-4000-8000-000000000001', 'fake.mfa.gate', 'fake.mfa.gate');
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values ('48000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000001',
  now(), now(), now(), 'aal1');
insert into public.session_access_contexts (session_id, user_id, access_mode)
values ('48000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000001', 'named_onsite');
insert into public.permission_definitions (code, description, is_protected)
values ('test.unprotected', 'Synthetic unprotected permission', false);
insert into public.user_permissions (user_id, permission_code)
values ('47000000-0000-4000-8000-000000000001', 'test.unprotected');

set local role authenticated;
set local request.jwt.claims = '{"sub":"47000000-0000-4000-8000-000000000001","session_id":"48000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  if (select requires_mfa from public.get_my_access_context())
     or (select count(*) from public.user_profiles) <> 1
     or not public.has_current_permission('test.unprotected') then
    raise exception 'Password-only ordinary access failed';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"47000000-0000-4000-8000-000000000001","session_id":"48000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  if (select count(*) from public.user_profiles) <> 1
     or not public.has_current_permission('test.unprotected') then
    raise exception 'AAL2 named session was denied';
  end if;
end $$;
rollback;
