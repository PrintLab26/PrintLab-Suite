-- Synthetic fixtures; execute after migration inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('71000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pick-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('71000000-0000-4000-8000-000000000001','test.pick','test.pick','Test Pick');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','named_remote');
insert into public.material_products(id,product_kind,display_name,storage_location) values ('73000000-0000-4000-8000-000000000001','substrate','Test substrate','Test'),('73000000-0000-4000-8000-000000000002','coating_adhesive','Test coating','Test');
insert into public.substrate_specifications(product_id,width_mm) values ('73000000-0000-4000-8000-000000000001',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('74000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001',4000,1),('74000000-0000-4000-8000-000000000002','73000000-0000-4000-8000-000000000001',3000,2);
insert into public.coating_adhesive_specifications(product_id,kilograms_per_container) values ('73000000-0000-4000-8000-000000000002',5);
insert into public.coating_adhesive_stock(product_id,full_container_count) values ('73000000-0000-4000-8000-000000000002',1);
set local role authenticated;
set local request.jwt.claims = '{"sub":"71000000-0000-4000-8000-000000000001","session_id":"72000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ declare a bigint; b bigint; begin
  a:=public.pick_inventory('75000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001');
  b:=public.pick_inventory('75000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001');
  if a<>b or not exists(select 1 from public.inventory_movements where id=a and before_count=1 and after_count=0 and metre_delta=-4000) or (select full_roll_count from public.substrate_stock_groups where id='74000000-0000-4000-8000-000000000002')<>2 then raise exception 'Pick or retry failed'; end if;
  begin perform public.pick_inventory('75000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000002'); raise exception 'Conflicting retry accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.pick_inventory('75000000-0000-4000-8000-000000000002','73000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001'); raise exception 'Empty stock accepted'; exception when invalid_parameter_value then null; end;
  a:=public.pick_inventory('75000000-0000-4000-8000-000000000003','73000000-0000-4000-8000-000000000002',null);
  if not exists(select 1 from public.inventory_movements where id=a and before_count=1 and after_count=0 and kilogram_delta=-5) then raise exception 'Coating pick failed'; end if;
end $$;
reset role;
do $$ begin if has_function_privilege('anon','public.pick_inventory(uuid,uuid,uuid)','execute') then raise exception 'Anonymous pick allowed'; end if; end $$;
insert into public.session_revocations(session_id,user_id,reason_code) values ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
do $$ begin begin perform public.pick_inventory('75000000-0000-4000-8000-000000000004','73000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000002'); raise exception 'Revoked session accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
