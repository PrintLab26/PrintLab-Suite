-- Synthetic-only fixtures. Execute in a transaction and roll back.
-- Isolate the previously retained Task 30 race fixture; this update is rolled back.
update public.material_products set is_archived=true where id='43d0f200-9871-456b-9a96-b135d5c36807' and display_name like 'TEST ONLY%';
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('f9000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cutover-owner@example.invalid','',now(),now()),('f9000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cutover-other@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('f9000000-0000-4000-8000-000000000001','test.cutover.owner','test.cutover.owner','TEST ONLY Cutover owner'),('f9000000-0000-4000-8000-000000000002','test.cutover.other','test.cutover.other','TEST ONLY Cutover other');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('fa000000-0000-4000-8000-000000000001','f9000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),('fa000000-0000-4000-8000-000000000002','f9000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('fa000000-0000-4000-8000-000000000001','f9000000-0000-4000-8000-000000000001','named_remote'),('fa000000-0000-4000-8000-000000000002','f9000000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values ('f9000000-0000-4000-8000-000000000001','inventory.qr_replace'),('f9000000-0000-4000-8000-000000000002','inventory.qr_replace');
insert into public.designated_owner_account(owner_user_id) values ('f9000000-0000-4000-8000-000000000001') on conflict (singleton) do update set owner_user_id=excluded.owner_user_id;
insert into public.material_products(id,product_kind,display_name,storage_location,low_stock_count) values ('fb000000-0000-4000-8000-000000000001','coating_adhesive','TEST ONLY QR rehearsal','TEST',0);
insert into public.coating_adhesive_specifications(product_id,kilograms_per_container) values ('fb000000-0000-4000-8000-000000000001',5);
insert into public.coating_adhesive_stock(product_id,full_container_count) values ('fb000000-0000-4000-8000-000000000001',1);
insert into app_private.inventory_import_evidence(id,actor_user_id,session_id,original_file,mapping,validation,reconciliation,summary) values ('fc000000-0000-4000-8000-000000000001','f9000000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000001',convert_to('TEST','UTF8'),'{}','{}','{}','{}');
insert into app_private.inventory_import_products(import_id,product_id) values ('fc000000-0000-4000-8000-000000000001','fb000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"f9000000-0000-4000-8000-000000000001","session_id":"fa000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform * from public.list_migration_qr(); raise exception 'AAL1 allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"f9000000-0000-4000-8000-000000000001","session_id":"fa000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare stage_id uuid:='fd000000-0000-4000-8000-000000000001'; product_id uuid:='fb000000-0000-4000-8000-000000000001'; archive_id uuid:='fd000000-0000-4000-8000-000000000002'; rehearsal_id uuid:='fd000000-0000-4000-8000-000000000003'; stage record; evidence jsonb; begin
  if public.stage_migration_qr(stage_id,product_id)<>stage_id or public.stage_migration_qr(stage_id,product_id)<>stage_id then raise exception 'Stage retry failed'; end if;
  select * into stage from public.list_migration_qr() where id=stage_id;
  if exists(select 1 from public.resolve_material_qr(stage.receive_id)) or exists(select 1 from public.resolve_material_qr(stage.pick_id)) then raise exception 'Staged code active'; end if;
  begin perform public.write_material_qr_pair('fd000000-0000-4000-8000-000000000004',product_id,null); raise exception 'Immediate activation allowed'; exception when invalid_parameter_value then null; end;
  if public.archive_legacy_qr(archive_id,product_id,'TEST OLD RECEIVE','TEST OLD PICK','test.png',decode('89504e470d0a1a0a','hex'))<>archive_id then raise exception 'Archive failed'; end if;
  begin perform public.rehearse_qr_cutover(rehearsal_id,stage_id,archive_id); raise exception 'Untested rehearsal allowed'; exception when invalid_parameter_value then null; end;
  if public.test_migration_qr(stage_id,stage.receive_id)<>'receive' or public.test_migration_qr(stage_id,stage.pick_id)<>'pick' then raise exception 'Wrong test result'; end if;
  if public.rehearse_qr_cutover(rehearsal_id,stage_id,archive_id)<>rehearsal_id or public.rehearse_qr_cutover(rehearsal_id,stage_id,archive_id)<>rehearsal_id then raise exception 'Rehearsal retry failed'; end if;
  evidence:=public.read_legacy_qr(archive_id); if evidence->>'receive'<>'TEST OLD RECEIVE' or decode(evidence->>'file_base64','base64')<>decode('89504e470d0a1a0a','hex') then raise exception 'Archive bytes missing'; end if;
  begin perform * from app_private.qr_rollback_archives; raise exception 'Direct access allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"f9000000-0000-4000-8000-000000000002","session_id":"fa000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform * from public.list_legacy_qr(); raise exception 'Non-owner archive access allowed'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
  if exists(select 1 from public.material_qr_pairs where product_id='fb000000-0000-4000-8000-000000000001') or exists(select 1 from public.inventory_movements where product_id='fb000000-0000-4000-8000-000000000001') then raise exception 'Rehearsal changed active codes or stock'; end if;
  if has_function_privilege('anon','public.read_legacy_qr(uuid)','execute') then raise exception 'Anonymous archive access allowed'; end if;
  begin delete from app_private.qr_rollback_archives where id='fd000000-0000-4000-8000-000000000002'; raise exception 'Archive deletion allowed'; exception when sqlstate '55000' then null; end;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"f9000000-0000-4000-8000-000000000002","session_id":"fa000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ begin begin perform public.activate_migration_qr('fd000000-0000-4000-8000-000000000001',true); raise exception 'Non-owner activation allowed'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"f9000000-0000-4000-8000-000000000001","session_id":"fa000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare stage record; stage_id uuid:='fd000000-0000-4000-8000-000000000001'; begin
  begin perform public.activate_migration_qr(stage_id,false); raise exception 'Unconfirmed activation allowed'; exception when invalid_parameter_value then null; end;
  if public.activate_migration_qr(stage_id,true)<>stage_id or public.activate_migration_qr(stage_id,true)<>stage_id then raise exception 'Activation or retry failed'; end if;
  select * into stage from public.list_migration_qr() where id=stage_id;
  if not stage.activated or not exists(select 1 from public.resolve_material_qr(stage.receive_id) where action='receive') or not exists(select 1 from public.resolve_material_qr(stage.pick_id) where action='pick') then raise exception 'Activated pair did not resolve correctly'; end if;
  begin perform public.rehearse_qr_cutover('fd000000-0000-4000-8000-000000000005',stage_id,'fd000000-0000-4000-8000-000000000002'); raise exception 'Active rehearsal allowed'; exception when invalid_parameter_value then null; end;
  perform public.write_material_qr_pair('fd000000-0000-4000-8000-000000000006',stage.product_id,stage_id);
  select * into stage from public.list_migration_qr() where id=stage_id;
  if not stage.activated or stage.is_current or exists(select 1 from public.resolve_material_qr(stage.receive_id)) then raise exception 'Replacement did not retire the activated pair'; end if;
end $$;
reset role;
