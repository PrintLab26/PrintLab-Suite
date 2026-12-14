-- Run migration and synthetic fixtures in a rollback-only transaction.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at)
values ('61000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','receive-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name)
values ('61000000-0000-4000-8000-000000000001','test.receive','test.receive','Test Receive');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal)
values ('62000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000001',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode)
values ('62000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000001','named_remote');
insert into public.material_products(id,product_kind,display_name,storage_location) values
('63000000-0000-4000-8000-000000000001','substrate','Test substrate','Test'),
('63000000-0000-4000-8000-000000000002','coating_adhesive','Test coating','Test'),
('63000000-0000-4000-8000-000000000003','coating_adhesive','Unknown stock','Test');
insert into public.substrate_specifications(product_id,width_mm) values ('63000000-0000-4000-8000-000000000001',330);
insert into public.coating_adhesive_specifications(product_id,kilograms_per_container) values
('63000000-0000-4000-8000-000000000002',5), ('63000000-0000-4000-8000-000000000003',5);
insert into public.coating_adhesive_stock(product_id,full_container_count) values ('63000000-0000-4000-8000-000000000002',0);
insert into public.inventory_orders(id,product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date)
values ('64000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',12,4000,current_date);
set local role authenticated;
set local request.jwt.claims = '{"sub":"61000000-0000-4000-8000-000000000001","session_id":"62000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
declare first_id bigint; repeat_id bigint;
begin
  first_id := public.receive_inventory('65000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',11,3000,'64000000-0000-4000-8000-000000000001');
  repeat_id := public.receive_inventory('65000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',11,3000,'64000000-0000-4000-8000-000000000001');
  if first_id <> repeat_id or not exists (select 1 from public.inventory_receipts r where r.movement_id=first_id and r.ordered_count=12 and r.ordered_metres_per_roll=4000 and r.remaining_before=12)
     or not exists (select 1 from public.substrate_stock_groups g where g.product_id='63000000-0000-4000-8000-000000000001' and g.metres_per_roll=3000 and g.full_roll_count=11)
     or (select received_count from public.inventory_orders where id='64000000-0000-4000-8000-000000000001') <> 11 then raise exception 'Receipt or duplicate failed'; end if;
  begin
    perform public.receive_inventory('65000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',12,3000,'64000000-0000-4000-8000-000000000001');
    raise exception 'Conflicting retry accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.receive_inventory('65000000-0000-4000-8000-000000000004','63000000-0000-4000-8000-000000000001',0,4000,null);
    raise exception 'Zero receipt accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.receive_inventory('65000000-0000-4000-8000-000000000005','63000000-0000-4000-8000-000000000003',1,null,null);
    raise exception 'Unknown stock treated as zero';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.receive_inventory('65000000-0000-4000-8000-000000000006','63000000-0000-4000-8000-000000000001',1,2000,null);
    raise exception 'Unordered unknown length accepted';
  exception when invalid_parameter_value then null; end;
  begin
    insert into public.inventory_orders(product_id,ordered_count,expected_delivery_date)
      values ('63000000-0000-4000-8000-000000000001',5,current_date);
    raise exception 'Direct order write accepted';
  exception when insufficient_privilege then null; end;
  perform public.receive_inventory('65000000-0000-4000-8000-000000000002','63000000-0000-4000-8000-000000000002',15,null,null);
  if not exists (select 1 from public.coating_adhesive_stock where product_id='63000000-0000-4000-8000-000000000002' and full_container_count=15)
    or not exists (select 1 from public.inventory_movements where operation_id='65000000-0000-4000-8000-000000000002' and kilogram_delta=75) then raise exception 'Coating receipt failed'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.receive_inventory(uuid,uuid,integer,integer,uuid)','execute') then
    raise exception 'Anonymous receipt execution allowed';
  end if;
end $$;
insert into public.session_revocations(session_id,user_id,reason_code) values ('62000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
do $$ begin
  begin
    perform public.receive_inventory('65000000-0000-4000-8000-000000000003','63000000-0000-4000-8000-000000000001',1,4000,null);
    raise exception 'Revoked receipt accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
