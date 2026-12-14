-- Slice 4 task 11: protected substrate catalogue operations. All rows roll back.
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values (
  '71000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'substrate.owner@example.invalid', '', now(), now()
);
insert into public.user_profiles (user_id, username, normalized_username, display_name)
values (
  '71000000-0000-4000-8000-000000000001',
  'substrate.owner', 'substrate.owner', 'DEMO Substrate Owner'
);
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values (
  '72000000-0000-4000-8000-000000000001',
  '71000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal2'
);
insert into public.session_access_contexts (session_id, user_id, access_mode)
values (
  '72000000-0000-4000-8000-000000000001',
  '71000000-0000-4000-8000-000000000001', 'named_remote'
);
insert into public.user_permissions (user_id, permission_code, granted_by)
values (
  '71000000-0000-4000-8000-000000000001',
  'inventory.products_manage',
  '71000000-0000-4000-8000-000000000001'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"71000000-0000-4000-8000-000000000001","session_id":"72000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
begin
  begin
    perform public.save_substrate_product(
      null, null, 'Denied', 'Example Supplier', 'DENIED-330', null, 'A1', 2, null,
      330, 'Film', 'White', 20, null, 'Corona', 76, null, null, null
    );
    raise exception 'AAL1 substrate administration unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claims = '{"sub":"71000000-0000-4000-8000-000000000001","session_id":"72000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare
  created_id uuid;
  new_version bigint;
begin
  begin
    insert into public.material_products (product_kind, display_name, storage_location)
    values ('substrate', 'Direct write', 'A1');
    raise exception 'Direct substrate write unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  created_id := public.save_substrate_product(
    null, null, 'DEMO Self-Adhesive White', 'Example Supplier', 'DEMO-SA-330',
    'Self-adhesive white', 'DEMO-B2', 3, 'FAKE DEVELOPMENT DATA',
    330, 'Self-adhesive', 'White', null, 80, null, 76,
    'FACE-80', 'ADH-PERM', 'LINER-60'
  );

  if not exists (
    select 1
    from public.material_products product
    join public.substrate_specifications specification on specification.product_id = product.id
    where product.id = created_id
      and product.product_kind = 'substrate'
      and product.version = 1
      and product.low_stock_count = 3
      and specification.width_mm = 330
      and specification.face_material_code = 'FACE-80'
  ) then
    raise exception 'Substrate product was not stored atomically';
  end if;

  perform public.save_substrate_product(
    created_id, 1, 'DEMO Self-Adhesive White', 'Example Supplier', 'DEMO-SA-330',
    'Self-adhesive white', 'DEMO-B3', 4, 'UPDATED FAKE DEVELOPMENT DATA',
    330, 'Self-adhesive', 'White', null, 82, null, 76,
    'FACE-82', 'ADH-PERM', 'LINER-60'
  );

  if not exists (
    select 1 from public.material_products
    where id = created_id and version = 2 and storage_location = 'DEMO-B3' and low_stock_count = 4
  ) then
    raise exception 'Substrate product update or version increment failed';
  end if;

  begin
    perform public.save_substrate_product(
      created_id, 2, 'DEMO Self-Adhesive White', 'Example Supplier', 'DEMO-SA-330', null,
      'DEMO-B3', 4, null, 250, null, null, null, null, null, null, null, null, null
    );
    raise exception 'Changing a fixed substrate width unexpectedly succeeded';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.save_substrate_product(
      created_id, 1, 'Stale edit', 'Example Supplier', 'DEMO-SA-330', null,
      'DEMO-B3', 4, null, 330, null, null, null, null, null, null, null, null, null
    );
    raise exception 'Stale substrate update unexpectedly succeeded';
  exception when serialization_failure then null;
  end;

  new_version := public.set_substrate_product_archived(created_id, 2, true);
  if new_version <> 3 or not exists (
    select 1 from public.material_products where id = created_id and is_archived and version = 3
  ) then
    raise exception 'Substrate archive operation failed';
  end if;

end;
$$;

reset role;
do $$
begin
  if (
    select count(*) from public.security_audit_events
    where actor_user_id = '71000000-0000-4000-8000-000000000001'
      and action_code in ('inventory.substrate.created', 'inventory.substrate.updated', 'inventory.substrate.archived')
  ) <> 3 then
    raise exception 'Substrate product audit evidence is incomplete';
  end if;
end;
$$;

rollback;
