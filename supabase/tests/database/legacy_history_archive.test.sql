-- Synthetic-only fixtures. Execute inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('f6000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','archive-owner@example.invalid','',now(),now()),('f6000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','archive-other@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('f6000000-0000-4000-8000-000000000001','test.archive.owner','test.archive.owner','TEST ONLY Archive owner'),('f6000000-0000-4000-8000-000000000002','test.archive.other','test.archive.other','TEST ONLY Archive other');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('f7000000-0000-4000-8000-000000000001','f6000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),('f7000000-0000-4000-8000-000000000002','f6000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('f7000000-0000-4000-8000-000000000001','f6000000-0000-4000-8000-000000000001','named_remote'),('f7000000-0000-4000-8000-000000000002','f6000000-0000-4000-8000-000000000002','named_remote');
insert into public.designated_owner_account(owner_user_id) values ('f6000000-0000-4000-8000-000000000001') on conflict (singleton) do update set owner_user_id=excluded.owner_user_id;
set local role authenticated;
set local request.jwt.claims = '{"sub":"f6000000-0000-4000-8000-000000000002","session_id":"f7000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform * from public.list_legacy_history_archives(); raise exception 'Non-owner allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"f6000000-0000-4000-8000-000000000001","session_id":"f7000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform * from public.list_legacy_history_archives(); raise exception 'AAL1 allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"f6000000-0000-4000-8000-000000000001","session_id":"f7000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare archive_id uuid:='f8000000-0000-4000-8000-000000000001'; source bytea:=convert_to(E'category,product,amount\nTEST ONLY,synthetic,3\n','UTF8'); result record; begin
  if public.archive_legacy_history(archive_id,'2026-01-02','synthetic.csv',source)<>archive_id or public.archive_legacy_history(archive_id,'2026-01-02','synthetic.csv',source)<>archive_id then raise exception 'Archive or retry failed'; end if;
  select * into result from public.read_legacy_history_archive(archive_id);
  if result.original_filename<>'synthetic.csv' or decode(result.file_base64,'base64')<>source then raise exception 'Original bytes not retained'; end if;
  if not exists(select 1 from public.list_legacy_history_archives() a where a.id=archive_id and a.source_date='2026-01-02') then raise exception 'Archive list missing'; end if;
  begin perform public.archive_legacy_history(archive_id,'2026-01-03','synthetic.csv',source); raise exception 'Conflicting retry allowed'; exception when invalid_parameter_value then null; end;
  begin perform public.archive_legacy_history('f8000000-0000-4000-8000-000000000002','2026-01-02','bad.txt',source); raise exception 'Invalid filename allowed'; exception when invalid_parameter_value then null; end;
  begin perform * from app_private.legacy_history_archives; raise exception 'Direct access allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.read_legacy_history_archive(uuid)','execute') then raise exception 'Anonymous access allowed'; end if;
  if (select count(*) from public.security_audit_events where actor_user_id='f6000000-0000-4000-8000-000000000001' and action_code in ('inventory.legacy_archive.created','inventory.legacy_archive.exported'))<>2 then raise exception 'Archive audit missing'; end if;
  if exists(select 1 from public.inventory_movements where actor_user_id='f6000000-0000-4000-8000-000000000001') then raise exception 'Archive created a stock movement'; end if;
  begin delete from app_private.legacy_history_archives where id='f8000000-0000-4000-8000-000000000001'; raise exception 'Archive deletion allowed'; exception when sqlstate '55000' then null; end;
end $$;
