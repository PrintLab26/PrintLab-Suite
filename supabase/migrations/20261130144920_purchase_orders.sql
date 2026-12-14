-- D-048/D-052: order administration is protected; receipt remains the only stock-changing path.
alter table public.inventory_orders add column version bigint not null default 1,
  add column best_before_date date,
  add column close_kind text check (close_kind in ('cancelled','remainder_closed')),
  add column close_reason text;

create table public.inventory_order_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.inventory_orders(id),
  action text not null,
  actor_user_id uuid references public.user_profiles(user_id),
  occurred_at timestamptz not null default now(),
  before_values jsonb,
  after_values jsonb not null
);
alter table public.inventory_order_history enable row level security;
alter table public.inventory_order_history force row level security;
revoke all on public.inventory_order_history from public, anon, authenticated;
grant select on public.inventory_order_history to authenticated;
create policy inventory_order_history_read on public.inventory_order_history for select to authenticated using (app_private.current_session_meets_assurance());
create index inventory_order_history_order_idx on public.inventory_order_history(order_id, id);
create trigger inventory_order_history_immutable before update or delete on public.inventory_order_history for each row execute function app_private.reject_evidence_mutation();

create table app_private.inventory_order_commands (
  operation_id uuid primary key,
  actor_user_id uuid not null references public.user_profiles(user_id),
  request jsonb not null,
  order_id uuid not null references public.inventory_orders(id)
);
revoke all on app_private.inventory_order_commands from public, anon, authenticated;

create function app_private.record_order_history() returns trigger language plpgsql security definer set search_path='' as $$
declare change_action text;
begin
  if tg_op='UPDATE' then
    change_action := case when new.received_count is distinct from old.received_count then 'received'
      when new.close_kind='cancelled' and old.close_kind is distinct from new.close_kind then 'cancelled'
      when new.close_kind='remainder_closed' and old.close_kind is distinct from new.close_kind then 'remainder_closed'
      else 'edited' end;
  else change_action := 'created'; end if;
  insert into public.inventory_order_history(order_id,action,actor_user_id,before_values,after_values)
  values(new.id,change_action,auth.uid(),case when tg_op='UPDATE' then pg_catalog.to_jsonb(old) else null end,pg_catalog.to_jsonb(new));
  return new;
end $$;
create function app_private.advance_order_version() returns trigger language plpgsql set search_path='' as $$ begin new.version := old.version+1; return new; end $$;
create trigger inventory_order_version before update on public.inventory_orders for each row execute function app_private.advance_order_version();
create trigger inventory_order_history_record after insert or update on public.inventory_orders for each row execute function app_private.record_order_history();

create function app_private.manage_inventory_order(p_request jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare
  op uuid := (p_request->>'operationId')::uuid;
  target uuid := (p_request->>'orderId')::uuid;
  product uuid := (p_request->>'productId')::uuid;
  action text := p_request->>'action';
  expected bigint := nullif(p_request->>'version','')::bigint;
  qty integer := nullif(p_request->>'count','')::integer;
  metres integer := nullif(p_request->>'metres','')::integer;
  reason text := nullif(pg_catalog.btrim(p_request->>'reason'),'');
  previous public.inventory_orders%rowtype;
  command app_private.inventory_order_commands%rowtype;
begin
  if auth.uid() is null or not app_private.has_permission('inventory.orders_manage') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if op is null or target is null or action is null or action not in ('create','edit','cancel','close_remainder') then raise exception using errcode='22023',message='PRINTLAB_INVALID_ORDER'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(op::text,0));
  select * into command from app_private.inventory_order_commands c where c.operation_id=op;
  if found then
    if command.actor_user_id=auth.uid() and command.request=p_request then return command.order_id; end if;
    raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  if action='create' then
    if product is null or qty is null or qty<=0 or metres is null or metres<=0 or nullif(p_request->>'expectedDate','') is null or nullif(p_request->>'orderDate','') is null
      or not exists(select 1 from public.material_products p where p.id=product and p.product_kind='substrate' and not p.is_archived) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ORDER'; end if;
    insert into public.inventory_orders(id,product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date,order_date,best_before_date,supplier,supplier_reference,notes)
    values(target,product,qty,metres,(p_request->>'expectedDate')::date,(p_request->>'orderDate')::date,nullif(p_request->>'bestBefore','')::date,nullif(pg_catalog.btrim(p_request->>'supplier'),''),nullif(pg_catalog.btrim(p_request->>'reference'),''),nullif(pg_catalog.btrim(p_request->>'notes'),''));
  else
    select * into previous from public.inventory_orders o where o.id=target for update;
    if not found or previous.version is distinct from expected then raise exception using errcode='P0001',message='PRINTLAB_STALE_ORDER'; end if;
    if previous.is_closed or previous.received_count>=previous.ordered_count then raise exception using errcode='22023',message='PRINTLAB_ORDER_NOT_OPEN'; end if;
    if action='edit' then
      if qty is null or qty<=previous.received_count or metres is null or metres<=0 or nullif(p_request->>'expectedDate','') is null or nullif(p_request->>'orderDate','') is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_ORDER'; end if;
      update public.inventory_orders set ordered_count=qty,ordered_metres_per_roll=metres,expected_delivery_date=(p_request->>'expectedDate')::date,order_date=(p_request->>'orderDate')::date,best_before_date=nullif(p_request->>'bestBefore','')::date,supplier=nullif(pg_catalog.btrim(p_request->>'supplier'),''),supplier_reference=nullif(pg_catalog.btrim(p_request->>'reference'),''),notes=nullif(pg_catalog.btrim(p_request->>'notes'),'') where id=target;
    else
      if reason is null or (action='cancel' and previous.received_count<>0) or (action='close_remainder' and previous.received_count=0) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ORDER_CLOSE'; end if;
      update public.inventory_orders set is_closed=true,close_kind=case when action='cancel' then 'cancelled' else 'remainder_closed' end,close_reason=reason where id=target;
    end if;
  end if;
  insert into app_private.inventory_order_commands(operation_id,actor_user_id,request,order_id) values(op,auth.uid(),p_request,target);
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.order.'||action,'succeeded','inventory_order',target::text,pg_catalog.jsonb_build_object('operation_id',op));
  return target;
end $$;
revoke all on function app_private.manage_inventory_order(jsonb) from public, anon, authenticated;
grant execute on function app_private.manage_inventory_order(jsonb) to authenticated;
create function public.manage_inventory_order(p_request jsonb) returns uuid language sql security invoker set search_path='' as $$ select app_private.manage_inventory_order(p_request); $$;
revoke all on function public.manage_inventory_order(jsonb) from public, anon, authenticated;
grant execute on function public.manage_inventory_order(jsonb) to authenticated;
