-- Synthetic Development identities only; every change is rolled back.
begin;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
('ce360000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','task36-session-a@example.invalid','',now(),now()),
('ce360000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','task36-session-b@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
('ce360000-0000-4000-8000-000000000001','test.task36.sessiona','test.task36.sessiona','TEST ONLY Session A'),
('ce360000-0000-4000-8000-000000000002','test.task36.sessionb','test.task36.sessionb','TEST ONLY Session B');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
('cf360000-0000-4000-8000-000000000001','ce360000-0000-4000-8000-000000000001',now(),now(),now(),'aal1'),
('cf360000-0000-4000-8000-000000000002','ce360000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
('cf360000-0000-4000-8000-000000000001','ce360000-0000-4000-8000-000000000001','named_remote'),
('cf360000-0000-4000-8000-000000000002','ce360000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values
('ce360000-0000-4000-8000-000000000001','users.manage');
set local role authenticated;
do $$
declare claims text;
begin
  foreach claims in array array[
    '{"sub":"ce360000-0000-4000-8000-000000000001","session_id":"cf360000-0000-4000-8000-000000000001","aal":"aal1"}',
    '{"sub":"ce360000-0000-4000-8000-000000000002","session_id":"cf360000-0000-4000-8000-000000000002","aal":"aal2"}'
  ] loop
    perform pg_catalog.set_config('request.jwt.claims', claims, true);
    if exists(select 1 from public.list_managed_users()) or exists(select 1 from public.list_permission_definitions())
      or exists(select 1 from public.list_user_sessions('ce360000-0000-4000-8000-000000000001'))
      or public.has_current_permission('users.manage') then raise exception 'Unpermitted management read succeeded'; end if;
    if (select count(*) from public.list_my_sessions()) <> 1
      or not exists(select 1 from public.list_my_sessions() where session_reference = ((claims::jsonb)->>'session_id')::uuid)
      then raise exception 'Own-session list was not isolated'; end if;
  end loop;
  perform pg_catalog.set_config('request.jwt.claims', '{"sub":"ce360000-0000-4000-8000-000000000001","session_id":"cf360000-0000-4000-8000-000000000001","aal":"aal1"}', true);
  begin perform public.revoke_my_session('cf360000-0000-4000-8000-000000000002'); raise exception 'Other user session was revoked'; exception when insufficient_privilege then null; end;
  if not public.revoke_my_session('cf360000-0000-4000-8000-000000000001') then raise exception 'Own revocation failed'; end if;
  if exists(select 1 from public.get_my_access_context()) or exists(select 1 from public.list_my_sessions()) then raise exception 'Revoked session retained access'; end if;
end $$;
rollback;
