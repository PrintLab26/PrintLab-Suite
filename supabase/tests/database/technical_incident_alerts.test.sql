-- Synthetic fixtures only. Run in a transaction and roll back; no email is sent.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('e5000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','technical-alert-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('e5000000-0000-4000-8000-000000000001','test.alerts','test.alerts','TEST ONLY Alerts');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('e5000000-0000-4000-8000-000000000002','e5000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('e5000000-0000-4000-8000-000000000002','e5000000-0000-4000-8000-000000000001','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('e5000000-0000-4000-8000-000000000001','system.configure'),('e5000000-0000-4000-8000-000000000001','technical.integrations');
set local role authenticated;
set local request.jwt.claims = '{"sub":"e5000000-0000-4000-8000-000000000001","session_id":"e5000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ begin begin perform * from public.list_technical_recipients(); raise exception 'AAL1 allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"e5000000-0000-4000-8000-000000000001","session_id":"e5000000-0000-4000-8000-000000000002","aal":"aal2"}';
select public.manage_technical_recipient('{"operationId":"e5000000-0000-4000-8000-000000000003","recipientId":"e5000000-0000-4000-8000-000000000004","action":"save","version":null,"email":"synthetic-alert@example.invalid","enabled":true}'::jsonb);
reset role;
insert into public.technical_events(reference_id,environment,build_version,module_name,operation_name,error_code,severity,result_code,safe_context) values ('e5000000-0000-4000-8000-000000000005','development','test','test','test','STOCK_INTEGRITY_RISK','critical','test','{}'),('e5000000-0000-4000-8000-000000000006','development','test','test','test','STOCK_INTEGRITY_RISK','critical','test','{}');
do $$ declare incident app_private.technical_incidents%rowtype; begin
  select * into incident from app_private.technical_incidents where first_reference='e5000000-0000-4000-8000-000000000005';
  if incident.repeat_count<>2 or incident.window_count<>2 or incident.first_alert_at is not null then raise exception 'Incident grouping or in-app-only policy failed'; end if;
  if (select count(*) from public.email_outbox where deterministic_key like 'technical:'||incident.id::text||':initial:%')<>0 then raise exception 'Unexpected initial email'; end if;
  if exists(select 1 from public.email_outbox where deterministic_key like 'technical:'||incident.id::text||':initial:%' and (safe_payload::text like '%synthetic-alert%' or safe_payload::text like '%password%')) then raise exception 'Alert contains unsafe data'; end if;
  update app_private.technical_incidents set window_start=now()-interval '31 minutes' where id=incident.id;
  insert into public.technical_events(reference_id,environment,build_version,module_name,operation_name,error_code,severity,result_code,safe_context) values ('e5000000-0000-4000-8000-000000000007','development','test','test','test','STOCK_INTEGRITY_RISK','critical','test','{}');
  if not exists(select 1 from app_private.technical_incidents where id=incident.id and repeat_count=3 and window_count=1) then raise exception 'Thirty-minute grouping window failed'; end if;
  perform public.queue_technical_incident_alerts(now()+interval '4 hours');
  perform public.queue_technical_incident_alerts(now()+interval '5 hours');
  if (select count(*) from public.email_outbox where deterministic_key like 'technical:'||incident.id::text||':reminder:%')<>0 then raise exception 'Unexpected reminder email'; end if;
end $$;
set local role authenticated;
do $$ declare incident_id uuid; begin
  select id into incident_id from public.list_technical_incidents() where first_reference='e5000000-0000-4000-8000-000000000005';
  if not public.resolve_technical_incident(incident_id,'confirmed_by_review') then raise exception 'Resolution failed'; end if;
  if public.resolve_technical_incident(incident_id,'confirmed_by_review') then raise exception 'Duplicate resolution allowed'; end if;
end $$;
reset role;
do $$ declare incident_id uuid; begin
  select id into incident_id from app_private.technical_incidents where first_reference='e5000000-0000-4000-8000-000000000005';
  if (select count(*) from public.email_outbox where deterministic_key like 'technical:'||incident_id::text||':recovery:%')<>0 then raise exception 'Unexpected recovery email'; end if;
  if not exists(select 1 from public.security_audit_events where actor_user_id='e5000000-0000-4000-8000-000000000001' and action_code='technical.incident.resolved') then raise exception 'Resolution audit missing'; end if;
end $$;
