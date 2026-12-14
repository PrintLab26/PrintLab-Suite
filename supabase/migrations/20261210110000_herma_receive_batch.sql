-- D-170-D-173: experimental local draft, NOT READY TO INSTALL OR DEPLOY.
-- D-174 accepts that client-local drafts can be edited or rebound to a newer
-- preparation. Missing concurrency tests, full security review and phone client.
create table app_private.herma_preparations (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references public.user_profiles(user_id),
  session_id uuid not null,
  prepared_at timestamptz not null default now()
);
revoke all on app_private.herma_preparations from public, anon, authenticated;
create trigger herma_preparations_immutable before update or delete on app_private.herma_preparations
  for each row execute function app_private.reject_evidence_mutation();
create function app_private.prepare_herma_offline() returns jsonb
language plpgsql security definer set search_path='' as $$
declare prepared app_private.herma_preparations%rowtype;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() or app_private.request_session_id() is null then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  insert into app_private.herma_preparations(user_id,session_id) values(auth.uid(),app_private.request_session_id()) returning * into prepared;
  return jsonb_build_object('id',prepared.id,'preparedAt',prepared.prepared_at);
end $$;
revoke all on function app_private.prepare_herma_offline() from public, anon, authenticated;
grant execute on function app_private.prepare_herma_offline() to authenticated;
create function public.prepare_herma_offline() returns jsonb language sql security invoker set search_path=''
  as $$ select app_private.prepare_herma_offline() $$;
revoke all on function public.prepare_herma_offline() from public, anon, authenticated;
grant execute on function public.prepare_herma_offline() to authenticated;
create table app_private.herma_receipt_results (
  draft_id uuid primary key,
  capture jsonb not null,
  confirmed_by uuid not null references public.user_profiles(user_id),
  adoption_id uuid unique,
  adoption_reason text,
  movement_ids bigint[] not null,
  created_at timestamptz not null default now()
);
revoke all on app_private.herma_receipt_results from public, anon, authenticated;
create trigger herma_receipt_results_immutable before update or delete on app_private.herma_receipt_results
  for each row execute function app_private.reject_evidence_mutation();

-- A manager may fence a conflicted draft before a fresh receipt is prepared.
create table app_private.herma_cancelled_drafts (
  draft_id uuid primary key,
  cancelled_by uuid not null references public.user_profiles(user_id),
  reason text not null,
  created_at timestamptz not null default now()
);
revoke all on app_private.herma_cancelled_drafts from public, anon, authenticated;
create trigger herma_cancelled_drafts_immutable before update or delete on app_private.herma_cancelled_drafts
  for each row execute function app_private.reject_evidence_mutation();

create function app_private.receive_herma_batch(p_capture jsonb, p_adoption_id uuid default null, p_adoption_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  draft uuid := (p_capture->>'draftId')::uuid;
  product uuid := (p_capture->>'productId')::uuid;
  captured_user uuid := (p_capture->>'userId')::uuid;
  captured_session uuid := (p_capture->>'sessionId')::uuid;
  preparation_id uuid := (p_capture->>'preparationId')::uuid;
  order_id uuid := nullif(p_capture->>'orderId','')::uuid;
  barcode_value text := p_capture->>'barcode';
  reason text := nullif(pg_catalog.btrim(p_adoption_reason),'');
  variance_reason text := nullif(pg_catalog.btrim(p_capture->>'varianceReason'),'');
  row_data jsonb; row_no int := 0; qty int; ordered_qty int; length_m int;
  total_qty bigint := 0; allocated bigint := 0; remaining int;
  result_ids bigint[] := array[]::bigint[]; result_id bigint; operation uuid;
  previous app_private.herma_receipt_results%rowtype;
  product_row public.material_products%rowtype; order_row public.inventory_orders%rowtype;
  map_row public.herma_product_mappings%rowtype;
  preparation app_private.herma_preparations%rowtype;
  adopting boolean := p_adoption_id is not null;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if draft is null or product is null or captured_user is null or captured_session is null or preparation_id is null
     or not app_private.is_valid_ean13(barcode_value) or jsonb_typeof(p_capture->'rows') is distinct from 'array'
     or jsonb_array_length(p_capture->'rows')=0 then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_HERMA_BATCH'; end if;
  if adopting then
    if p_adoption_id=draft or reason is null or not app_private.has_permission('inventory.offline_review') then
      raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  elsif captured_user is distinct from auth.uid() or captured_session is distinct from app_private.request_session_id() then
    raise exception using errcode='42501',message='PRINTLAB_OFFLINE_SESSION_REVIEW';
  end if;
  -- The original draft lock serializes direct submit and manager adoption.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('herma-draft:'||draft::text,0));
  if exists(select 1 from app_private.herma_cancelled_drafts c where c.draft_id=draft) then
    raise exception using errcode='22023',message='PRINTLAB_HERMA_DRAFT_CANCELLED'; end if;
  select * into previous from app_private.herma_receipt_results r where r.draft_id=draft;
  if found then
    if previous.capture is distinct from p_capture then raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
    return pg_catalog.jsonb_build_object('status','synced','movementIds',previous.movement_ids);
  end if;
  select * into preparation from app_private.herma_preparations h where h.id=preparation_id;
  if not found or preparation.user_id is distinct from captured_user or preparation.session_id is distinct from captured_session then
    raise exception using errcode='42501',message='PRINTLAB_HERMA_PREPARATION_INVALID'; end if;
  if (preparation.prepared_at > now() or now()-preparation.prepared_at > interval '7 days') and not adopting then
    raise exception using errcode='42501',message='PRINTLAB_HERMA_PREPARATION_REVIEW_REQUIRED'; end if;
  select * into product_row from public.material_products p where p.id=product for update;
  if not found or product_row.is_archived or product_row.product_kind<>'substrate'
     or product_row.version is distinct from (p_capture->>'productVersion')::bigint then
    raise exception using errcode='22023',message='PRINTLAB_OFFLINE_PRODUCT_CHANGED'; end if;
  perform 1 from public.substrate_specifications s where s.product_id=product
    and s.width_mm=(p_capture->>'widthMm')::numeric for update;
  if not found then raise exception using errcode='22023',message='PRINTLAB_OFFLINE_PRODUCT_CHANGED'; end if;
  select * into map_row from public.herma_product_mappings m where m.barcode=barcode_value for update;
  if not found or not map_row.is_active or map_row.version is distinct from (p_capture->>'mappingVersion')::bigint
     or not exists(select 1 from public.herma_product_mapping_widths w where w.barcode=barcode_value and w.product_id=product) then
    raise exception using errcode='22023',message='PRINTLAB_HERMA_MAPPING_CHANGED'; end if;
  if order_id is not null then
    select * into order_row from public.inventory_orders o where o.id=order_id for update;
    if not found or order_row.product_id<>product or order_row.is_closed
       or order_row.version is distinct from (p_capture->>'orderVersion')::bigint
       or order_row.received_count>=order_row.ordered_count then
      raise exception using errcode='22023',message='PRINTLAB_OFFLINE_ORDER_CHANGED'; end if;
    remaining:=order_row.ordered_count-order_row.received_count;
  end if;
  for row_data in select value from jsonb_array_elements(p_capture->'rows') loop
    if (row_data->>'count') !~ '^[0-9]+$' or (row_data->>'metres') !~ '^[0-9]+$'
       or (row_data->>'orderedCount') !~ '^[0-9]+$' then
      raise exception using errcode='22023',message='PRINTLAB_INVALID_HERMA_BATCH'; end if;
    qty:=(row_data->>'count')::int; length_m:=(row_data->>'metres')::int; ordered_qty:=(row_data->>'orderedCount')::int;
    if qty is null or length_m is null or ordered_qty is null or qty<=0 or length_m<=0 or ordered_qty<0 or ordered_qty>qty then
      raise exception using errcode='22023',message='PRINTLAB_INVALID_HERMA_BATCH'; end if;
    total_qty:=total_qty+qty; allocated:=allocated+ordered_qty;
  end loop;
  if (order_id is null and allocated<>0) or (order_id is not null and (allocated>remaining or allocated<>least(total_qty,remaining))) then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_HERMA_ALLOCATION'; end if;
  if order_id is not null and total_qty>remaining and (variance_reason is null or not app_private.has_permission('inventory.orders_manage')) then
    raise exception using errcode='42501',message='PRINTLAB_HERMA_OVERDELIVERY_REVIEW_REQUIRED'; end if;
  for row_data in select value from jsonb_array_elements(p_capture->'rows') loop
    row_no:=row_no+1; qty:=(row_data->>'count')::int; length_m:=(row_data->>'metres')::int; ordered_qty:=(row_data->>'orderedCount')::int;
    -- Create an actual-length group so an unallocated extra can use the trusted existing receive function.
    insert into public.substrate_stock_groups(product_id,metres_per_roll,full_roll_count) values(product,length_m,0)
      on conflict on constraint substrate_stock_groups_product_id_metres_per_roll_key do nothing;
    if ordered_qty>0 then
      operation:=md5('herma:'||draft::text||':'||row_no::text||':ordered')::uuid;
      result_id:=app_private.receive_inventory(operation,product,ordered_qty,length_m,order_id);
      result_ids:=array_append(result_ids,result_id);
    end if;
    if qty>ordered_qty then
      operation:=md5('herma:'||draft::text||':'||row_no::text||':extra')::uuid;
      result_id:=app_private.receive_inventory(operation,product,qty-ordered_qty,length_m,null);
      result_ids:=array_append(result_ids,result_id);
    end if;
  end loop;
  insert into app_private.herma_receipt_results(draft_id,capture,confirmed_by,adoption_id,adoption_reason,movement_ids)
    values(draft,p_capture,auth.uid(),p_adoption_id,reason,result_ids);
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.herma_batch.received','succeeded','herma_batch',draft::text,
    jsonb_build_object('reported_capture_user',captured_user,'adopted',adopting,'adoption_reason',reason,'variance_reason',variance_reason,'movement_ids',result_ids));
  return jsonb_build_object('status','synced','movementIds',result_ids);
end $$;
revoke all on function app_private.receive_herma_batch(jsonb,uuid,text) from public, anon, authenticated;
grant execute on function app_private.receive_herma_batch(jsonb,uuid,text) to authenticated;
create function public.receive_herma_batch(p_capture jsonb,p_adoption_id uuid default null,p_adoption_reason text default null)
returns jsonb language sql security invoker set search_path='' as $$ select app_private.receive_herma_batch(p_capture,p_adoption_id,p_adoption_reason) $$;
revoke all on function public.receive_herma_batch(jsonb,uuid,text) from public, anon, authenticated;
grant execute on function public.receive_herma_batch(jsonb,uuid,text) to authenticated;

create function app_private.herma_receipt_evidence(p_draft uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result app_private.herma_receipt_results%rowtype; rows_json jsonb;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  select * into result from app_private.herma_receipt_results r where r.draft_id=p_draft;
  if not found then return null; end if;
  select jsonb_agg(jsonb_build_object('metres',r.value->'metres','count',r.value->'count','orderedCount',r.value->'orderedCount') order by r.ordinality)
    into rows_json from jsonb_array_elements(result.capture->'rows') with ordinality r(value,ordinality);
  return jsonb_build_object('draftId',result.draft_id,'orderId',result.capture->'orderId',
    'productId',result.capture->'productId','widthMm',result.capture->'widthMm','rows',rows_json,'movementIds',result.movement_ids,
    'confirmedBy',result.confirmed_by,'reportedCaptureUser',result.capture->'userId','reportedCapturedAt',result.capture->'capturedAt','recordedAt',result.created_at,
    'adopted',result.adoption_id is not null,'adoptionReason',result.adoption_reason,'varianceReason',result.capture->'varianceReason');
end $$;
revoke all on function app_private.herma_receipt_evidence(uuid) from public, anon, authenticated;
grant execute on function app_private.herma_receipt_evidence(uuid) to authenticated;
create function public.herma_receipt_evidence(p_draft uuid) returns jsonb language sql stable security invoker set search_path=''
  as $$ select app_private.herma_receipt_evidence(p_draft) $$;
revoke all on function public.herma_receipt_evidence(uuid) from public, anon, authenticated;
grant execute on function public.herma_receipt_evidence(uuid) to authenticated;
