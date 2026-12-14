-- PrintLab Suite Slice 4: protected substrate product records and settings.
-- Decisions: D-046, D-063 through D-066, D-071, D-105, D-140, D-141.

create or replace function public.save_substrate_product(
  product_id uuid,
  expected_version bigint,
  display_name text,
  supplier_manufacturer text,
  supplier_product_code text,
  reporting_group text,
  storage_location text,
  low_stock_count integer,
  technical_notes text,
  width_mm numeric,
  material_family text,
  appearance text,
  thickness_micrometres numeric,
  grammage_g_per_m2 numeric,
  treatment_specification text,
  core_diameter_mm numeric,
  face_material_code text,
  adhesive_code text,
  liner_code text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_user_id uuid := (select auth.uid());
  saved_product_id uuid;
  current_version bigint;
  current_width numeric;
begin
  if not (select app_private.has_permission('inventory.products_manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;

  if nullif(pg_catalog.btrim(display_name), '') is null
    or nullif(pg_catalog.btrim(supplier_manufacturer), '') is null
    or nullif(pg_catalog.btrim(supplier_product_code), '') is null
    or nullif(pg_catalog.btrim(storage_location), '') is null
    or low_stock_count is null or low_stock_count < 0
    or width_mm is null or width_mm <= 0
    or thickness_micrometres is not null and thickness_micrometres <= 0
    or grammage_g_per_m2 is not null and grammage_g_per_m2 <= 0
    or core_diameter_mm is not null and core_diameter_mm <= 0
  then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_SUBSTRATE_PRODUCT';
  end if;

  if product_id is null then
    if expected_version is not null then
      raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_SUBSTRATE_PRODUCT';
    end if;

    insert into public.material_products (
      product_kind, display_name, supplier_manufacturer, supplier_product_code,
      reporting_group, storage_location, low_stock_count, technical_notes
    ) values (
      'substrate', pg_catalog.btrim(display_name), pg_catalog.btrim(supplier_manufacturer),
      pg_catalog.btrim(supplier_product_code), nullif(pg_catalog.btrim(reporting_group), ''),
      pg_catalog.btrim(storage_location), low_stock_count,
      nullif(pg_catalog.btrim(technical_notes), '')
    ) returning id into saved_product_id;

    insert into public.substrate_specifications (
      product_id, width_mm, material_family, appearance, thickness_micrometres,
      grammage_g_per_m2, treatment_specification, core_diameter_mm,
      face_material_code, adhesive_code, liner_code
    ) values (
      saved_product_id, width_mm, nullif(pg_catalog.btrim(material_family), ''),
      nullif(pg_catalog.btrim(appearance), ''), thickness_micrometres,
      grammage_g_per_m2, nullif(pg_catalog.btrim(treatment_specification), ''),
      core_diameter_mm, nullif(pg_catalog.btrim(face_material_code), ''),
      nullif(pg_catalog.btrim(adhesive_code), ''), nullif(pg_catalog.btrim(liner_code), '')
    );

    perform public.append_security_audit_event(
      actor_user_id, 'named_user', 'inventory.substrate.created', 'succeeded',
      'material_product', saved_product_id::text,
      pg_catalog.jsonb_build_object('version', 1)
    );
  else
    select product.version
    into current_version
    from public.material_products product
    where product.id = product_id and product.product_kind = 'substrate'
    for update;

    if not found then
      raise exception using errcode = 'P0002', message = 'PRINTLAB_SUBSTRATE_PRODUCT_NOT_FOUND';
    end if;
    if expected_version is null or expected_version <> current_version then
      raise exception using errcode = '40001', message = 'PRINTLAB_VERSION_CONFLICT';
    end if;
    select specification.width_mm into current_width
    from public.substrate_specifications specification
    where specification.product_id = save_substrate_product.product_id;
    if current_width is distinct from width_mm then
      raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_SUBSTRATE_PRODUCT';
    end if;

    update public.material_products
    set display_name = pg_catalog.btrim(save_substrate_product.display_name),
        supplier_manufacturer = pg_catalog.btrim(save_substrate_product.supplier_manufacturer),
        supplier_product_code = pg_catalog.btrim(save_substrate_product.supplier_product_code),
        reporting_group = nullif(pg_catalog.btrim(save_substrate_product.reporting_group), ''),
        storage_location = pg_catalog.btrim(save_substrate_product.storage_location),
        low_stock_count = save_substrate_product.low_stock_count,
        technical_notes = nullif(pg_catalog.btrim(save_substrate_product.technical_notes), ''),
        version = current_version + 1
    where id = product_id;

    update public.substrate_specifications
    set width_mm = save_substrate_product.width_mm,
        material_family = nullif(pg_catalog.btrim(save_substrate_product.material_family), ''),
        appearance = nullif(pg_catalog.btrim(save_substrate_product.appearance), ''),
        thickness_micrometres = save_substrate_product.thickness_micrometres,
        grammage_g_per_m2 = save_substrate_product.grammage_g_per_m2,
        treatment_specification = nullif(pg_catalog.btrim(save_substrate_product.treatment_specification), ''),
        core_diameter_mm = save_substrate_product.core_diameter_mm,
        face_material_code = nullif(pg_catalog.btrim(save_substrate_product.face_material_code), ''),
        adhesive_code = nullif(pg_catalog.btrim(save_substrate_product.adhesive_code), ''),
        liner_code = nullif(pg_catalog.btrim(save_substrate_product.liner_code), '')
    where substrate_specifications.product_id = save_substrate_product.product_id;

    if not found then
      raise exception using errcode = 'P0002', message = 'PRINTLAB_SUBSTRATE_PRODUCT_NOT_FOUND';
    end if;

    saved_product_id := product_id;
    perform public.append_security_audit_event(
      actor_user_id, 'named_user', 'inventory.substrate.updated', 'succeeded',
      'material_product', saved_product_id::text,
      pg_catalog.jsonb_build_object('previous_version', current_version, 'new_version', current_version + 1)
    );
  end if;

  return saved_product_id;
end;
$$;

create or replace function public.set_substrate_product_archived(
  product_id uuid,
  expected_version bigint,
  requested_archived boolean
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_user_id uuid := (select auth.uid());
  current_version bigint;
  current_archived boolean;
begin
  if not (select app_private.has_permission('inventory.products_manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if requested_archived is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_SUBSTRATE_PRODUCT';
  end if;

  select product.version, product.is_archived
  into current_version, current_archived
  from public.material_products product
  where product.id = product_id and product.product_kind = 'substrate'
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'PRINTLAB_SUBSTRATE_PRODUCT_NOT_FOUND';
  end if;
  if expected_version is null or expected_version <> current_version then
    raise exception using errcode = '40001', message = 'PRINTLAB_VERSION_CONFLICT';
  end if;
  if current_archived = requested_archived then
    return current_version;
  end if;

  update public.material_products
  set is_archived = requested_archived,
      version = current_version + 1
  where id = product_id;

  perform public.append_security_audit_event(
    actor_user_id, 'named_user',
    case when requested_archived then 'inventory.substrate.archived' else 'inventory.substrate.restored' end,
    'succeeded', 'material_product', product_id::text,
    pg_catalog.jsonb_build_object('previous_version', current_version, 'new_version', current_version + 1)
  );

  return current_version + 1;
end;
$$;

revoke all on function public.save_substrate_product(
  uuid, bigint, text, text, text, text, text, integer, text, numeric, text,
  text, numeric, numeric, text, numeric, text, text, text
) from public, anon, authenticated;
revoke all on function public.set_substrate_product_archived(uuid, bigint, boolean)
from public, anon, authenticated;

grant execute on function public.save_substrate_product(
  uuid, bigint, text, text, text, text, text, integer, text, numeric, text,
  text, numeric, numeric, text, numeric, text, text, text
) to authenticated;
grant execute on function public.set_substrate_product_archived(uuid, bigint, boolean)
to authenticated;
