-- Synthetic accounts and owner binding are temporary: run only inside a rolled-back transaction.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
('f1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','import-owner@example.invalid','',now(),now()),
('f1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','import-other@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
('f1000000-0000-4000-8000-000000000001','test.import.owner','test.import.owner','TEST ONLY Import owner'),
('f1000000-0000-4000-8000-000000000002','test.import.other','test.import.other','TEST ONLY Import other');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','named_remote'),
('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','named_remote');
insert into public.designated_owner_account(owner_user_id) values ('f1000000-0000-4000-8000-000000000001') on conflict (singleton) do update set owner_user_id=excluded.owner_user_id;
set local role authenticated;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin if public.import_preview_access()<>'challenge' then raise exception 'Owner AAL1 should require MFA'; end if; end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin if public.import_preview_access()<>'ready' then raise exception 'Owner AAL2 should be allowed'; end if; end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin if public.import_preview_access()<>'denied' then raise exception 'Non-owner allowed'; end if; end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin if public.import_preview_access()<>'denied' then raise exception 'Mismatched session allowed'; end if; end $$;
reset role;
do $$ begin if has_function_privilege('anon','public.import_preview_access()','execute') then raise exception 'Anonymous access allowed'; end if; end $$;
