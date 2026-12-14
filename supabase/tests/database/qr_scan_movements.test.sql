-- Synthetic fixtures; run migration and test in a rollback-only transaction.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('b1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','scan-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('b1000000-0000-4000-8000-000000000001','test.scan','test.scan','Test Scan');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','named_remote');
insert into public.material_products(id,product_kind,display_name,storage_location) values ('b3000000-0000-4000-8000-000000000001','substrate','TEST QR scan','Test');
insert into public.substrate_specifications(product_id,width_mm) values ('b3000000-0000-4000-8000-000000000001',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('b4000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',4000,2);
insert into public.material_qr_pairs(id,product_id,receive_id,pick_id,operation_id,created_by) values ('b5000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002','b7000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","session_id":"b2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ declare m bigint; begin
  begin perform public.pick_inventory_qr('b8000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','b4000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001'); raise exception 'Receive code accepted for pick'; exception when invalid_parameter_value then null; end;
  m:=public.pick_inventory_qr('b8000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','b4000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002');
  if not exists(select 1 from public.inventory_movements where id=m and before_count=2 and after_count=1 and metre_delta=-4000) then raise exception 'QR pick failed'; end if;
  if m<>public.pick_inventory_qr('b8000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','b4000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002') then raise exception 'QR retry failed'; end if;
  m:=public.receive_inventory_qr('b8000000-0000-4000-8000-000000000002','b3000000-0000-4000-8000-000000000001',2,4000,null,'b6000000-0000-4000-8000-000000000001');
  if not exists(select 1 from public.inventory_movements where id=m and before_count=1 and after_count=3 and metre_delta=8000) then raise exception 'QR receipt failed'; end if;
end $$;
reset role;
update public.material_qr_pairs set retired_at=now() where id='b5000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  begin perform public.pick_inventory_qr('b8000000-0000-4000-8000-000000000003','b3000000-0000-4000-8000-000000000001','b4000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002'); raise exception 'Retired code accepted'; exception when invalid_parameter_value then null; end;
  perform public.pick_inventory_qr('b8000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','b4000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002');
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.pick_inventory_qr(uuid,uuid,uuid,uuid)','execute') or has_function_privilege('anon','public.receive_inventory_qr(uuid,uuid,integer,integer,uuid,uuid)','execute') then raise exception 'Anonymous QR movement allowed'; end if;
end $$;
