-- Synthetic fixtures; runner must wrap this and its migration in ROLLBACK.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at)
values ('a1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','herma@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name)
values ('a1000000-0000-4000-8000-000000000001','test.herma','test.herma','TEST ONLY HERMA');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal)
values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode)
values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','named_remote');
insert into public.user_permissions(user_id,permission_code)
values ('a1000000-0000-4000-8000-000000000001','inventory.products_manage');
insert into public.material_products(id,product_kind,display_name,storage_location) values
('a3000000-0000-4000-8000-000000000001','substrate','TEST ONLY 330','TEST'),
('a3000000-0000-4000-8000-000000000002','substrate','TEST ONLY 333','TEST');
insert into public.substrate_specifications(product_id,width_mm) values
('a3000000-0000-4000-8000-000000000001',330),('a3000000-0000-4000-8000-000000000002',333);
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  begin
    perform public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000001',array['a3000000-0000-4000-8000-000000000001']::uuid[],null);
    raise exception 'AAL1 mapping unexpectedly accepted';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare v bigint; begin
  v:=public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000001',array['a3000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000002']::uuid[],null);
  if v<>1 or (select count(*) from public.herma_product_mapping_widths where barcode='0000000000000')<>2 then raise exception 'mapping missing'; end if;
  begin perform public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000001',array['a3000000-0000-4000-8000-000000000001']::uuid[],null); raise exception 'stale update accepted';
  exception when raise_exception then if sqlerrm <> 'PRINTLAB_STALE_HERMA_MAPPING' then raise; end if; end;
  begin perform public.save_herma_mapping('0000000000001','a3000000-0000-4000-8000-000000000001',array['a3000000-0000-4000-8000-000000000001']::uuid[],null); raise exception 'bad checksum accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000001',array['a3000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001']::uuid[],1); raise exception 'duplicate product accepted';
  exception when invalid_parameter_value then null; end;
  if (select count(*) from public.herma_product_mapping_widths where barcode='0000000000000')<>2 then raise exception 'failed update modified mapping'; end if;
  v:=public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000002',array['a3000000-0000-4000-8000-000000000002']::uuid[],1);
  if v<>2 or (select count(*) from public.herma_product_mapping_widths where barcode='0000000000000')<>1 then raise exception 'mapping update failed'; end if;
  v:=public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000002',array['a3000000-0000-4000-8000-000000000002']::uuid[],2,false);
  if v<>3 or (select is_active from public.herma_product_mappings where barcode='0000000000000') then raise exception 'deactivation failed'; end if;
  v:=public.save_herma_mapping('0000000000000','a3000000-0000-4000-8000-000000000002',array['a3000000-0000-4000-8000-000000000002']::uuid[],3,true);
  if v<>4 or not (select is_active from public.herma_product_mappings where barcode='0000000000000') then raise exception 'reactivation failed'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.save_herma_mapping(text,uuid,uuid[],bigint,boolean)','execute') then raise exception 'anonymous mapping management allowed'; end if;
  if not exists(select 1 from public.security_audit_events where action_code='inventory.herma_mapping.saved'
    and safe_metadata->>'previous_version'='1' and safe_metadata->>'version'='2'
    and jsonb_array_length(safe_metadata->'previous_products')=2) then raise exception 'mapping audit missing'; end if;
  if exists(select 1 from public.inventory_movements) then raise exception 'mapping changed stock'; end if;
end $$;
