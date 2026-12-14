-- Continues the synthetic batch fixture; enclosing runner rolls everything back.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000002","session_id":"b2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin
  begin perform public.receive_herma_new_width('{}'::jsonb,'b6000000-0000-4000-8000-000000000002','TEST ONLY review'); raise exception 'reviewer without product permission accepted'; exception when insufficient_privilege then null; end;
end $$;

-- Protected cancellation fences old submissions and reports completed receipts.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","session_id":"b2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  begin perform public.cancel_herma_draft('b5000000-0000-4000-8000-000000000099','TEST ONLY'); raise exception 'unprivileged cancellation accepted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000002","session_id":"b2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare result jsonb; capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000099","productId":"b3000000-0000-4000-8000-000000000001","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","preparationId":"b7000000-0000-4000-8000-000000000001","barcode":"0000000000000","rows":[{"count":1,"metres":4000,"orderedCount":0}]}'::jsonb;
begin
  result:=public.cancel_herma_draft('b5000000-0000-4000-8000-000000000099','TEST ONLY conflict');
  if result->>'status'<>'cancelled' then raise exception 'cancellation failed'; end if;
  if public.cancel_herma_draft('b5000000-0000-4000-8000-000000000099','TEST ONLY conflict')->>'status'<>'cancelled' then raise exception 'cancellation retry failed'; end if;
  begin perform public.receive_herma_batch(capture,'b6000000-0000-4000-8000-000000000099','TEST ONLY'); raise exception 'cancelled draft accepted'; exception when invalid_parameter_value then null; end;
  result:=public.cancel_herma_draft('b5000000-0000-4000-8000-000000000001','TEST ONLY check');
  if result->>'status'<>'synced' then raise exception 'completed receipt not reported'; end if;
end $$;
reset role;
do $$ begin
  if not exists(select 1 from public.security_audit_events where action_code='inventory.herma_batch.cancelled' and target_reference='b5000000-0000-4000-8000-000000000099') then
    raise exception 'cancellation audit missing'; end if;
  if has_function_privilege('anon','public.cancel_herma_draft(uuid,text)','execute') then raise exception 'anonymous cancellation allowed'; end if;
end $$;
reset role;
insert into public.user_permissions(user_id,permission_code)
values ('b1000000-0000-4000-8000-000000000002','inventory.products_manage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","session_id":"b2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000002","preparationId":"b7000000-0000-4000-8000-000000000001","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","barcode":"0000000000000","widthMm":333,"mappingVersion":1,"orderId":null,"rows":[{"count":2,"metres":4000,"orderedCount":0},{"count":1,"metres":3500,"orderedCount":0}],"newProduct":{"displayName":"TEST ONLY width 333","supplierManufacturer":"TEST ONLY supplier","supplierProductCode":"TEST-NEW-WIDTH","storageLocation":"TEST","lowStockCount":2}}'::jsonb;
begin
  begin perform public.receive_herma_new_width(capture); raise exception 'unprivileged creation allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.user_permissions(user_id,permission_code)
values ('b1000000-0000-4000-8000-000000000001','inventory.products_manage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","session_id":"b2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000004","preparationId":"b7000000-0000-4000-8000-000000000002","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","barcode":"0000000000000","widthMm":334,"mappingVersion":1,"orderId":null,"rows":[{"count":1,"metres":4000,"orderedCount":0}],"newProduct":{"displayName":"TEST ONLY stale width","supplierManufacturer":"TEST ONLY supplier","supplierProductCode":"TEST-NEW-WIDTH","storageLocation":"TEST","lowStockCount":2}}'::jsonb;
begin
  begin perform public.receive_herma_new_width(capture); raise exception 'stale new-width receipt allowed'; exception when insufficient_privilege then if sqlerrm<>'PRINTLAB_HERMA_PREPARATION_REVIEW_REQUIRED' then raise; end if; end;
  if exists(select 1 from public.material_products where display_name='TEST ONLY stale width') or (select version from public.herma_product_mappings where barcode='0000000000000')<>1 then raise exception 'stale request changed product or mapping'; end if;
end $$;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000002","session_id":"b2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare capture jsonb := '{"draftId":"b5000000-0000-4000-8000-000000000002","preparationId":"b7000000-0000-4000-8000-000000000001","userId":"b1000000-0000-4000-8000-000000000001","sessionId":"b2000000-0000-4000-8000-000000000001","barcode":"0000000000000","widthMm":333,"mappingVersion":1,"orderId":null,"rows":[{"count":2,"metres":4000,"orderedCount":0},{"count":1,"metres":3500,"orderedCount":0}],"newProduct":{"displayName":"TEST ONLY width 333","supplierManufacturer":"TEST ONLY supplier","supplierProductCode":"TEST-NEW-WIDTH","storageLocation":"TEST","lowStockCount":2}}'::jsonb; bad jsonb; first_result jsonb; second_result jsonb; created_product uuid;
begin
  bad:=jsonb_set(capture,'{orderId}','"b4000000-0000-4000-8000-000000000001"');
  begin perform public.receive_herma_new_width(bad,'b6000000-0000-4000-8000-000000000002','TEST ONLY review'); raise exception 'different-width order linked'; exception when invalid_parameter_value then null; end;
  if (select received_count from public.inventory_orders where id='b4000000-0000-4000-8000-000000000001')<>2 then raise exception 'different-width order changed'; end if;
  bad:=jsonb_set(capture,'{rows,1,count}','0');
  begin perform public.receive_herma_new_width(bad,'b6000000-0000-4000-8000-000000000002','TEST ONLY review'); raise exception 'invalid batch accepted'; exception when invalid_parameter_value then null; end;
  if exists(select 1 from public.material_products where display_name='TEST ONLY width 333') or (select version from public.herma_product_mappings where barcode='0000000000000')<>1 then raise exception 'failed batch created data'; end if;
  first_result:=public.receive_herma_new_width(capture,'b6000000-0000-4000-8000-000000000002','TEST ONLY review');
  second_result:=public.receive_herma_new_width(capture,'b6000000-0000-4000-8000-000000000002','TEST ONLY review');
  if first_result<>second_result then raise exception 'retry returned different result'; end if;
  begin perform public.receive_herma_new_width(jsonb_set(capture,'{newProduct,displayName}','"TEST ONLY changed"'),'b6000000-0000-4000-8000-000000000002','TEST ONLY review'); raise exception 'changed retry accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.receive_herma_new_width(jsonb_set(capture,'{draftId}','"b5000000-0000-4000-8000-000000000003"'),'b6000000-0000-4000-8000-000000000003','TEST ONLY review'); raise exception 'stale mapping accepted'; exception when invalid_parameter_value then null; end;
  created_product:=(first_result->>'productId')::uuid;
  if (select sum(g.full_roll_count) from public.substrate_stock_groups g where g.product_id=created_product) is null then raise exception 'stock missing'; end if;
  if not exists(select 1 from public.substrate_specifications s where s.product_id=created_product and s.width_mm=333) then raise exception 'width missing'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.material_products where display_name='TEST ONLY width 333')<>1 then raise exception 'duplicate creation'; end if;
  if (select sum(g.full_roll_count) from public.substrate_stock_groups g join public.material_products p on p.id=g.product_id where p.display_name='TEST ONLY width 333')<>3 then raise exception 'wrong new-width stock'; end if;
  if (select version from public.herma_product_mappings where barcode='0000000000000')<>2 then raise exception 'mapping not updated'; end if;
  if (select default_product_id from public.herma_product_mappings where barcode='0000000000000')<>'b3000000-0000-4000-8000-000000000001'::uuid then raise exception 'standard product changed'; end if;
  if not exists(select 1 from public.security_audit_events where action_code='inventory.substrate.created' and target_reference=(select id::text from public.material_products where display_name='TEST ONLY width 333'))
    or not exists(select 1 from public.security_audit_events where action_code='inventory.herma_mapping.saved' and target_reference='0000000000000')
    or not exists(select 1 from public.security_audit_events where action_code='inventory.herma_batch.received' and target_reference='b5000000-0000-4000-8000-000000000002') then raise exception 'new width audit missing'; end if;
  if has_function_privilege('anon','public.receive_herma_new_width(jsonb,uuid,text)','execute') then raise exception 'anonymous create allowed'; end if;
end $$;
