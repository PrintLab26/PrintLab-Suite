-- D-060: protected, append-only stock correction with stale-count rejection.
create function app_private.correct_inventory(operation_id uuid, product_id uuid, stock_group_id uuid, expected_count integer, corrected_count integer, reason_code text, reason_note text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); product public.material_products%rowtype; prior public.inventory_movements%rowtype;
  previous integer; length integer; weight numeric; delta integer; movement_id bigint;
  note text := nullif(pg_catalog.btrim(reason_note), '');
begin
  if actor is null or not app_private.has_permission('inventory.correct') then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if operation_id is null or product_id is null or expected_count is null or expected_count < 0 or corrected_count is null or corrected_count < 0
    or reason_code is null or reason_code not in ('physical_count_correction','missed_scan','damaged_discarded','incorrect_receipt','other')
    or (reason_code = 'other' and note is null) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation_id::text, 0));
  select * into prior from public.inventory_movements m where m.operation_id = correct_inventory.operation_id;
  if found then
    if prior.movement_type <> 'correction' or prior.actor_user_id <> actor or prior.product_id <> product_id
      or prior.substrate_stock_group_id is distinct from stock_group_id or prior.before_count <> expected_count
      or prior.after_count <> corrected_count or prior.reason_code is distinct from reason_code or prior.reason_note is distinct from note then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return prior.id;
  end if;
  select * into product from public.material_products p where p.id = correct_inventory.product_id for update;
  if not found or product.is_archived then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
  if product.product_kind = 'substrate' then
    select g.full_roll_count, g.metres_per_roll into previous, length from public.substrate_stock_groups g where g.id = stock_group_id and g.product_id = correct_inventory.product_id for update;
    if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    if previous <> expected_count then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_STOCK'; end if;
    if previous = corrected_count then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    update public.substrate_stock_groups set full_roll_count = corrected_count, version = version + 1, updated_at = now() where id = stock_group_id;
  elsif product.product_kind = 'coating_adhesive' and stock_group_id is null then
    select s.kilograms_per_container into weight from public.coating_adhesive_specifications s where s.product_id = correct_inventory.product_id;
    select s.full_container_count into previous from public.coating_adhesive_stock s where s.product_id = correct_inventory.product_id for update;
    if not found or weight is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    if previous <> expected_count then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_STOCK'; end if;
    if previous = corrected_count then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    update public.coating_adhesive_stock set full_container_count = corrected_count, version = version + 1, updated_at = now() where coating_adhesive_stock.product_id = correct_inventory.product_id;
  else raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
  delta := corrected_count - previous;
  insert into public.inventory_movements(operation_id, product_id, substrate_stock_group_id, movement_type, item_count_delta, before_count, after_count, metres_per_roll, metre_delta, kilogram_delta, reason_code, reason_note, actor_user_id, actor_context)
    values (operation_id, product_id, stock_group_id, 'correction', delta, previous, corrected_count, length, delta::bigint * length, delta * weight, reason_code, note, actor, 'named_user') returning id into movement_id;
  return movement_id;
end $$;
revoke all on function app_private.correct_inventory(uuid,uuid,uuid,integer,integer,text,text) from public, anon, authenticated;
grant execute on function app_private.correct_inventory(uuid,uuid,uuid,integer,integer,text,text) to authenticated;
create function public.correct_inventory(operation_id uuid, product_id uuid, stock_group_id uuid, expected_count integer, corrected_count integer, reason_code text, reason_note text)
returns bigint language sql security invoker set search_path = '' as $$
  select app_private.correct_inventory(operation_id,product_id,stock_group_id,expected_count,corrected_count,reason_code,reason_note);
$$;
revoke all on function public.correct_inventory(uuid,uuid,uuid,integer,integer,text,text) from public, anon, authenticated;
grant execute on function public.correct_inventory(uuid,uuid,uuid,integer,integer,text,text) to authenticated;
