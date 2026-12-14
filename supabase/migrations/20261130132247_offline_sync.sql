-- D-146: a cancellation is durable and serialized against synchronization.
insert into public.permission_definitions(code, description)
values ('inventory.offline_review', 'Review and cancel unresolved offline movements.');

create table app_private.offline_operation_results (
  operation_id uuid primary key,
  outcome text not null check (outcome in ('synced', 'cancelled')),
  capture jsonb not null,
  movement_id bigint references public.inventory_movements(id),
  recorded_by uuid not null references public.user_profiles(user_id),
  recorded_at timestamptz not null default now()
);
revoke all on app_private.offline_operation_results from public, anon, authenticated;

create function app_private.sync_offline_movement(p_capture jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  operation uuid := (p_capture->>'operationId')::uuid;
  product uuid := (p_capture->>'productId')::uuid;
  actor uuid := (p_capture->>'userId')::uuid;
  session_id uuid := (p_capture->>'sessionId')::uuid;
  group_id uuid := nullif(p_capture->>'groupId','')::uuid;
  order_id uuid := nullif(p_capture->>'orderId','')::uuid;
  qr_id uuid := nullif(p_capture->>'qrId','')::uuid;
  action text := p_capture->>'action';
  count_items integer := (p_capture->>'count')::integer;
  length integer := nullif(p_capture->>'length','')::integer;
  prior app_private.offline_operation_results%rowtype;
  item public.material_products%rowtype;
  result bigint;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance()
    or actor is distinct from auth.uid() or session_id is distinct from app_private.request_session_id() then
    raise exception using errcode='42501', message='PRINTLAB_OFFLINE_SESSION_REVIEW';
  end if;
  if operation is null or product is null or action not in ('receive','pick') or count_items is null
    or count_items <= 0 or (action = 'pick' and count_items <> 1) then
    raise exception using errcode='22023', message='PRINTLAB_INVALID_OFFLINE_MOVEMENT';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation::text,0));
  select * into prior from app_private.offline_operation_results r where r.operation_id=operation;
  if found then
    if prior.outcome='synced' and prior.capture=p_capture then
      return pg_catalog.jsonb_build_object('status','synced','movementId',prior.movement_id);
    end if;
    raise exception using errcode='22023', message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  if exists(select 1 from public.inventory_movements m where m.operation_id=operation) then
    raise exception using errcode='22023', message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  select * into item from public.material_products p where p.id=product for update;
  if not found or item.is_archived or item.version is distinct from (p_capture->>'productVersion')::bigint
    or item.product_kind is distinct from p_capture->>'productKind' then
    raise exception using errcode='22023', message='PRINTLAB_OFFLINE_PRODUCT_CHANGED';
  end if;
  if item.product_kind='coating_adhesive' and not exists (
    select 1 from public.coating_adhesive_specifications s where s.product_id=product
      and s.kilograms_per_container=(p_capture->>'weight')::numeric
  ) then raise exception using errcode='22023', message='PRINTLAB_OFFLINE_PRODUCT_CHANGED'; end if;
  if action='pick' and item.product_kind='substrate' and not exists (
    select 1 from public.substrate_stock_groups g where g.id=group_id and g.product_id=product and g.metres_per_roll=length
  ) then raise exception using errcode='22023', message='PRINTLAB_OFFLINE_GROUP_CHANGED'; end if;
  if action='receive' and order_id is not null and not exists (
    select 1 from public.inventory_orders o where o.id=order_id and o.product_id=product and not o.is_closed
      and o.ordered_count-o.received_count=(p_capture->>'orderRemaining')::integer
      and o.ordered_metres_per_roll is not distinct from nullif(p_capture->>'orderLength','')::integer
  ) then raise exception using errcode='22023', message='PRINTLAB_OFFLINE_ORDER_CHANGED'; end if;
  if qr_id is not null then perform app_private.check_movement_qr(qr_id,product,action,operation); end if;
  if action='pick' then result := app_private.pick_inventory(operation,product,group_id);
  else result := app_private.receive_inventory(operation,product,count_items,length,order_id); end if;
  insert into app_private.offline_operation_results(operation_id,outcome,capture,movement_id,recorded_by)
    values(operation,'synced',p_capture,result,auth.uid());
  return pg_catalog.jsonb_build_object('status','synced','movementId',result);
end $$;

create function app_private.cancel_offline_movement(p_capture jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare operation uuid := (p_capture->>'operationId')::uuid; prior app_private.offline_operation_results%rowtype;
begin
  if auth.uid() is null or not app_private.has_permission('inventory.offline_review') then
    raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED'; end if;
  if operation is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_OFFLINE_MOVEMENT'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation::text,0));
  select * into prior from app_private.offline_operation_results r where r.operation_id=operation;
  if found then
    if prior.outcome='cancelled' and prior.capture=p_capture then return pg_catalog.jsonb_build_object('status','cancelled'); end if;
    raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  if exists(select 1 from public.inventory_movements m where m.operation_id=operation) then
    raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
  insert into app_private.offline_operation_results(operation_id,outcome,capture,recorded_by) values(operation,'cancelled',p_capture,auth.uid());
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.offline.cancelled','succeeded','offline_movement',operation::text,pg_catalog.jsonb_build_object('capture',p_capture));
  return pg_catalog.jsonb_build_object('status','cancelled');
end $$;

revoke all on function app_private.sync_offline_movement(jsonb), app_private.cancel_offline_movement(jsonb) from public, anon, authenticated;
grant execute on function app_private.sync_offline_movement(jsonb), app_private.cancel_offline_movement(jsonb) to authenticated;
create function public.sync_offline_movement(p_capture jsonb) returns jsonb language sql security invoker set search_path='' as $$ select app_private.sync_offline_movement(p_capture); $$;
create function public.cancel_offline_movement(p_capture jsonb) returns jsonb language sql security invoker set search_path='' as $$ select app_private.cancel_offline_movement(p_capture); $$;
revoke all on function public.sync_offline_movement(jsonb), public.cancel_offline_movement(jsonb) from public, anon, authenticated;
grant execute on function public.sync_offline_movement(jsonb), public.cancel_offline_movement(jsonb) to authenticated;
