-- Synthetic only; runner wraps migration and fixtures in a rollback.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
('b1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','herma-operator@example.invalid','',now(),now()),
('b1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','herma-reviewer@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
('b1000000-0000-4000-8000-000000000001','herma.operator','herma.operator','TEST ONLY operator'),
('b1000000-0000-4000-8000-000000000002','herma.reviewer','herma.reviewer','TEST ONLY reviewer');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
('b2000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','named_remote'),
('b2000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002','named_remote');
insert into app_private.herma_preparations(id,user_id,session_id,prepared_at) values
('b7000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',now()),
('b7000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',now()-interval '8 days');
insert into public.user_permissions(user_id,permission_code) values
('b1000000-0000-4000-8000-000000000002','inventory.offline_review'),
('b1000000-0000-4000-8000-000000000002','inventory.orders_manage');
insert into public.material_products(id,product_kind,display_name,storage_location) values
('b3000000-0000-4000-8000-000000000001','substrate','TEST ONLY HERMA','TEST');
insert into public.substrate_specifications(product_id,width_mm) values ('b3000000-0000-4000-8000-000000000001',330);
insert into public.herma_product_mappings(barcode,default_product_id) values ('0000000000000','b3000000-0000-4000-8000-000000000001');
insert into public.herma_product_mapping_widths(barcode,product_id) values ('0000000000000','b3000000-0000-4000-8000-000000000001');
insert into public.inventory_orders(id,product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date) values
('b4000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',2,4000,'2099-01-01');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000002","session_id":"b2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ declare capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000001","productId":"b3000000-0000-4000-8000-000000000001","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","preparationId":"b7000000-0000-4000-8000-000000000001","orderId":"b4000000-0000-4000-8000-000000000001","widthMm":330,"productVersion":1,"mappingVersion":1,"orderVersion":1,"barcode":"0000000000000","varianceReason":"TEST ONLY excess","rows":[{"count":2,"metres":4000,"orderedCount":1},{"count":2,"metres":3500,"orderedCount":1}]}'::jsonb;
begin
  begin perform public.receive_herma_batch(capture,'b6000000-0000-4000-8000-000000000001','TEST ONLY'); raise exception 'AAL1 adoption allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","session_id":"b2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000001","productId":"b3000000-0000-4000-8000-000000000001","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","preparationId":"b7000000-0000-4000-8000-000000000001","orderId":"b4000000-0000-4000-8000-000000000001","widthMm":330,"productVersion":1,"mappingVersion":1,"orderVersion":1,"barcode":"0000000000000","varianceReason":"TEST ONLY excess","rows":[{"count":2,"metres":4000,"orderedCount":1},{"count":2,"metres":3500,"orderedCount":1}]}'::jsonb;
begin
  if public.prepare_herma_offline()->>'id' is null then raise exception 'preparation not created'; end if;
  begin perform public.receive_herma_batch(jsonb_set(capture,'{preparationId}','"b7000000-0000-4000-8000-000000000002"')); raise exception 'stale preparation allowed'; exception when insufficient_privilege then if sqlerrm <> 'PRINTLAB_HERMA_PREPARATION_REVIEW_REQUIRED' then raise; end if; end;
  begin perform public.receive_herma_batch(capture); raise exception 'unprivileged excess allowed'; exception when insufficient_privilege then null; end;
  if exists(select 1 from public.inventory_movements where product_id='b3000000-0000-4000-8000-000000000001') then raise exception 'denial changed stock'; end if;
end $$;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000002","session_id":"b2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000001","productId":"b3000000-0000-4000-8000-000000000001","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","preparationId":"b7000000-0000-4000-8000-000000000002","orderId":"b4000000-0000-4000-8000-000000000001","widthMm":330,"productVersion":1,"mappingVersion":1,"orderVersion":1,"barcode":"0000000000000","varianceReason":"TEST ONLY excess","rows":[{"count":2,"metres":4000,"orderedCount":1},{"count":2,"metres":3500,"orderedCount":1}]}'::jsonb; first_result jsonb; second_result jsonb;
begin
  first_result:=public.receive_herma_batch(capture,'b6000000-0000-4000-8000-000000000001','TEST ONLY adoption');
  second_result:=public.receive_herma_batch(capture,'b6000000-0000-4000-8000-000000000001','TEST ONLY adoption');
  if first_result<>second_result or jsonb_array_length(first_result->'movementIds')<>4 then raise exception 'adoption retry failed'; end if;
  if (select sum(full_roll_count) from public.substrate_stock_groups where product_id='b3000000-0000-4000-8000-000000000001')<>4 then raise exception 'wrong stock'; end if;
  if (select received_count from public.inventory_orders where id='b4000000-0000-4000-8000-000000000001')<>2 then raise exception 'wrong order count'; end if;
  if public.herma_receipt_evidence('b5000000-0000-4000-8000-000000000001')->>'orderId'<>'b4000000-0000-4000-8000-000000000001'
    or jsonb_array_length(public.herma_receipt_evidence('b5000000-0000-4000-8000-000000000001')->'rows')<>2 then raise exception 'linked evidence missing'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.inventory_movements where product_id='b3000000-0000-4000-8000-000000000001')<>4 then raise exception 'duplicate movement'; end if;
  if has_function_privilege('anon','public.receive_herma_batch(jsonb,uuid,text)','execute') then raise exception 'anonymous batch allowed'; end if;
end $$;
