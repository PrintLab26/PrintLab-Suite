-- Synthetic-only fixtures. Execute inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('d1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','dashboard-test@example.invalid','',now(),now());
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('d1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','dashboard-noaccess@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('d1000000-0000-4000-8000-000000000001','test.dashboard','test.dashboard','TEST ONLY Dashboard');
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('d1000000-0000-4000-8000-000000000002','test.dashboard.noaccess','test.dashboard.noaccess','TEST ONLY No Access');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','named_remote');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('d1000000-0000-4000-8000-000000000001','inventory.orders_manage');
insert into public.material_products(id,product_kind,display_name,storage_location,low_stock_count) values ('d3000000-0000-4000-8000-000000000001','substrate','TEST ONLY dashboard','Test',2);
insert into public.substrate_specifications(product_id,width_mm) values ('d3000000-0000-4000-8000-000000000001',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('d4000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001',4000,1);
insert into public.inventory_orders(id,product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date,notes) values ('d5000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001',3,4000,'2099-12-01','PRIVATE TEST NOTE');
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000001","session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ declare movement bigint; snap jsonb; begin
  movement:=public.receive_inventory('d6000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001',1,3000,'d5000000-0000-4000-8000-000000000001');
  snap:=public.inventory_dashboard_snapshot();
  if snap::text like '%PRIVATE TEST NOTE%' or not (snap->'variances' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',movement))) or not (snap->'products' @> '[{"id":"d3000000-0000-4000-8000-000000000001","stock":2}]'::jsonb) then raise exception 'Snapshot missing data or exposes note'; end if;
  begin perform public.review_receipt_variance(movement,'TEST ONLY'); raise exception 'AAL1 review allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000002","session_id":"d2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare movement bigint; begin
  select id into movement from public.inventory_movements where operation_id='d6000000-0000-4000-8000-000000000001';
  perform public.inventory_dashboard_snapshot();
  begin perform public.review_receipt_variance(movement,'TEST ONLY'); raise exception 'Unpermitted review allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000001","session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare movement bigint; snap jsonb; begin
  select id into movement from public.inventory_movements where operation_id='d6000000-0000-4000-8000-000000000001';
  if not public.review_receipt_variance(movement,'TEST ONLY') or not public.review_receipt_variance(movement,'TEST ONLY') then raise exception 'Review or retry failed'; end if;
  snap:=public.inventory_dashboard_snapshot();
  if snap->'variances' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',movement)) or not (snap->'products' @> '[{"id":"d3000000-0000-4000-8000-000000000001","stock":2}]'::jsonb) then raise exception 'Review changed stock or remains visible'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.inventory_dashboard_snapshot()','execute') or has_function_privilege('anon','public.review_receipt_variance(bigint,text)','execute') then raise exception 'Anonymous dashboard access'; end if;
  if not exists(select 1 from public.security_audit_events where action_code='inventory.receipt_variance.reviewed' and actor_user_id='d1000000-0000-4000-8000-000000000001') then raise exception 'Review audit missing'; end if;
end $$;
