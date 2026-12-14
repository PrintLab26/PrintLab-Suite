-- Avoid PostgREST retrying deliberate stale-stock conflicts as serialization failures.
create or replace function app_private.correct_inventory(operation_id uuid, product_id uuid, stock_group_id uuid, expected_count integer, corrected_count integer, reason_code text, reason_note text)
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
    if previous <> expected_count then raise exception using errcode = 'P0001', message = 'PRINTLAB_STALE_STOCK'; end if;
    if previous = corrected_count then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    update public.substrate_stock_groups set full_roll_count = corrected_count, version = version + 1, updated_at = now() where id = stock_group_id;
  elsif product.product_kind = 'coating_adhesive' and stock_group_id is null then
    select s.kilograms_per_container into weight from public.coating_adhesive_specifications s where s.product_id = correct_inventory.product_id;
    select s.full_container_count into previous from public.coating_adhesive_stock s where s.product_id = correct_inventory.product_id for update;
    if not found or weight is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    if previous <> expected_count then raise exception using errcode = 'P0001', message = 'PRINTLAB_STALE_STOCK'; end if;
    if previous = corrected_count then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
    update public.coating_adhesive_stock set full_container_count = corrected_count, version = version + 1, updated_at = now() where coating_adhesive_stock.product_id = correct_inventory.product_id;
  else raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_CORRECTION'; end if;
  delta := corrected_count - previous;
  insert into public.inventory_movements(operation_id, product_id, substrate_stock_group_id, movement_type, item_count_delta, before_count, after_count, metres_per_roll, metre_delta, kilogram_delta, reason_code, reason_note, actor_user_id, actor_context)
    values (operation_id, product_id, stock_group_id, 'correction', delta, previous, corrected_count, length, delta::bigint * length, delta * weight, reason_code, note, actor, 'named_user') returning id into movement_id;
  return movement_id;
end $$;

create or replace function app_private.confirm_inventory_count(count_id uuid, count_entries jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); row_data jsonb; product public.material_products%rowtype; previous integer;
  actual integer; expected integer; v_group_id uuid; v_product_id uuid; length integer; weight numeric; delta integer;
  movement_id bigint; existing public.inventory_count_sessions%rowtype;
begin
  if actor is null or not app_private.has_permission('inventory.correct') then raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED'; end if;
  if count_id is null or count_entries is null or jsonb_typeof(count_entries) <> 'array' or jsonb_array_length(count_entries) = 0 then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(count_id::text,0));
  select * into existing from public.inventory_count_sessions s where s.id=count_id;
  if found then
    if existing.actor_user_id <> actor or existing.entries is distinct from count_entries then raise exception using errcode='22023', message='PRINTLAB_OPERATION_CONFLICT'; end if;
    return count_id;
  end if;
  if exists(select 1 from jsonb_array_elements(count_entries) e group by e->>'product_id', e->>'stock_group_id' having count(*) > 1) then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
  insert into public.inventory_count_sessions(id,actor_user_id,session_id,entries) values (count_id,actor,app_private.request_session_id(),count_entries);
  for row_data in select e from jsonb_array_elements(count_entries) e order by e->>'product_id', e->>'stock_group_id' loop
    begin
      v_product_id := (row_data->>'product_id')::uuid; v_group_id := (row_data->>'stock_group_id')::uuid;
      expected := (row_data->>'expected_count')::integer; actual := (row_data->>'actual_count')::integer;
    exception when invalid_text_representation or numeric_value_out_of_range then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end;
    if v_product_id is null or expected is null or actual is null or expected < 0 or actual < 0 then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
    select * into product from public.material_products p where p.id=v_product_id for update;
    if not found or product.is_archived then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
    length := null; weight := null; movement_id := null;
    if product.product_kind='substrate' then
      select g.full_roll_count,g.metres_per_roll into previous,length from public.substrate_stock_groups g where g.id=v_group_id and g.product_id=v_product_id for update;
      if not found then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
    elsif product.product_kind='coating_adhesive' and v_group_id is null then
      select s.kilograms_per_container into weight from public.coating_adhesive_specifications s where s.product_id=v_product_id;
      select s.full_container_count into previous from public.coating_adhesive_stock s where s.product_id=v_product_id for update;
      if not found or weight is null then raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
    else raise exception using errcode='22023', message='PRINTLAB_INVALID_COUNT'; end if;
    if previous <> expected then raise exception using errcode='P0001', message='PRINTLAB_STALE_STOCK'; end if;
    delta := actual - expected;
    if delta <> 0 then
      if v_group_id is not null then update public.substrate_stock_groups set full_roll_count=actual, version=version+1, updated_at=now() where id=v_group_id;
      else update public.coating_adhesive_stock s set full_container_count=actual, version=version+1, updated_at=now() where s.product_id=v_product_id; end if;
      insert into public.inventory_movements(operation_id,product_id,substrate_stock_group_id,movement_type,item_count_delta,before_count,after_count,metres_per_roll,metre_delta,kilogram_delta,reason_code,actor_user_id,actor_context)
        values (extensions.gen_random_uuid(),v_product_id,v_group_id,'physical_count',delta,expected,actual,length,delta::bigint*length,delta*weight,'physical_count_correction',actor,'named_user') returning id into movement_id;
    end if;
    insert into public.inventory_count_entries(count_session_id,product_id,stock_group_id,expected_count,actual_count,movement_id) values (count_id,v_product_id,v_group_id,expected,actual,movement_id);
  end loop;
  return count_id;
end $$;
