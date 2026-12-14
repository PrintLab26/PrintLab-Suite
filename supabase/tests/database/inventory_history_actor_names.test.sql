-- Synthetic fixtures only. Run with the migration in the same rollback transaction.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
('51000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','history-viewer@example.invalid','',now(),now()),
('51000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','history-actor@example.invalid','',now(),now()),
('51000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','history-unrelated@example.invalid','',now(),now());
insert into public.user_profiles (user_id, username, normalized_username, display_name) values
('51000000-0000-4000-8000-000000000001','test.history.viewer','test.history.viewer','Viewer'),
('51000000-0000-4000-8000-000000000002','test.history.actor','test.history.actor','Test Actor'),
('51000000-0000-4000-8000-000000000003','test.history.other','test.history.other','Unrelated');
insert into auth.sessions (id,user_id,created_at,updated_at,refreshed_at,aal)
values ('52000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001',now(),now(),now(),'aal1');
insert into public.session_access_contexts (session_id,user_id,access_mode)
values ('52000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','named_remote');
insert into public.material_products (id,product_kind,display_name,storage_location)
values ('53000000-0000-4000-8000-000000000001','substrate','Test history','Test');
insert into public.inventory_movements (id,operation_id,product_id,movement_type,item_count_delta,before_count,after_count,actor_user_id,actor_context)
overriding system value values (987654321,'54000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','opening',1,0,1,'51000000-0000-4000-8000-000000000002','named_user');
set local role authenticated;
set local request.jwt.claims = '{"sub":"51000000-0000-4000-8000-000000000001","session_id":"52000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  if (select display_name from public.inventory_history_actor_names(array[987654321::bigint])) <> 'Test Actor'
    or (select count(*) from public.inventory_history_actor_names(array[987654322::bigint])) <> 0
    or (select count(*) from public.inventory_history_actor_names(array_fill(987654321::bigint,array[21]))) <> 0
    or (select count(*) from public.user_profiles where display_name = 'Test Actor') <> 0 then
    raise exception 'Actor lookup scope or ordinary profile isolation failed';
  end if;
end $$;
reset role;
insert into public.session_revocations (session_id,user_id,reason_code)
values ('52000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','security_event');
set local role authenticated;
do $$ begin
  if exists (select 1 from public.inventory_history_actor_names(array[987654321::bigint])) then raise exception 'Revoked session retained actor access'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.inventory_history_actor_names(bigint[])','execute') then raise exception 'Anonymous execution allowed'; end if;
end $$;
