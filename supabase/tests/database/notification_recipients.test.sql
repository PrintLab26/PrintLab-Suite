-- Synthetic-only fixtures. Execute inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('a1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','recipient-test@example.invalid','',now(),now()),('a1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','recipient-unprivileged@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('a1000000-0000-4000-8000-000000000001','test.recipient','test.recipient','TEST ONLY Recipient'),('a1000000-0000-4000-8000-000000000002','test.recipient.noaccess','test.recipient.noaccess','TEST ONLY No Access');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),('a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','named_remote'),('a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('a1000000-0000-4000-8000-000000000001','inventory.notifications_manage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare req jsonb := jsonb_build_object('operationId','a3000000-0000-4000-8000-000000000001','recipientId','a4000000-0000-4000-8000-000000000001','action','save','email','test-only@example.invalid','enabled',true,'lowStock',true,'deliveryReminder',false,'overdueDigest',true,'receiptVariance',false); target uuid;
begin
  target:=public.manage_inventory_recipient(req);
  if target<>public.manage_inventory_recipient(req) or not exists(select 1 from public.list_inventory_recipients() where id=target and enabled and low_stock and overdue_digest and not delivery_reminder and not receipt_variance and version=1) then raise exception 'Create or retry failed'; end if;
  req:=req || '{"operationId":"a3000000-0000-4000-8000-000000000002","version":1,"receiptVariance":true,"enabled":false}'::jsonb;
  perform public.manage_inventory_recipient(req);
  if not exists(select 1 from public.list_inventory_recipients() where id=target and receipt_variance and not enabled and version=2) then raise exception 'Edit failed'; end if;
  req:=req || '{"operationId":"a3000000-0000-4000-8000-000000000003"}'::jsonb;
  begin perform public.manage_inventory_recipient(req); raise exception 'Stale update accepted'; exception when raise_exception then if sqlerrm<>'PRINTLAB_STALE_RECIPIENT' then raise; end if; end;
  req:=req || '{"operationId":"a3000000-0000-4000-8000-000000000004","action":"remove","version":2}'::jsonb;
  if public.manage_inventory_recipient(req)<>target or public.manage_inventory_recipient(req)<>target then raise exception 'Remove retry failed'; end if;
  if exists(select 1 from public.list_inventory_recipients() where id=target) then raise exception 'Removed recipient visible'; end if;
end $$;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform * from public.list_inventory_recipients(); raise exception 'AAL1 read allowed'; exception when insufficient_privilege then null; end; begin perform public.manage_inventory_recipient('{}'::jsonb); raise exception 'AAL1 write allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000002","session_id":"a2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform * from public.list_inventory_recipients(); raise exception 'Unpermitted read allowed'; exception when insufficient_privilege then null; end; begin perform public.manage_inventory_recipient('{}'::jsonb); raise exception 'Unpermitted write allowed'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.list_inventory_recipients()','execute') or has_function_privilege('anon','public.manage_inventory_recipient(jsonb)','execute') or has_table_privilege('authenticated','app_private.inventory_notification_recipients','select') then raise exception 'Direct access allowed'; end if;
  if (select count(*) from public.security_audit_events where target_type='inventory_recipient' and target_reference='a4000000-0000-4000-8000-000000000001')<>3 then raise exception 'Recipient audit missing'; end if;
end $$;
insert into public.session_revocations(session_id,user_id,reason_code) values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin begin perform * from public.list_inventory_recipients(); raise exception 'Revoked session allowed'; exception when insufficient_privilege then null; end; end $$;
reset role;
