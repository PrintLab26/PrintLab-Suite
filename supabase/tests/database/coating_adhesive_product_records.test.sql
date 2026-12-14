-- Fake fixtures only; all changes roll back.
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values ('73000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'coating-test@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username, display_name)
values ('73000000-0000-4000-8000-000000000001', 'fake.coating', 'fake.coating', 'Fake coating');
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values ('74000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal2');
insert into public.session_access_contexts (session_id, user_id, access_mode)
values ('74000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000001', 'named_remote');
insert into public.user_permissions (user_id, permission_code)
values ('73000000-0000-4000-8000-000000000001', 'inventory.products_manage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"73000000-0000-4000-8000-000000000001","session_id":"74000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  begin
    perform public.save_coating_adhesive_product(null, null, 'Denied', 'A1', 1, 5);
    raise exception 'AAL1 unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"73000000-0000-4000-8000-000000000001","session_id":"74000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ declare id uuid; begin
  id := public.save_coating_adhesive_product(null, null, 'Fake varnish', 'A1', 12, 5);
  if not exists (select 1 from public.coating_adhesive_specifications s where s.product_id = id and s.kilograms_per_container = 5) then
    raise exception 'Missing specification';
  end if;
  perform public.save_coating_adhesive_product(id, 1, 'Fake varnish', 'B1', 10, 5);
  begin
    perform public.save_coating_adhesive_product(id, 1, 'Stale', 'B1', 10, 5);
    raise exception 'Stale update allowed';
  exception when serialization_failure then null; end;
  begin
    perform public.save_coating_adhesive_product(id, 2, 'Fake varnish', 'B1', 10, 10);
    raise exception 'Changed fixed weight';
  exception when invalid_parameter_value then null; end;
  perform public.set_coating_adhesive_product_archived(id, 2, true);
end $$;
reset role;
do $$ begin
  if (select count(*) from public.security_audit_events where actor_user_id = '73000000-0000-4000-8000-000000000001' and action_code like 'inventory.coating_adhesive.%') <> 3 then
    raise exception 'Missing audit evidence';
  end if;
end $$;
rollback;
