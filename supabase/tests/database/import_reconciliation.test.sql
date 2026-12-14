-- Synthetic fixtures only. Execute inside a transaction and roll back.
do $$ declare parsed jsonb; valid jsonb; begin
  parsed:=app_private.parse_import_csv(E'name,place\r\n"A,B","First\nSecond"\r\n');
  if parsed->1->>0 <> 'A,B' or parsed->1->>1 <> E'First\nSecond' then raise exception 'CSV quoting failed'; end if;
  valid:=app_private.validate_import_csv(convert_to(E'name,place,min,count,kg\nTEST,X,1,2,5','UTF8'),'coating_adhesive','{"name":0,"location":1,"threshold":2,"quantity":3,"weight":4}'::jsonb);
  if valid->0->>'name'<>'TEST' or valid->0->>'quantity'<>'2' then raise exception 'CSV mapping failed'; end if;
  begin perform app_private.parse_import_csv(E'name\n"unfinished'); raise exception 'Unclosed quote accepted'; exception when invalid_parameter_value then null; end;
  begin perform app_private.validate_import_csv(convert_to(E'name,place,min,count,kg\nTEST,X,1,-1,5','UTF8'),'coating_adhesive','{"name":0,"location":1,"threshold":2,"quantity":3,"weight":4}'::jsonb); raise exception 'Negative quantity accepted'; exception when invalid_parameter_value then null; end;
  valid:=app_private.validate_import_csv(convert_to(E'name,place,min,count,kg\nTEST,X,1,2,5\nBAD,X,1,-1,5','UTF8'),'coating_adhesive','{"name":0,"location":1,"threshold":2,"quantity":3,"weight":4}'::jsonb,'[null,"bad count"]');
  if valid->1->>'reason'<>'bad count' or valid->1->>'_skipped'<>'true' then raise exception 'Skip evidence missing'; end if;
end $$;

insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('f3000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','import-owner-test@example.invalid','',now(),now()),('f3000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','import-other-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('f3000000-0000-4000-8000-000000000001','test.import.approve','test.import.approve','TEST ONLY Import owner'),('f3000000-0000-4000-8000-000000000002','test.import.denied','test.import.denied','TEST ONLY Import denied');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('f4000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),('f4000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('f4000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','named_remote'),('f4000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002','named_remote');
insert into public.designated_owner_account(owner_user_id) values ('f3000000-0000-4000-8000-000000000001') on conflict (singleton) do update set owner_user_id=excluded.owner_user_id;
set local role authenticated;
set local request.jwt.claims = '{"sub":"f3000000-0000-4000-8000-000000000002","session_id":"f4000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform * from public.list_inventory_imports(); raise exception 'Non-owner access allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"f3000000-0000-4000-8000-000000000001","session_id":"f4000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform * from public.list_inventory_imports(); raise exception 'AAL1 access allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"f3000000-0000-4000-8000-000000000001","session_id":"f4000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare result uuid; source bytea:=convert_to(E'name,place,min,count,kg\nTEST ONLY Import Item,X,1,2,5','UTF8'); m jsonb:='{"name":0,"location":1,"threshold":2,"quantity":3,"weight":4}'; begin
  result:=public.approve_inventory_import('f5000000-0000-4000-8000-000000000001','coating_adhesive',source,m,'[3]','[null]');
  if result is distinct from public.approve_inventory_import(result,'coating_adhesive',source,m,'[3]','[null]') then raise exception 'Retry failed'; end if;
  if decode(public.read_inventory_import(result)->>'file_base64','base64')<>source then raise exception 'Original not retained'; end if;
  begin perform public.approve_inventory_import(result,'coating_adhesive',source,m,'[4]','[null]'); raise exception 'Conflicting retry allowed'; exception when invalid_parameter_value then null; end;
  if not public.withdraw_inventory_import(result,'TEST ONLY withdrawal') then raise exception 'Withdrawal failed'; end if;
  if not exists(select 1 from public.withdrawn_import_product_ids()) then raise exception 'Withdrawn product not available for rerun filtering'; end if;
  if public.withdraw_inventory_import(result,'TEST ONLY withdrawal') then raise exception 'Duplicate withdrawal allowed'; end if;
end $$;
reset role;
do $$ declare p uuid; begin
  select product_id into p from app_private.inventory_import_products where import_id='f5000000-0000-4000-8000-000000000001';
  if not exists(select 1 from public.material_products where id=p and is_archived) or not exists(select 1 from public.coating_adhesive_stock where product_id=p and full_container_count=0) then raise exception 'Withdrawal state wrong'; end if;
  if (select count(*) from public.inventory_movements where product_id=p)<>2 then raise exception 'Opening and reversal evidence missing'; end if;
end $$;

set local role authenticated;
do $$ declare source bytea:=convert_to(E'name,place,min,count,supplier,code,width,length\nTEST ONLY Import Media,X,0,2,S,C,330,4000\nTEST ONLY Import Media,X,0,1,S,C,330,3000','UTF8'); m jsonb:='{"name":0,"location":1,"threshold":2,"quantity":3,"supplier":4,"code":5,"width":6,"length":7}'; begin
  perform public.approve_inventory_import('f5000000-0000-4000-8000-000000000002','substrate',source,m,'[3,2]','[null,null]');
end $$;
reset role;
do $$ declare p uuid; begin
  select product_id into p from app_private.inventory_import_products where import_id='f5000000-0000-4000-8000-000000000002';
  if (select count(*) from app_private.inventory_import_products where import_id='f5000000-0000-4000-8000-000000000002')<>1 or (select count(*) from public.substrate_stock_groups where product_id=p)<>2 then raise exception 'Length grouping failed'; end if;
  insert into public.inventory_orders(product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date) values(p,1,4000,current_date);
end $$;
set local role authenticated;
do $$ begin
  begin perform public.withdraw_inventory_import('f5000000-0000-4000-8000-000000000002','TEST ONLY dependent order'); raise exception 'Dependent order ignored'; exception when sqlstate 'P0001' then null; end;
  begin perform public.approve_inventory_import('f5000000-0000-4000-8000-000000000003','substrate',convert_to(E'name,place,min,count,supplier,code,width,length\nTEST ONLY renamed,X,0,1,S,C,330,2000','UTF8'),'{"name":0,"location":1,"threshold":2,"quantity":3,"supplier":4,"code":5,"width":6,"length":7}','[1]','[null]'); raise exception 'Existing supplier construction ignored'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  if exists(select 1 from app_private.inventory_import_withdrawals where import_id='f5000000-0000-4000-8000-000000000002') then raise exception 'Rejected withdrawal partially committed'; end if;
  if has_function_privilege('anon','public.approve_inventory_import(uuid,text,bytea,jsonb,jsonb,jsonb)','execute') or has_function_privilege('anon','public.read_inventory_import(uuid)','execute') then raise exception 'Anonymous import access allowed'; end if;
end $$;
