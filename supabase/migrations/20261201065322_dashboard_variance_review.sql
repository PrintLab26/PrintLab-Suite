-- D-084: review never changes the receipt or physical stock.
create table app_private.receipt_variance_reviews (
  movement_id bigint primary key references public.inventory_receipts(movement_id),
  reviewed_by uuid not null references public.user_profiles(user_id),
  reviewed_at timestamptz not null default now(),
  note text
);
revoke all on app_private.receipt_variance_reviews from public,anon,authenticated;
create trigger receipt_variance_reviews_immutable before update or delete on app_private.receipt_variance_reviews for each row execute function app_private.reject_evidence_mutation();

create function app_private.review_receipt_variance(p_movement_id bigint,p_note text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare existing app_private.receipt_variance_reviews%rowtype; clean_note text:=nullif(pg_catalog.btrim(p_note),'');
begin
  if auth.uid() is null or not app_private.has_permission('inventory.orders_manage') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(p_movement_id);
  select * into existing from app_private.receipt_variance_reviews where movement_id=p_movement_id;
  if found then
    if existing.reviewed_by=auth.uid() and existing.note is not distinct from clean_note then return true; end if;
    raise exception using errcode='22023',message='PRINTLAB_VARIANCE_ALREADY_REVIEWED';
  end if;
  if not exists(select 1 from public.inventory_receipts r join public.inventory_movements m on m.id=r.movement_id where r.movement_id=p_movement_id and r.order_id is not null and (m.item_count_delta<>r.remaining_before or m.metres_per_roll is distinct from r.ordered_metres_per_roll)) then raise exception using errcode='22023',message='PRINTLAB_INVALID_VARIANCE'; end if;
  insert into app_private.receipt_variance_reviews(movement_id,reviewed_by,note) values(p_movement_id,auth.uid(),clean_note);
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.receipt_variance.reviewed','succeeded','inventory_movement',p_movement_id::text,pg_catalog.jsonb_build_object('has_note',clean_note is not null));
  return true;
end $$;

create function app_private.reviewed_receipt_variances(p_movement_ids bigint[]) returns table(movement_id bigint) language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select r.movement_id from app_private.receipt_variance_reviews r where r.movement_id=any(p_movement_ids);
end $$;
revoke all on function app_private.review_receipt_variance(bigint,text),app_private.reviewed_receipt_variances(bigint[]) from public,anon,authenticated;
grant execute on function app_private.review_receipt_variance(bigint,text),app_private.reviewed_receipt_variances(bigint[]) to authenticated;
create function public.review_receipt_variance(p_movement_id bigint,p_note text default null) returns boolean language sql security invoker set search_path='' as $$ select app_private.review_receipt_variance(p_movement_id,p_note); $$;
create function public.reviewed_receipt_variances(p_movement_ids bigint[]) returns table(movement_id bigint) language sql security invoker set search_path='' as $$ select * from app_private.reviewed_receipt_variances(p_movement_ids); $$;
revoke all on function public.review_receipt_variance(bigint,text),public.reviewed_receipt_variances(bigint[]) from public,anon,authenticated;
grant execute on function public.review_receipt_variance(bigint,text),public.reviewed_receipt_variances(bigint[]) to authenticated;

-- One consistent, permission-checked snapshot. No supplier notes or profile records are returned.
create function app_private.inventory_dashboard_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  select pg_catalog.jsonb_build_object(
    'serverTime',now(),
    'products',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'name',p.display_name,'kind',p.product_kind,'threshold',p.low_stock_count,'width',s.width_mm,'stock',case when p.product_kind='substrate' then g.total else c.full_container_count end,'changedAt',coalesce(crossing.occurred_at,g.changed_at,c.updated_at,p.updated_at))) from public.material_products p left join public.substrate_specifications s on s.product_id=p.id left join lateral (select case when count(*)=0 then null else sum(full_roll_count) end as total,max(updated_at) as changed_at from public.substrate_stock_groups where product_id=p.id) g on true left join public.coating_adhesive_stock c on c.product_id=p.id left join lateral (select history.occurred_at from (select m.occurred_at,m.id,m.item_count_delta,(case when p.product_kind='substrate' then g.total else c.full_container_count end)-coalesce(sum(m.item_count_delta) over(order by m.occurred_at desc,m.id desc rows between unbounded preceding and 1 preceding),0) as count_after from public.inventory_movements m where m.product_id=p.id) history where history.count_after<=p.low_stock_count and history.count_after-history.item_count_delta>p.low_stock_count order by history.occurred_at desc,history.id desc limit 1) crossing on true where not p.is_archived),'[]'::jsonb),
    'orders',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',o.id,'productId',o.product_id,'productName',p.display_name,'width',s.width_mm,'count',o.ordered_count,'received',o.received_count,'expected',o.expected_delivery_date,'orderDate',o.order_date)) from public.inventory_orders o join public.material_products p on p.id=o.product_id left join public.substrate_specifications s on s.product_id=p.id where not o.is_closed and o.received_count<o.ordered_count),'[]'::jsonb),
    'variances',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',m.id,'productId',m.product_id,'productName',p.display_name,'width',s.width_mm,'occurredAt',m.occurred_at,'orderedCount',r.remaining_before,'actualCount',m.item_count_delta,'orderedLength',r.ordered_metres_per_roll,'actualLength',m.metres_per_roll)) from public.inventory_receipts r join public.inventory_movements m on m.id=r.movement_id join public.material_products p on p.id=m.product_id left join public.substrate_specifications s on s.product_id=p.id where r.order_id is not null and (m.item_count_delta<>r.remaining_before or m.metres_per_roll is distinct from r.ordered_metres_per_roll) and not exists(select 1 from app_private.receipt_variance_reviews v where v.movement_id=m.id)),'[]'::jsonb),
    'activity',coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(a) order by a.occurred_at desc,a.id desc) from (select m.id,m.occurred_at,m.movement_type as action,m.product_id,coalesce(u.display_name,m.actor_context) as actor from public.inventory_movements m left join public.user_profiles u on u.user_id=m.actor_user_id union all select -h.id,h.occurred_at,'order_'||h.action,o.product_id,coalesce(u.display_name,'system') from public.inventory_order_history h join public.inventory_orders o on o.id=h.order_id left join public.user_profiles u on u.user_id=h.actor_user_id order by occurred_at desc,id desc limit 5) a),'[]'::jsonb)
  ) into result;
  return result;
end $$;
create function public.inventory_dashboard_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$ select app_private.inventory_dashboard_snapshot(); $$;
revoke all on function app_private.inventory_dashboard_snapshot(),public.inventory_dashboard_snapshot() from public,anon,authenticated;
grant execute on function app_private.inventory_dashboard_snapshot(),public.inventory_dashboard_snapshot() to authenticated;
