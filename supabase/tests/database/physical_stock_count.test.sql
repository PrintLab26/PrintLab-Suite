-- Run migration and synthetic fixtures in a rollback-only transaction.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('91000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','count-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('91000000-0000-4000-8000-000000000001','test.count','test.count','Test Count');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('91000000-0000-4000-8000-000000000001','inventory.correct');
insert into public.material_products(id,product_kind,display_name,storage_location) values ('93000000-0000-4000-8000-000000000001','substrate','Test count substrate','Test'),('93000000-0000-4000-8000-000000000002','coating_adhesive','Test count coating','Test');
insert into public.substrate_specifications(product_id,width_mm) values ('93000000-0000-4000-8000-000000000001',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('94000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',4000,5);
insert into public.coating_adhesive_specifications(product_id,kilograms_per_container) values ('93000000-0000-4000-8000-000000000002',5);
insert into public.coating_adhesive_stock(product_id,full_container_count) values ('93000000-0000-4000-8000-000000000002',4);
set local role authenticated;
set local request.jwt.claims = '{"sub":"91000000-0000-4000-8000-000000000001","session_id":"92000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform public.confirm_inventory_count('95000000-0000-4000-8000-000000000001','[]'); raise exception 'AAL1 count accepted'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"91000000-0000-4000-8000-000000000001","session_id":"92000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare data jsonb := '[{"product_id":"93000000-0000-4000-8000-000000000001","stock_group_id":"94000000-0000-4000-8000-000000000001","expected_count":5,"actual_count":3},{"product_id":"93000000-0000-4000-8000-000000000002","stock_group_id":null,"expected_count":4,"actual_count":4}]'; begin
  perform public.confirm_inventory_count('95000000-0000-4000-8000-000000000001',data);
  perform public.confirm_inventory_count('95000000-0000-4000-8000-000000000001',data);
  if (select count(*) from public.inventory_count_entries where count_session_id='95000000-0000-4000-8000-000000000001') <> 2 or (select count(*) from public.inventory_count_entries where count_session_id='95000000-0000-4000-8000-000000000001' and movement_id is not null) <> 1 then raise exception 'Count evidence or retry failed'; end if;
  if not exists(select 1 from public.inventory_movements where product_id='93000000-0000-4000-8000-000000000001' and movement_type='physical_count' and before_count=5 and after_count=3 and metre_delta=-8000) then raise exception 'Count movement failed'; end if;
  begin perform public.confirm_inventory_count('95000000-0000-4000-8000-000000000002','[{"product_id":"93000000-0000-4000-8000-000000000001","stock_group_id":"94000000-0000-4000-8000-000000000001","expected_count":5,"actual_count":2}]'); raise exception 'Stale stock accepted'; exception when raise_exception then if sqlerrm <> 'PRINTLAB_STALE_STOCK' then raise; end if; end;
  begin perform public.confirm_inventory_count('95000000-0000-4000-8000-000000000003','[{"product_id":"93000000-0000-4000-8000-000000000002","stock_group_id":null,"expected_count":4,"actual_count":-1}]'); raise exception 'Negative count accepted'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin if has_function_privilege('anon','public.confirm_inventory_count(uuid,jsonb)','execute') then raise exception 'Anonymous count allowed'; end if; end $$;
