-- Synthetic only: run after the reviewed migration in a transaction and roll back.
begin;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('e6000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','technical-inapp-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('e6000000-0000-4000-8000-000000000001','test.inapp.alerts','test.inapp.alerts','TEST ONLY In-app alerts');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('e6000000-0000-4000-8000-000000000002','e6000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('e6000000-0000-4000-8000-000000000002','e6000000-0000-4000-8000-000000000001','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('e6000000-0000-4000-8000-000000000001','technical.integrations');
insert into app_private.technical_incidents(environment,error_code,first_at,last_at,first_reference,last_reference,window_start,resolved_at)
select 'TEST ONLY in-app', 'STOCK_INTEGRITY_RISK', now()-interval '2 days',now()-interval '2 days',extensions.gen_random_uuid(),extensions.gen_random_uuid(),now(),now() from generate_series(1,205);
insert into app_private.technical_incidents(environment,error_code,first_at,last_at,first_reference,last_reference,window_start)
values ('TEST ONLY in-app','STOCK_INTEGRITY_RISK',now()-interval '10 days',now()-interval '10 days','e6000000-0000-4000-8000-000000000003','e6000000-0000-4000-8000-000000000003',now());
insert into app_private.technical_incidents(environment,error_code,first_at,last_at,first_reference,last_reference,window_start)
select 'TEST ONLY in-app '||n::text,'STOCK_INTEGRITY_RISK',now()-interval '1 day',now()-interval '1 day',extensions.gen_random_uuid(),extensions.gen_random_uuid(),now() from generate_series(1,105) n;
set local role authenticated;
set local request.jwt.claims = '{"sub":"e6000000-0000-4000-8000-000000000001","session_id":"e6000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ begin
  begin perform public.open_technical_incident_count(); raise exception 'AAL1 count allowed'; exception when insufficient_privilege then null; end;
  begin perform * from public.technical_incident_page(false,0,50); raise exception 'AAL1 page allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"e6000000-0000-4000-8000-000000000001","session_id":"e6000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin
  if public.open_technical_incident_count()<106 then raise exception 'Open count missing'; end if;
  if not exists(select 1 from public.technical_incident_page(false,100,100) where first_reference='e6000000-0000-4000-8000-000000000003') then raise exception 'Older open incident missing'; end if;
  if exists(select 1 from public.technical_incident_page(true,0,100) where first_reference='e6000000-0000-4000-8000-000000000003') then raise exception 'Open incident in resolved page'; end if;
end $$;
reset role;
do $$ begin
  if not exists(select 1 from public.security_audit_events where actor_user_id='e6000000-0000-4000-8000-000000000001' and action_code='technical.incidents.view') then raise exception 'Incident view audit missing'; end if;
end $$;
delete from public.user_permissions where user_id='e6000000-0000-4000-8000-000000000001' and permission_code='technical.integrations';
set local role authenticated;
do $$ begin
  begin perform public.open_technical_incident_count(); raise exception 'Unpermitted count allowed'; exception when insufficient_privilege then null; end;
  begin perform * from public.technical_incident_page(false,0,50); raise exception 'Unpermitted page allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare incident_id uuid; before_count bigint; begin
  select id into incident_id from app_private.technical_incidents where first_reference='e6000000-0000-4000-8000-000000000003';
  select count(*) into before_count from public.email_outbox;
  if app_private.enqueue_technical_incident(incident_id,'initial',now())<>0 or app_private.enqueue_technical_incident(incident_id,'recovery',now())<>0 then raise exception 'Technical email queued'; end if;
  if (select count(*) from public.email_outbox)<>before_count then raise exception 'Outbox changed'; end if;
end $$;
rollback;
