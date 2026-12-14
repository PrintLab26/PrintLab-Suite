-- Serialize QR confirmation with pair replacement on the same product row.
create function app_private.check_movement_qr(qr_id uuid, product_id uuid, expected_action text, operation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare prior public.inventory_movements%rowtype;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() then
    raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED';
  end if;
  if operation_id is null or product_id is null or qr_id is null then
    raise exception using errcode='22023', message='PRINTLAB_INVALID_QR';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation_id::text,0));
  perform 1 from public.material_products p where p.id=check_movement_qr.product_id for update;
  select * into prior from public.inventory_movements m where m.operation_id=check_movement_qr.operation_id;
  if not exists (select 1 from public.material_qr_pairs q where q.product_id=check_movement_qr.product_id
    and (q.retired_at is null or (prior.id is not null and prior.actor_user_id=auth.uid() and prior.product_id=check_movement_qr.product_id and prior.movement_type=expected_action))
    and ((expected_action='receive' and q.receive_id=qr_id) or (expected_action='pick' and q.pick_id=qr_id))) then
    raise exception using errcode='22023', message='PRINTLAB_INVALID_QR';
  end if;
end $$;
revoke all on function app_private.check_movement_qr(uuid,uuid,text,uuid) from public,anon,authenticated;

create function app_private.pick_inventory_qr(operation_id uuid,product_id uuid,stock_group_id uuid,qr_id uuid)
returns bigint language plpgsql security definer set search_path='' as $$
begin
  perform app_private.check_movement_qr(qr_id,product_id,'pick',operation_id);
  return app_private.pick_inventory(operation_id,product_id,stock_group_id);
end $$;
revoke all on function app_private.pick_inventory_qr(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function app_private.pick_inventory_qr(uuid,uuid,uuid,uuid) to authenticated;
create function public.pick_inventory_qr(operation_id uuid,product_id uuid,stock_group_id uuid,qr_id uuid)
returns bigint language sql security invoker set search_path='' as $$ select app_private.pick_inventory_qr(operation_id,product_id,stock_group_id,qr_id); $$;
revoke all on function public.pick_inventory_qr(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.pick_inventory_qr(uuid,uuid,uuid,uuid) to authenticated;

create function app_private.receive_inventory_qr(operation_id uuid,product_id uuid,item_count integer,metres_per_roll integer,order_id uuid,qr_id uuid)
returns bigint language plpgsql security definer set search_path='' as $$
begin
  perform app_private.check_movement_qr(qr_id,product_id,'receive',operation_id);
  return app_private.receive_inventory(operation_id,product_id,item_count,metres_per_roll,order_id);
end $$;
revoke all on function app_private.receive_inventory_qr(uuid,uuid,integer,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function app_private.receive_inventory_qr(uuid,uuid,integer,integer,uuid,uuid) to authenticated;
create function public.receive_inventory_qr(operation_id uuid,product_id uuid,item_count integer,metres_per_roll integer,order_id uuid,qr_id uuid)
returns bigint language sql security invoker set search_path='' as $$ select app_private.receive_inventory_qr(operation_id,product_id,item_count,metres_per_roll,order_id,qr_id); $$;
revoke all on function public.receive_inventory_qr(uuid,uuid,integer,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function public.receive_inventory_qr(uuid,uuid,integer,integer,uuid,uuid) to authenticated;
