-- D-070: an atomic, protected physical count with retained scope and rows.
create table public.inventory_count_sessions (
  id uuid primary key,
  actor_user_id uuid not null references public.user_profiles(user_id),
  session_id uuid not null,
  confirmed_at timestamptz not null default now(),
  entries jsonb not null check (jsonb_typeof(entries) = 'array')
);
create table public.inventory_count_entries (
  count_session_id uuid not null references public.inventory_count_sessions(id),
  product_id uuid not null references public.material_products(id),
  stock_group_id uuid references public.substrate_stock_groups(id),
  expected_count integer not null check (expected_count >= 0),
  actual_count integer not null check (actual_count >= 0),
  movement_id bigint references public.inventory_movements(id),
  check ((expected_count = actual_count and movement_id is null) or (expected_count <> actual_count and movement_id is not null))
);
create index inventory_count_entries_session_idx on public.inventory_count_entries(count_session_id);
alter table public.inventory_count_sessions enable row level security;
alter table public.inventory_count_sessions force row level security;
alter table public.inventory_count_entries enable row level security;
alter table public.inventory_count_entries force row level security;
revoke all on public.inventory_count_sessions, public.inventory_count_entries from public, anon, authenticated;
grant select on public.inventory_count_sessions, public.inventory_count_entries to authenticated;
create policy inventory_count_sessions_read on public.inventory_count_sessions for select to authenticated using (app_private.has_permission('inventory.correct'));
create policy inventory_count_entries_read on public.inventory_count_entries for select to authenticated using (app_private.has_permission('inventory.correct'));
create trigger inventory_count_sessions_immutable before update or delete on public.inventory_count_sessions for each row execute function app_private.reject_evidence_mutation();
create trigger inventory_count_entries_immutable before update or delete on public.inventory_count_entries for each row execute function app_private.reject_evidence_mutation();

create function app_private.confirm_inventory_count(count_id uuid, count_entries jsonb)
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
    if previous <> expected then raise exception using errcode='40001', message='PRINTLAB_STALE_STOCK'; end if;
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
revoke all on function app_private.confirm_inventory_count(uuid,jsonb) from public, anon, authenticated;
grant execute on function app_private.confirm_inventory_count(uuid,jsonb) to authenticated;
create function public.confirm_inventory_count(count_id uuid,count_entries jsonb) returns uuid language sql security invoker set search_path='' as $$ select app_private.confirm_inventory_count(count_id,count_entries); $$;
revoke all on function public.confirm_inventory_count(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.confirm_inventory_count(uuid,jsonb) to authenticated;
