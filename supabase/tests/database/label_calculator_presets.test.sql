-- Synthetic-only security test. Run only after applying the draft migration to
-- an explicitly approved isolated test database. Everything is rolled back.
begin;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
 ('a1010000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','label-manager@example.invalid','',now(),now()),
 ('a1010000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','label-operator@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
 ('a1010000-0000-4000-8000-000000000001','test.label.manager','test.label.manager','TEST ONLY Label Manager'),
 ('a1010000-0000-4000-8000-000000000002','test.label.operator','test.label.operator','TEST ONLY Label Operator');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('a2010000-0000-4000-8000-000000000001','a1010000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
 ('a2010000-0000-4000-8000-000000000002','a1010000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
 ('a2010000-0000-4000-8000-000000000001','a1010000-0000-4000-8000-000000000001','named_remote'),
 ('a2010000-0000-4000-8000-000000000002','a1010000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('a1010000-0000-4000-8000-000000000001','calculator.label_presets_manage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1010000-0000-4000-8000-000000000001","session_id":"a2010000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare target uuid;
begin
  target := public.save_label_calculator_preset(null,null,'TEST ONLY label preset',8,240,15,'standard',true);
  if not exists(select 1 from public.list_label_calculator_presets(false) p where p.id=target and p.version=1 and p.active) then raise exception 'Create or active listing failed'; end if;
  begin perform public.save_label_calculator_preset(null,null,'TEST ONLY unequal',6,25,18,'standard',true); raise exception 'Unequal insert was accepted'; exception when check_violation then null; end;
  begin perform public.save_label_calculator_preset(target,1,'TEST ONLY unequal edit',6,25,18,'standard',true); raise exception 'Unequal edit was accepted'; exception when check_violation then null; end;
  perform public.save_label_calculator_preset(target,1,'TEST ONLY label preset',6,24,18,'penta-petit',true);
  if not exists(select 1 from public.list_label_calculator_presets(true) p where p.id=target and p.version=2 and p.calculation_type='penta-petit') then raise exception 'Edit failed'; end if;
  begin perform public.save_label_calculator_preset(target,1,'TEST ONLY stale',8,240,15,'standard',true); raise exception 'Stale update accepted'; exception when raise_exception then if sqlerrm<>'PRINTLAB_STALE_PRESET' then raise; end if; end;
  begin perform public.save_label_calculator_preset(null,null,'TEST ONLY invalid',0,240,15,'standard',true); raise exception 'Invalid input accepted'; exception when invalid_parameter_value then null; end;
  perform public.save_label_calculator_preset(target,2,'TEST ONLY label preset',6,24,18,'penta-petit',false);
  if exists(select 1 from public.list_label_calculator_presets(false) p where p.id=target) or not exists(select 1 from public.list_label_calculator_presets(true) p where p.id=target and not p.active) then raise exception 'Deactivation failed'; end if;
end $$;
set local request.jwt.claims = '{"sub":"a1010000-0000-4000-8000-000000000001","session_id":"a2010000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  perform * from public.list_label_calculator_presets(false);
  begin perform * from public.list_label_calculator_presets(true); raise exception 'AAL1 protected read allowed'; exception when insufficient_privilege then null; end;
  begin perform public.save_label_calculator_preset(null,null,'TEST ONLY denied',8,240,15,'standard',true); raise exception 'AAL1 write allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"a1010000-0000-4000-8000-000000000002","session_id":"a2010000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin
  perform * from public.list_label_calculator_presets(false);
  begin perform * from public.list_label_calculator_presets(true); raise exception 'Unpermitted protected read allowed'; exception when insufficient_privilege then null; end;
  begin perform public.save_label_calculator_preset(null,null,'TEST ONLY denied',8,240,15,'standard',true); raise exception 'Unpermitted write allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.list_label_calculator_presets(boolean)','execute') or has_function_privilege('anon','public.save_label_calculator_preset(uuid,bigint,text,integer,integer,integer,text,boolean)','execute') or has_table_privilege('authenticated','app_private.label_calculator_presets','select') then raise exception 'Direct access allowed'; end if;
  if (select count(*) from public.security_audit_events where target_type='label_preset' and actor_user_id='a1010000-0000-4000-8000-000000000001')<>3 then raise exception 'Preset audit missing'; end if;
end $$;
insert into public.session_revocations(session_id,user_id,reason_code) values ('a2010000-0000-4000-8000-000000000001','a1010000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1010000-0000-4000-8000-000000000001","session_id":"a2010000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin begin perform * from public.list_label_calculator_presets(false); raise exception 'Revoked session allowed'; exception when insufficient_privilege then null; end; end $$;
rollback;
