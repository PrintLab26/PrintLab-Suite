-- Synthetic-only fixtures. Execute inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('e1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','technical-test@example.invalid','',now(),now()),('e1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','technical-denied@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('e1000000-0000-4000-8000-000000000001','test.technical','test.technical','TEST ONLY Technical'),('e1000000-0000-4000-8000-000000000002','test.technical.denied','test.technical.denied','TEST ONLY Denied');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','named_remote'),('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('e1000000-0000-4000-8000-000000000001','technical.integrations');
insert into public.technical_events(reference_id,environment,build_version,module_name,operation_name,error_code,severity,result_code,safe_context) values ('e3000000-0000-4000-8000-000000000001','development','synthetic-secret','unsafe-secret','unsafe-secret','STOCK_INTEGRITY_RISK','critical','unsafe-secret','{"secret":"must not appear"}');
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform * from public.read_technical_events('view',null,null,null,null,0,100,null); raise exception 'AAL1 allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000002","session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform * from public.read_technical_events('view',null,null,null,null,0,100,null); raise exception 'Unpermitted access'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare row record; begin
  select * into row from public.read_technical_events('view','critical','development',null,'e3000000-0000-4000-8000-000000000001',0,100,null);
  if row.reference_id is null or row.module_name<>'[redacted]' or row.build_version<>'[redacted]' or row.operation_name<>'[redacted]' or row.result_code<>'[redacted]' then raise exception 'Event redaction failed'; end if;
  perform * from public.read_technical_events('export',null,null,null,'e3000000-0000-4000-8000-000000000001',0,100,'e4000000-0000-4000-8000-000000000001');
  begin perform * from public.technical_events; raise exception 'Direct access allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.read_technical_events(text,text,text,text,uuid,integer,integer,uuid)','execute') then raise exception 'Anonymous read allowed'; end if;
  if (select count(*) from public.security_audit_events where actor_user_id='e1000000-0000-4000-8000-000000000001' and action_code in ('technical.events.view','technical.events.export'))<>2 then raise exception 'View/export audit missing'; end if;
end $$;
