-- Synthetic-only fixtures. Execute inside a transaction and roll back.
set local role service_role;
do $$
declare id1 bigint; id2 bigint; claimed public.email_outbox%rowtype;
begin
  id1:=public.enqueue_email('TEST-ONLY-26-1','synthetic',array['test@example.invalid'],'synthetic','{}'::jsonb,now());
  if id1<>public.enqueue_email('TEST-ONLY-26-1','synthetic',array['test@example.invalid'],'synthetic','{}'::jsonb,now()) then raise exception 'Enqueue duplicate'; end if;
  select * into claimed from public.claim_email_outbox('a5000000-0000-4000-8000-000000000001');
  if claimed.id<>id1 or claimed.status<>'processing' then raise exception 'Claim failed'; end if;
  if not public.finish_email_outbox(id1,'a5000000-0000-4000-8000-000000000001','uncertain','fake',null) then raise exception 'Finish failed'; end if;
  if exists(select 1 from public.claim_email_outbox('a5000000-0000-4000-8000-000000000002')) or public.retry_confirmed_email_failure(id1) then raise exception 'Uncertain send retried'; end if;
  id2:=public.enqueue_email('TEST-ONLY-26-2','synthetic',array['test@example.invalid'],'synthetic','{}'::jsonb,now());
  select * into claimed from public.claim_email_outbox('a5000000-0000-4000-8000-000000000003');
  if claimed.id<>id2 or not public.finish_email_outbox(id2,'a5000000-0000-4000-8000-000000000003','confirmed_failure','fake',null) or not public.retry_confirmed_email_failure(id2) then raise exception 'Confirmed failure retry failed'; end if;
  select * into claimed from public.claim_email_outbox('a5000000-0000-4000-8000-000000000004');
  if claimed.id<>id2 or not public.finish_email_outbox(id2,'a5000000-0000-4000-8000-000000000004','accepted','fake','TEST-ONLY-message') then raise exception 'Accepted send failed'; end if;
  if public.record_email_provider_event('TEST-ONLY-message','wrong@example.invalid','delivered',now()) then raise exception 'Mismatched recipient accepted'; end if;
  if not public.record_email_provider_event('TEST-ONLY-message','test@example.invalid','accepted',now()) then raise exception 'Acceptance event not recorded'; end if;
  if not public.record_email_provider_event('TEST-ONLY-message','test@example.invalid','delivered',now()) then raise exception 'Delivery event not recorded'; end if;
  if not public.record_email_provider_event('TEST-ONLY-message','test@example.invalid','delayed',now()-interval '1 minute') then raise exception 'Older event rejected'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('authenticated','public.claim_email_outbox(uuid)','execute') or has_function_privilege('anon','public.finish_email_outbox(bigint,uuid,text,text,text)','execute') then raise exception 'Public delivery access'; end if;
  if not exists(select 1 from public.email_outbox where deterministic_key='TEST-ONLY-26-1' and status='needs_review') or not exists(select 1 from public.email_outbox where deterministic_key='TEST-ONLY-26-2' and status='delivered' and provider_message_id='TEST-ONLY-message') then raise exception 'Outcomes not retained'; end if;
end $$;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('c1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','email-review@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('c1000000-0000-4000-8000-000000000001','test.email.review','test.email.review','TEST ONLY Email Review');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('c1000000-0000-4000-8000-000000000001','technical.integrations');
set local role service_role;
do $$ declare id3 bigint; claimed public.email_outbox%rowtype; begin
  id3:=public.enqueue_email('TEST-ONLY-26-3','synthetic-failure',array['test@example.invalid'],'synthetic','{}'::jsonb,now());
  select * into claimed from public.claim_email_outbox('a5000000-0000-4000-8000-000000000005');
  if claimed.id<>id3 or not public.finish_email_outbox(id3,'a5000000-0000-4000-8000-000000000005','confirmed_failure','fake',null) then raise exception 'Failure setup failed'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-4000-8000-000000000001","session_id":"c2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform * from public.list_email_review(); raise exception 'AAL1 review allowed'; exception when insufficient_privilege then null; end; begin perform * from public.list_email_delivery_status(); raise exception 'AAL1 status allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"c1000000-0000-4000-8000-000000000001","session_id":"c2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare review_id bigint; failure_id bigint; begin
  select id into review_id from public.list_email_review() where event_type='synthetic';
  if review_id is null then raise exception 'Review item not visible'; end if;
  begin perform public.review_uncertain_email(review_id,''); raise exception 'Empty reason allowed'; exception when invalid_parameter_value then null; end;
  if not public.review_uncertain_email(review_id,'TEST ONLY reviewed') then raise exception 'Reviewer approval failed'; end if;
  if public.review_uncertain_email(review_id,'TEST ONLY reviewed') then raise exception 'Repeat approval accepted'; end if;
  select id into failure_id from public.list_email_delivery_status() where event_type='synthetic-failure' and status='failed';
  if failure_id is null or not public.retry_failed_email(failure_id) or public.retry_failed_email(failure_id) then raise exception 'Protected failure retry failed'; end if;
end $$;
reset role;
do $$ begin if not exists(select 1 from public.security_audit_events where action_code='email.resend_approved' and actor_user_id='c1000000-0000-4000-8000-000000000001') then raise exception 'Approval not audited'; end if; end $$;
