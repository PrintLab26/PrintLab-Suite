-- Slice 4: coating/adhesive product settings. D-056, D-057, D-063, D-071, D-140.
create function public.save_coating_adhesive_product(
  product_id uuid, expected_version bigint, display_name text,
  storage_location text, low_stock_count integer, kilograms_per_container numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved_id uuid;
  current_version bigint;
  current_weight numeric;
begin
  if not (select app_private.has_permission('inventory.products_manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if nullif(pg_catalog.btrim(display_name), '') is null
     or nullif(pg_catalog.btrim(storage_location), '') is null
     or low_stock_count is null or low_stock_count < 0
     or kilograms_per_container is null or kilograms_per_container <= 0
     or kilograms_per_container <> pg_catalog.round(kilograms_per_container, 3) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PRODUCT';
  end if;
  if product_id is null then
    if expected_version is not null then
      raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PRODUCT';
    end if;
    insert into public.material_products (product_kind, display_name, storage_location, low_stock_count)
    values ('coating_adhesive', pg_catalog.btrim(display_name), pg_catalog.btrim(storage_location), low_stock_count)
    returning id into saved_id;
    insert into public.coating_adhesive_specifications (product_id, kilograms_per_container)
    values (saved_id, kilograms_per_container);
    perform public.append_security_audit_event(auth.uid(), 'named_user', 'inventory.coating_adhesive.created',
      'succeeded', 'material_product', saved_id::text, pg_catalog.jsonb_build_object('version', 1));
  else
    select product.version, specification.kilograms_per_container into current_version, current_weight
    from public.material_products product join public.coating_adhesive_specifications specification on specification.product_id = product.id
    where product.id = save_coating_adhesive_product.product_id and product.product_kind = 'coating_adhesive'
    for update of product;
    if not found then raise exception using errcode = 'P0002', message = 'PRINTLAB_PRODUCT_NOT_FOUND'; end if;
    if expected_version is null or expected_version <> current_version then
      raise exception using errcode = '40001', message = 'PRINTLAB_VERSION_CONFLICT';
    end if;
    if current_weight is distinct from kilograms_per_container then
      raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PRODUCT';
    end if;
    update public.material_products product
    set display_name = pg_catalog.btrim(save_coating_adhesive_product.display_name),
        storage_location = pg_catalog.btrim(save_coating_adhesive_product.storage_location),
        low_stock_count = save_coating_adhesive_product.low_stock_count, version = current_version + 1
    where product.id = save_coating_adhesive_product.product_id;
    saved_id := product_id;
    perform public.append_security_audit_event(auth.uid(), 'named_user', 'inventory.coating_adhesive.updated',
      'succeeded', 'material_product', saved_id::text,
      pg_catalog.jsonb_build_object('previous_version', current_version, 'new_version', current_version + 1));
  end if;
  return saved_id;
end $$;

create function public.set_coating_adhesive_product_archived(product_id uuid, expected_version bigint, requested_archived boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare current_version bigint; current_archived boolean;
begin
  if not (select app_private.has_permission('inventory.products_manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if requested_archived is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PRODUCT'; end if;
  select product.version, product.is_archived into current_version, current_archived
  from public.material_products product where product.id = product_id and product.product_kind = 'coating_adhesive' for update;
  if not found then raise exception using errcode = 'P0002', message = 'PRINTLAB_PRODUCT_NOT_FOUND'; end if;
  if expected_version is null or expected_version <> current_version then
    raise exception using errcode = '40001', message = 'PRINTLAB_VERSION_CONFLICT';
  end if;
  if current_archived = requested_archived then return current_version; end if;
  update public.material_products product set is_archived = requested_archived, version = current_version + 1
  where product.id = product_id;
  perform public.append_security_audit_event(auth.uid(), 'named_user',
    case when requested_archived then 'inventory.coating_adhesive.archived' else 'inventory.coating_adhesive.restored' end,
    'succeeded', 'material_product', product_id::text,
    pg_catalog.jsonb_build_object('previous_version', current_version, 'new_version', current_version + 1));
  return current_version + 1;
end $$;

revoke all on function public.save_coating_adhesive_product(uuid, bigint, text, text, integer, numeric) from public, anon, authenticated;
revoke all on function public.set_coating_adhesive_product_archived(uuid, bigint, boolean) from public, anon, authenticated;
grant execute on function public.save_coating_adhesive_product(uuid, bigint, text, text, integer, numeric) to authenticated;
grant execute on function public.set_coating_adhesive_product_archived(uuid, bigint, boolean) to authenticated;
