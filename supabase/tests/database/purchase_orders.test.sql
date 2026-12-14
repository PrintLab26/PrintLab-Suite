-- Synthetic-only fixtures. Run inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('91000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','order-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('91000000-0000-4000-8000-000000000001','test.orders','test.orders','TEST ONLY Orders');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('91000000-0000-4000-8000-000000000001','inventory.orders_manage');
insert into public.material_products(id,product_kind,display_name,storage_location) values ('93000000-0000-4000-8000-000000000001','substrate','TEST ONLY order','Test');
insert into public.substrate_specifications(product_id,width_mm) values ('93000000-0000-4000-8000-000000000001',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('94000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',4000,1);
set local role authenticated;
set local request.jwt.claims = '{"sub":"91000000-0000-4000-8000-000000000001","session_id":"92000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare req jsonb := jsonb_build_object('operationId','95000000-0000-4000-8000-000000000001','orderId','96000000-0000-4000-8000-000000000001','action','create','productId','93000000-0000-4000-8000-000000000001','count',4,'metres',4000,'orderDate','2026-11-30','expectedDate','2026-12-03','bestBefore','2027-12-01','supplier','TEST ONLY','reference','TEST ONLY 24','notes','Synthetic'); result uuid;
begin
  result:=public.manage_inventory_order(req);
  if result<>public.manage_inventory_order(req) or (select full_roll_count from public.substrate_stock_groups where id='94000000-0000-4000-8000-000000000001')<>1 then raise exception 'Create retry or stock boundary failed'; end if;
  req:=req || '{"operationId":"95000000-0000-4000-8000-000000000002","action":"edit","version":1,"expectedDate":"2026-12-04"}'::jsonb;
  perform public.manage_inventory_order(req);
  if (select version from public.inventory_orders where id=result)<>2 then raise exception 'Edit version failed'; end if;
  req:=req || '{"operationId":"95000000-0000-4000-8000-000000000003"}'::jsonb;
  begin perform public.manage_inventory_order(req); raise exception 'Stale edit accepted'; exception when raise_exception then if sqlerrm<>'PRINTLAB_STALE_ORDER' then raise; end if; end;
  perform public.receive_inventory('97000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',2,4000,result);
  if not exists(select 1 from public.inventory_orders where id=result and received_count=2 and version=3) or not exists(select 1 from public.inventory_order_history where order_id=result and action='received' and actor_user_id=auth.uid()) then raise exception 'Partial receipt history failed'; end if;
  req:=req || '{"operationId":"95000000-0000-4000-8000-000000000004","action":"close_remainder","version":3,"reason":""}'::jsonb;
  begin perform public.manage_inventory_order(req); raise exception 'Empty closure reason accepted'; exception when invalid_parameter_value then null; end;
  req:=req || '{"reason":"TEST ONLY undelivered"}'::jsonb;
  perform public.manage_inventory_order(req);
  if not exists(select 1 from public.inventory_orders where id=result and is_closed and close_kind='remainder_closed' and close_reason='TEST ONLY undelivered' and received_count=2) then raise exception 'Remainder closure failed'; end if;
  if (select count(*) from public.inventory_order_history where order_id=result)<>4 then raise exception 'Order history missing'; end if;
end $$;
do $$
declare req jsonb := jsonb_build_object('operationId','95000000-0000-4000-8000-000000000011','orderId','96000000-0000-4000-8000-000000000011','action','create','productId','93000000-0000-4000-8000-000000000001','count',1,'metres',4000,'orderDate','2026-11-30','expectedDate','2026-12-03'); target uuid;
begin
  target:=public.manage_inventory_order(req);
  req:=req || '{"operationId":"95000000-0000-4000-8000-000000000012","action":"cancel","version":1,"reason":"TEST ONLY cancellation"}'::jsonb;
  if public.manage_inventory_order(req)<>target or public.manage_inventory_order(req)<>target then raise exception 'Cancellation retry failed'; end if;
  if not exists(select 1 from public.inventory_orders where id=target and is_closed and close_kind='cancelled' and close_reason='TEST ONLY cancellation') then raise exception 'Cancellation missing'; end if;
  begin perform public.receive_inventory('97000000-0000-4000-8000-000000000011','93000000-0000-4000-8000-000000000001',1,4000,target); raise exception 'Cancelled order received'; exception when invalid_parameter_value then null; end;
end $$;
set local request.jwt.claims = '{"sub":"91000000-0000-4000-8000-000000000001","session_id":"92000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform public.manage_inventory_order('{}'::jsonb); raise exception 'MFA bypass'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.manage_inventory_order(jsonb)','execute') then raise exception 'Anonymous management allowed'; end if;
  if not exists(select 1 from public.security_audit_events where action_code='inventory.order.close_remainder' and target_reference='96000000-0000-4000-8000-000000000001') then raise exception 'Audit missing'; end if;
end $$;
