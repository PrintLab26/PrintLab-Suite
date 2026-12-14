-- Synthetic fixtures. Run only inside a transaction that will be rolled back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('81000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','offline-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('81000000-0000-4000-8000-000000000001','test.offline','test.offline','Test Offline');
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('81000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','offline-unprivileged@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('81000000-0000-4000-8000-000000000002','test.offline.noaccess','test.offline.noaccess','Test Offline No Access');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('82000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','named_remote');
insert into public.material_products(id,product_kind,display_name,storage_location) values ('83000000-0000-4000-8000-000000000001','substrate','Synthetic offline test','Test');
insert into public.substrate_specifications(product_id,width_mm) values ('83000000-0000-4000-8000-000000000001',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('84000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001',4000,1);
insert into public.inventory_orders(id,product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date) values ('86000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001',3,4000,current_date);
insert into public.material_qr_pairs(id,product_id,receive_id,pick_id,operation_id,created_by) values ('87000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000001','88000000-0000-4000-8000-000000000002','89000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001');
insert into public.user_permissions(user_id,permission_code) values ('81000000-0000-4000-8000-000000000001','inventory.offline_review');
set local role authenticated;
set local request.jwt.claims = '{"sub":"81000000-0000-4000-8000-000000000001","session_id":"82000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare capture jsonb := jsonb_build_object('operationId','85000000-0000-4000-8000-000000000001','userId','81000000-0000-4000-8000-000000000001','sessionId','82000000-0000-4000-8000-000000000001','productId','83000000-0000-4000-8000-000000000001','productKind','substrate','productVersion',1,'action','pick','count',1,'groupId','84000000-0000-4000-8000-000000000001','length',4000);
  a jsonb; b jsonb; conflict jsonb;
begin
  a := public.sync_offline_movement(capture); b := public.sync_offline_movement(capture);
  if a <> b or a->>'status' <> 'synced' or (select full_roll_count from public.substrate_stock_groups where id='84000000-0000-4000-8000-000000000001')<>0 then raise exception 'Duplicate sync or stock failed'; end if;
  conflict := jsonb_set(capture,'{operationId}','"85000000-0000-4000-8000-000000000002"');
  begin perform public.sync_offline_movement(conflict); raise exception 'Empty stock accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.cancel_offline_movement(capture); raise exception 'Synced operation cancelled'; exception when invalid_parameter_value then null; end;
  a := public.cancel_offline_movement(conflict); b := public.cancel_offline_movement(conflict);
  if a<>b or a->>'status'<>'cancelled' then raise exception 'Cancellation retry failed'; end if;
  begin perform public.sync_offline_movement(conflict); raise exception 'Cancelled operation accepted'; exception when invalid_parameter_value then null; end;
  conflict := jsonb_set(conflict,'{sessionId}','"82000000-0000-4000-8000-000000000002"');
  begin perform public.sync_offline_movement(conflict); raise exception 'Different capture session accepted'; exception when insufficient_privilege then null; end;
end $$;
do $$
declare capture jsonb := jsonb_build_object('operationId','85000000-0000-4000-8000-000000000005','userId','81000000-0000-4000-8000-000000000001','sessionId','82000000-0000-4000-8000-000000000001','productId','83000000-0000-4000-8000-000000000001','productKind','substrate','productVersion',1,'action','receive','count',2,'length',4000,'orderId','86000000-0000-4000-8000-000000000001','orderRemaining',3,'orderLength',4000,'qrId','88000000-0000-4000-8000-000000000001'); a jsonb;
begin
  a := public.sync_offline_movement(capture);
  if a<>public.sync_offline_movement(capture) or (select full_roll_count from public.substrate_stock_groups where id='84000000-0000-4000-8000-000000000001')<>2
    or (select received_count from public.inventory_orders where id='86000000-0000-4000-8000-000000000001')<>2
    or not exists(select 1 from public.inventory_receipts where movement_id=(a->>'movementId')::bigint and remaining_before=3) then raise exception 'Receive, order variance, or retry failed'; end if;
  capture := jsonb_set(capture,'{operationId}','"85000000-0000-4000-8000-000000000006"');
  begin perform public.sync_offline_movement(capture); raise exception 'Stale order accepted'; exception when invalid_parameter_value then null; end;
  capture := jsonb_set(capture,'{orderRemaining}','1');
  capture := jsonb_set(capture,'{qrId}','"88000000-0000-4000-8000-000000000002"');
  begin perform public.sync_offline_movement(capture); raise exception 'Wrong action QR accepted'; exception when invalid_parameter_value then null; end;
end $$;
set local request.jwt.claims = '{"sub":"81000000-0000-4000-8000-000000000001","session_id":"82000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform public.cancel_offline_movement('{"operationId":"85000000-0000-4000-8000-000000000003"}'::jsonb); raise exception 'Cancellation without MFA accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"81000000-0000-4000-8000-000000000002","session_id":"82000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform public.cancel_offline_movement('{"operationId":"85000000-0000-4000-8000-000000000003"}'::jsonb); raise exception 'Cancellation without permission accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.sync_offline_movement(jsonb)','execute') or has_function_privilege('anon','public.cancel_offline_movement(jsonb)','execute') then raise exception 'Anonymous offline operation allowed'; end if;
  if not exists(select 1 from public.security_audit_events where action_code='inventory.offline.cancelled' and target_reference='85000000-0000-4000-8000-000000000002') then raise exception 'Missing cancellation audit'; end if;
end $$;
insert into public.session_revocations(session_id,user_id,reason_code) values ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
set local request.jwt.claims = '{"sub":"81000000-0000-4000-8000-000000000001","session_id":"82000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin begin perform public.sync_offline_movement('{"operationId":"85000000-0000-4000-8000-000000000004","userId":"81000000-0000-4000-8000-000000000001","sessionId":"82000000-0000-4000-8000-000000000001"}'::jsonb); raise exception 'Revoked session accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
