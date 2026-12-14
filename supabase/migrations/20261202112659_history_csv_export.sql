-- D-062: one protected operation returns the complete filtered CSV and records
-- one audit event in the same transaction. Text cells are spreadsheet-safe.
create function app_private.history_csv_cell(value text, is_text boolean default true)
returns text language sql immutable set search_path = '' as $$
  select '"' || pg_catalog.replace(
    case when is_text and (coalesce(value, '') ~ '^[[:space:]]*[=+@-]' or coalesce(value, '') ~ E'^[\t\r]') then '''' || coalesce(value, '') else coalesce(value, '') end,
    '"', '""') || '"';
$$;
revoke all on function app_private.history_csv_cell(text, boolean) from public, anon, authenticated;

create function app_private.export_inventory_history(
  p_product uuid, p_category text, p_type text, p_reason text,
  p_from timestamptz, p_to timestamptz, p_export_id uuid
) returns text language plpgsql security definer set search_path = '' as $$
declare result text;
begin
  if auth.uid() is null or not app_private.has_permission('inventory.history_export') then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if p_export_id is null or (p_category is not null and p_category not in ('substrate','coating_adhesive'))
    or (p_type is not null and p_type not in ('opening','receive','pick','correction','physical_count'))
    or (p_reason is not null and p_reason not in ('physical_count_correction','missed_scan','damaged_discarded','incorrect_receipt','other'))
    or (p_from is not null and p_to is not null and p_from >= p_to) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_HISTORY_FILTER';
  end if;
  select 'occurred_at,product_id,product_name,width_mm,category,movement_type,item_count_delta,before_count,after_count,metres_per_roll,metre_delta,kilogram_delta,reason_code,reason_note,actor_context,actor_name,order_id,ordered_count,ordered_metres_per_roll,remaining_before' || E'\r\n' || coalesce(pg_catalog.string_agg(
    pg_catalog.concat_ws(',',
      app_private.history_csv_cell(m.occurred_at::text, false), app_private.history_csv_cell(m.product_id::text, false),
      app_private.history_csv_cell(p.display_name, true), app_private.history_csv_cell(s.width_mm::text, false), app_private.history_csv_cell(p.product_kind, true),
      app_private.history_csv_cell(m.movement_type, true), app_private.history_csv_cell(m.item_count_delta::text, false),
      app_private.history_csv_cell(m.before_count::text, false), app_private.history_csv_cell(m.after_count::text, false),
      app_private.history_csv_cell(m.metres_per_roll::text, false), app_private.history_csv_cell(m.metre_delta::text, false),
      app_private.history_csv_cell(m.kilogram_delta::text, false), app_private.history_csv_cell(m.reason_code, true),
      app_private.history_csv_cell(m.reason_note, true), app_private.history_csv_cell(m.actor_context, true),
      app_private.history_csv_cell(u.display_name, true), app_private.history_csv_cell(r.order_id::text, false),
      app_private.history_csv_cell(r.ordered_count::text, false), app_private.history_csv_cell(r.ordered_metres_per_roll::text, false),
      app_private.history_csv_cell(r.remaining_before::text, false)
    ), E'\r\n' order by m.occurred_at desc, m.id desc), '') into result
  from public.inventory_movements m
  join public.material_products p on p.id = m.product_id
  left join public.substrate_specifications s on s.product_id = p.id
  left join public.user_profiles u on u.user_id = m.actor_user_id
  left join public.inventory_receipts r on r.movement_id = m.id
  where (p_product is null or m.product_id = p_product)
    and (p_category is null or p.product_kind = p_category)
    and (p_type is null or m.movement_type = p_type)
    and (p_reason is null or m.reason_code = p_reason)
    and (p_from is null or m.occurred_at >= p_from)
    and (p_to is null or m.occurred_at < p_to);
  perform public.append_security_audit_event(auth.uid(), 'named_user', 'inventory.history.exported', 'succeeded',
    'inventory_history', p_export_id::text,
    pg_catalog.jsonb_build_object('format','csv','product',p_product,'category',p_category,'type',p_type,'reason',p_reason,'from',p_from,'to',p_to));
  return result;
end $$;

create function public.export_inventory_history(
  p_product uuid, p_category text, p_type text, p_reason text,
  p_from timestamptz, p_to timestamptz, p_export_id uuid
) returns text language sql security invoker set search_path = '' as $$
  select app_private.export_inventory_history(p_product,p_category,p_type,p_reason,p_from,p_to,p_export_id);
$$;
revoke all on function app_private.export_inventory_history(uuid,text,text,text,timestamptz,timestamptz,uuid), public.export_inventory_history(uuid,text,text,text,timestamptz,timestamptz,uuid) from public, anon, authenticated;
grant execute on function app_private.export_inventory_history(uuid,text,text,text,timestamptz,timestamptz,uuid), public.export_inventory_history(uuid,text,text,text,timestamptz,timestamptz,uuid) to authenticated;
