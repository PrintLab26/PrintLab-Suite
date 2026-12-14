-- Run after migration inside a rollback-only transaction.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('a1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','qr-test@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('a1000000-0000-4000-8000-000000000001','test.qr','test.qr','Test QR');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','named_remote');
insert into public.material_products(id,product_kind,display_name,storage_location) values ('a3000000-0000-4000-8000-000000000001','substrate','Test QR substrate','Test');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin begin perform public.write_material_qr_pair('a4000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001',null); raise exception 'Permissionless creation accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
insert into public.user_permissions(user_id,permission_code) values ('a1000000-0000-4000-8000-000000000001','inventory.qr_replace');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin begin perform public.write_material_qr_pair('a4000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001',null); raise exception 'AAL1 creation accepted'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare first_pair uuid; second_pair uuid; old_receive uuid; old_pick uuid; begin
 first_pair:=public.write_material_qr_pair('a4000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001',null);
 if first_pair<>public.write_material_qr_pair('a4000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001',null) then raise exception 'Retry changed pair'; end if;
 select receive_id,pick_id into old_receive,old_pick from public.material_qr_pairs where id=first_pair;
 if not exists(select 1 from public.resolve_material_qr(old_receive) where action='receive') or not exists(select 1 from public.resolve_material_qr(old_pick) where action='pick') then raise exception 'Resolution failed'; end if;
 second_pair:=public.write_material_qr_pair('a4000000-0000-4000-8000-000000000002','a3000000-0000-4000-8000-000000000001',first_pair);
 if second_pair=first_pair or exists(select 1 from public.resolve_material_qr(old_receive)) or exists(select 1 from public.resolve_material_qr(old_pick)) then raise exception 'Replacement failed'; end if;
 begin perform public.write_material_qr_pair('a4000000-0000-4000-8000-000000000003','a3000000-0000-4000-8000-000000000001',first_pair); raise exception 'Stale replacement accepted'; exception when serialization_failure then null; end;
end $$;
reset role;
do $$ begin if has_function_privilege('anon','public.resolve_material_qr(uuid)','execute') or has_function_privilege('anon','public.write_material_qr_pair(uuid,uuid,uuid)','execute') then raise exception 'Anonymous QR access allowed'; end if; if not exists(select 1 from public.security_audit_events where action_code='inventory.qr.replaced' and target_reference='a3000000-0000-4000-8000-000000000001' and safe_metadata->>'old_receive' is not null and safe_metadata->>'old_pick' is not null) then raise exception 'Replacement audit missing'; end if; end $$;
