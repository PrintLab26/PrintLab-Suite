-- D-044 and D-058: one physical item per confirmed Pick.
create function app_private.pick_inventory(operation_id uuid, product_id uuid, stock_group_id uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  product public.material_products%rowtype;
  prior public.inventory_movements%rowtype;
  previous integer;
  length integer;
  weight numeric;
  movement_id bigint;
begin
  if actor is null or not app_private.current_session_meets_assurance() then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if operation_id is null or product_id is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PICK';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation_id::text, 0));
  select * into prior from public.inventory_movements m where m.operation_id = pick_inventory.operation_id;
  if found then
    if prior.movement_type <> 'pick' or prior.actor_user_id <> actor or prior.product_id <> product_id
       or prior.substrate_stock_group_id is distinct from stock_group_id then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return prior.id;
  end if;
  select * into product from public.material_products p where p.id = pick_inventory.product_id for update;
  if not found or product.is_archived then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PICK';
  end if;
  if product.product_kind = 'substrate' then
    select g.full_roll_count, g.metres_per_roll into previous, length from public.substrate_stock_groups g
      where g.id = stock_group_id and g.product_id = pick_inventory.product_id for update;
    if not found or previous < 1 then raise exception using errcode = '22023', message = 'PRINTLAB_STOCK_UNAVAILABLE'; end if;
    update public.substrate_stock_groups set full_roll_count = previous - 1, version = version + 1, updated_at = now() where id = stock_group_id;
  elsif product.product_kind = 'coating_adhesive' and stock_group_id is null then
    select s.kilograms_per_container into weight from public.coating_adhesive_specifications s where s.product_id = pick_inventory.product_id;
    select s.full_container_count into previous from public.coating_adhesive_stock s where s.product_id = pick_inventory.product_id for update;
    if not found or previous < 1 or weight is null then raise exception using errcode = '22023', message = 'PRINTLAB_STOCK_UNAVAILABLE'; end if;
    update public.coating_adhesive_stock set full_container_count = previous - 1, version = version + 1, updated_at = now() where coating_adhesive_stock.product_id = pick_inventory.product_id;
  else
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PICK';
  end if;
  insert into public.inventory_movements(operation_id, product_id, substrate_stock_group_id, movement_type, item_count_delta, before_count, after_count, metres_per_roll, metre_delta, kilogram_delta, actor_user_id, actor_context)
    values (operation_id, product_id, stock_group_id, 'pick', -1, previous, previous - 1, length, -length::bigint, -weight, actor, 'named_user') returning id into movement_id;
  return movement_id;
end $$;
revoke all on function app_private.pick_inventory(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function app_private.pick_inventory(uuid,uuid,uuid) to authenticated;
create function public.pick_inventory(operation_id uuid, product_id uuid, stock_group_id uuid)
returns bigint language sql security invoker set search_path = '' as $$
  select app_private.pick_inventory(operation_id,product_id,stock_group_id);
$$;
revoke all on function public.pick_inventory(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.pick_inventory(uuid,uuid,uuid) to authenticated;
