-- Synthetic fixtures only; execute together with the migration in a rollback transaction.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
('ba000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','export-owner@example.invalid','',now(),now()),
('ba000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','export-denied@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
('ba000000-0000-4000-8000-000000000001','test.history.export','test.history.export','TEST ONLY Exporter'),
('ba000000-0000-4000-8000-000000000002','test.history.denied','test.history.denied','TEST ONLY Denied');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
('bb000000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
('bb000000-0000-4000-8000-000000000002','ba000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
('bb000000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','named_remote'),
('bb000000-0000-4000-8000-000000000002','ba000000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('ba000000-0000-4000-8000-000000000001','inventory.history_export');
insert into public.material_products(id,product_kind,display_name,storage_location) values
('bc000000-0000-4000-8000-000000000001','substrate','=TEST,"quoted"','TEST'),
('bc000000-0000-4000-8000-000000000002','coating_adhesive','TEST excluded','TEST');
insert into public.inventory_movements(operation_id,product_id,movement_type,item_count_delta,before_count,after_count,actor_user_id,actor_context)
values ('bd000000-0000-4000-8000-000000000001','bc000000-0000-4000-8000-000000000001','opening',1,0,1,'ba000000-0000-4000-8000-000000000001','named_user'),
('bd000000-0000-4000-8000-000000000002','bc000000-0000-4000-8000-000000000002','opening',1,0,1,'ba000000-0000-4000-8000-000000000001','named_user');
set local role authenticated;
set local request.jwt.claims = '{"sub":"ba000000-0000-4000-8000-000000000001","session_id":"bb000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  begin perform public.export_inventory_history(null,null,null,null,null,null,'be000000-0000-4000-8000-000000000001'); raise exception 'AAL1 export allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"ba000000-0000-4000-8000-000000000002","session_id":"bb000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin
  begin perform public.export_inventory_history(null,null,null,null,null,null,'be000000-0000-4000-8000-000000000001'); raise exception 'Unpermitted export allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"ba000000-0000-4000-8000-000000000001","session_id":"bb000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare result text; begin
  result := public.export_inventory_history('bc000000-0000-4000-8000-000000000001','substrate','opening',null,null,null,'be000000-0000-4000-8000-000000000001');
  if result not like '%''=TEST,%' or result not like '%""quoted""%' or result like '%TEST excluded%' or result not like '%TEST ONLY Exporter%' then raise exception 'CSV contents or filtering failed'; end if;
  result := public.export_inventory_history('bc000000-0000-4000-8000-000000000001',null,null,null,'2099-01-01 00:00:00+00',null,'be000000-0000-4000-8000-000000000003');
  if result like '%TEST ONLY Exporter%' then raise exception 'Date filter failed'; end if;
  begin perform public.export_inventory_history(null,'invalid',null,null,null,null,'be000000-0000-4000-8000-000000000002'); raise exception 'Invalid filter allowed'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
insert into public.session_revocations(session_id,user_id,reason_code)
values ('bb000000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
set local request.jwt.claims = '{"sub":"ba000000-0000-4000-8000-000000000001","session_id":"bb000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  begin perform public.export_inventory_history(null,null,null,null,null,null,'be000000-0000-4000-8000-000000000004'); raise exception 'Revoked session export allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.export_inventory_history(uuid,text,text,text,timestamptz,timestamptz,uuid)','execute') then raise exception 'Anonymous export allowed'; end if;
  if app_private.history_csv_cell(E'\tunsafe',true) not like '"''%' or app_private.history_csv_cell('-2',false) <> '"-2"' then raise exception 'CSV cell safety failed'; end if;
  if (select count(*) from public.security_audit_events where actor_user_id='ba000000-0000-4000-8000-000000000001' and action_code='inventory.history.exported' and target_reference='be000000-0000-4000-8000-000000000001' and safe_metadata->>'format'='csv') <> 1 then raise exception 'Export audit missing'; end if;
  if exists(select 1 from public.security_audit_events where target_reference='be000000-0000-4000-8000-000000000004' and action_code='inventory.history.exported') then raise exception 'Denied export was audited as successful'; end if;
end $$;
