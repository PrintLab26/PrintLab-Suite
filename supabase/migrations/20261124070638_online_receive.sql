-- D-045, D-052, D-058, D-105: minimum order/receipt foundation.
create table public.inventory_orders (
  id uuid primary key default extensions.gen_random_uuid(),
  product_id uuid not null references public.material_products(id),
  ordered_count integer not null check (ordered_count > 0),
  ordered_metres_per_roll integer check (ordered_metres_per_roll > 0),
  received_count integer not null default 0 check (received_count >= 0),
  expected_delivery_date date not null,
  order_date date not null default current_date,
  supplier text,
  supplier_reference text,
  notes text,
  is_closed boolean not null default false
);
alter table public.inventory_orders enable row level security;
alter table public.inventory_orders force row level security;
revoke all on public.inventory_orders from public, anon, authenticated;
grant select on public.inventory_orders to authenticated;
create policy inventory_orders_read on public.inventory_orders for select to authenticated
  using (app_private.current_session_meets_assurance());
create index inventory_orders_product_idx on public.inventory_orders(product_id);

create table public.inventory_receipts (
  movement_id bigint primary key references public.inventory_movements(id),
  order_id uuid references public.inventory_orders(id),
  ordered_count integer,
  ordered_metres_per_roll integer,
  remaining_before integer,
  session_id uuid not null,
  check ((order_id is null and ordered_count is null and ordered_metres_per_roll is null and remaining_before is null)
    or (order_id is not null and ordered_count is not null and remaining_before is not null))
);
alter table public.inventory_receipts enable row level security;
alter table public.inventory_receipts force row level security;
revoke all on public.inventory_receipts from public, anon, authenticated;
grant select on public.inventory_receipts to authenticated;
create policy inventory_receipts_read on public.inventory_receipts for select to authenticated
  using (app_private.current_session_meets_assurance());
create trigger inventory_receipts_immutable before update or delete on public.inventory_receipts
  for each row execute function app_private.reject_evidence_mutation();
create index inventory_receipts_order_idx on public.inventory_receipts(order_id);

create function app_private.receive_inventory(
  operation_id uuid, product_id uuid, item_count integer, metres_per_roll integer, order_id uuid
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  session_id uuid := app_private.request_session_id();
  product public.material_products%rowtype;
  order_row public.inventory_orders%rowtype;
  prior public.inventory_movements%rowtype;
  prior_order uuid;
  group_id uuid;
  previous integer;
  movement_id bigint;
  weight numeric;
begin
  if actor is null or not app_private.current_session_meets_assurance() then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if operation_id is null or product_id is null or item_count is null or item_count <= 0 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_RECEIPT';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation_id::text, 0));
  select * into prior from public.inventory_movements m where m.operation_id = receive_inventory.operation_id;
  if found then
    select r.order_id into prior_order from public.inventory_receipts r where r.movement_id = prior.id;
    if not found or prior.movement_type <> 'receive' or prior.actor_user_id <> actor
       or prior.product_id <> product_id or prior.item_count_delta <> item_count
       or prior.metres_per_roll is distinct from metres_per_roll or prior_order is distinct from order_id then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return prior.id;
  end if;
  select * into product from public.material_products p
    where p.id = receive_inventory.product_id for update;
  if not found or product.is_archived then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_RECEIPT';
  end if;
  if product.product_kind = 'substrate' and (metres_per_roll is null or metres_per_roll <= 0)
    or product.product_kind = 'coating_adhesive' and metres_per_roll is not null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_RECEIPT';
  end if;
  if order_id is not null then
    select * into order_row from public.inventory_orders o where o.id = receive_inventory.order_id for update;
    if not found or order_row.product_id <> product_id or order_row.is_closed
      or order_row.received_count >= order_row.ordered_count
      or (product.product_kind = 'substrate' and order_row.ordered_metres_per_roll is null)
      or (product.product_kind = 'coating_adhesive' and order_row.ordered_metres_per_roll is not null) then
      raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_ORDER';
    end if;
  end if;
  if product.product_kind = 'substrate' then
    if order_id is null and not exists (
      select 1 from public.substrate_stock_groups g
      where g.product_id = receive_inventory.product_id and g.metres_per_roll = receive_inventory.metres_per_roll
    ) then
      raise exception using errcode = '22023', message = 'PRINTLAB_STOCK_GROUP_NOT_FOUND';
    end if;
    insert into public.substrate_stock_groups(product_id, metres_per_roll, full_roll_count)
      values (product_id, metres_per_roll, 0) on conflict on constraint substrate_stock_groups_product_id_metres_per_roll_key do nothing;
    select g.id, g.full_roll_count into group_id, previous from public.substrate_stock_groups g
      where g.product_id = receive_inventory.product_id and g.metres_per_roll = receive_inventory.metres_per_roll for update;
    update public.substrate_stock_groups set full_roll_count = previous + item_count,
      version = version + 1, updated_at = now() where id = group_id;
  else
    select s.kilograms_per_container into weight from public.coating_adhesive_specifications s where s.product_id = receive_inventory.product_id;
    select s.full_container_count into previous from public.coating_adhesive_stock s where s.product_id = receive_inventory.product_id for update;
    if not found then
      raise exception using errcode = '22023', message = 'PRINTLAB_STOCK_NOT_RECORDED';
    end if;
    update public.coating_adhesive_stock set full_container_count = previous + item_count,
      version = version + 1, updated_at = now() where coating_adhesive_stock.product_id = receive_inventory.product_id;
  end if;
  insert into public.inventory_movements(operation_id, product_id, substrate_stock_group_id, movement_type,
    item_count_delta,before_count,after_count,metres_per_roll,metre_delta,kilogram_delta,actor_user_id,actor_context)
  values (operation_id,product_id,group_id,'receive',item_count,previous,previous + item_count,metres_per_roll,
    case when metres_per_roll is not null then item_count::bigint * metres_per_roll end,
    case when weight is not null then item_count * weight end,actor,'named_user') returning id into movement_id;
  insert into public.inventory_receipts(movement_id,order_id,ordered_count,ordered_metres_per_roll,remaining_before,session_id)
  values (movement_id,order_id,order_row.ordered_count,order_row.ordered_metres_per_roll,
    case when order_id is not null then order_row.ordered_count - order_row.received_count end, session_id);
  if order_id is not null then
    update public.inventory_orders set received_count = received_count + item_count
      where id = receive_inventory.order_id;
  end if;
  return movement_id;
end $$;
revoke all on function app_private.receive_inventory(uuid,uuid,integer,integer,uuid) from public, anon, authenticated;
grant execute on function app_private.receive_inventory(uuid,uuid,integer,integer,uuid) to authenticated;
create function public.receive_inventory(operation_id uuid, product_id uuid, item_count integer, metres_per_roll integer, order_id uuid)
returns bigint language sql security invoker set search_path = '' as $$
  select app_private.receive_inventory(operation_id,product_id,item_count,metres_per_roll,order_id);
$$;
revoke all on function public.receive_inventory(uuid,uuid,integer,integer,uuid) from public, anon, authenticated;
grant execute on function public.receive_inventory(uuid,uuid,integer,integer,uuid) to authenticated;
