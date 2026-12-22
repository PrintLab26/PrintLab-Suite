-- Synthetic-only regression for D-209. Run after the migration on an isolated
-- test database; the caller rolls everything back. All values are TEST ONLY.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
 ('e1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','owner-check-owner@example.invalid','',now(),now()),
 ('e1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','owner-check-manager@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
 ('e1000000-0000-4000-8000-000000000001','test.ownercheck.owner','test.ownercheck.owner','TEST ONLY Owner Check Owner'),
 ('e1000000-0000-4000-8000-000000000002','test.ownercheck.manager','test.ownercheck.manager','TEST ONLY Owner Check Manager');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal1'),
 ('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
 ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','named_remote'),
 ('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values
 ('e1000000-0000-4000-8000-000000000002','users.manage');
-- Replace any existing binding inside this rolled-back transaction only.
delete from public.designated_owner_account;
insert into public.designated_owner_account(owner_user_id) values ('e1000000-0000-4000-8000-000000000001');

do $$ begin
  if has_function_privilege('anon', 'public.am_i_designated_owner()', 'execute') then
    raise exception 'anon must not run am_i_designated_owner';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  if not public.am_i_designated_owner() then raise exception 'owner must be recognised'; end if;
end $$;

set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000002","session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ begin
  if public.am_i_designated_owner() then raise exception 'a user manager is not the owner'; end if;
end $$;

reset role;
insert into public.session_revocations(session_id,user_id,reason_code)
 values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','owner_requested');
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  if public.am_i_designated_owner() then raise exception 'a revoked owner session must not be recognised'; end if;
end $$;
reset role;
