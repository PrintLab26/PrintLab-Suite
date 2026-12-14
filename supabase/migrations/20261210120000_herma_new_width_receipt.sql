-- D-171/D-173: experimental local draft. Do not deploy before full review.
create table app_private.herma_new_width_results (
  draft_id uuid primary key,
  original_capture jsonb not null,
  product_id uuid not null references public.material_products(id),
  receipt_result jsonb not null,
  confirmed_by uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);
revoke all on app_private.herma_new_width_results from public, anon, authenticated;
create trigger herma_new_width_results_immutable before update or delete on app_private.herma_new_width_results
  for each row execute function app_private.reject_evidence_mutation();

create function app_private.receive_herma_new_width(p_capture jsonb, p_adoption_id uuid default null, p_adoption_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  draft uuid := (p_capture->>'draftId')::uuid;
  captured_user uuid := (p_capture->>'userId')::uuid;
  captured_session uuid := (p_capture->>'sessionId')::uuid;
  barcode_value text := p_capture->>'barcode';
  details jsonb := p_capture->'newProduct';
  width_value numeric := (p_capture->>'widthMm')::numeric;
  map_row public.herma_product_mappings%rowtype;
  previous app_private.herma_new_width_results%rowtype;
  new_product_id uuid; members uuid[]; new_version bigint; canonical jsonb; result jsonb;
begin
  if auth.uid() is null or not app_private.has_permission('inventory.products_manage') then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if draft is null or captured_user is null or captured_session is null or not app_private.is_valid_ean13(barcode_value)
     or jsonb_typeof(details) is distinct from 'object' or width_value is null or width_value<=0
     or width_value<>trunc(width_value) or nullif(p_capture->>'orderId','') is not null then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_HERMA_NEW_WIDTH'; end if;
  if p_adoption_id is not null then
    if p_adoption_id=draft or nullif(btrim(p_adoption_reason),'') is null or not app_private.has_permission('inventory.offline_review') then
      raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  elsif captured_user is distinct from auth.uid() or captured_session is distinct from app_private.request_session_id() then
    raise exception using errcode='42501',message='PRINTLAB_OFFLINE_SESSION_REVIEW';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('herma-draft:'||draft::text,0));
  if exists(select 1 from app_private.herma_cancelled_drafts c where c.draft_id=draft) then
    raise exception using errcode='22023',message='PRINTLAB_HERMA_DRAFT_CANCELLED'; end if;
  select * into previous from app_private.herma_new_width_results r where r.draft_id=draft;
  if found then
    if previous.original_capture is distinct from p_capture then raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
    return previous.receipt_result;
  end if;
  -- Prevent concurrent catalogue creation from bypassing the duplicate check.
  -- Never wait for product rows while holding this table lock: a catalogue editor
  -- may already hold a row lock and be waiting to acquire its write lock.
  lock table public.material_products in share row exclusive mode nowait;
  perform 1 from public.material_products p join public.herma_product_mapping_widths w on w.product_id=p.id
    where w.barcode=barcode_value order by p.id for update of p nowait;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('herma:'||barcode_value,0));
  select * into map_row from public.herma_product_mappings m where m.barcode=barcode_value for update;
  if not found or not map_row.is_active or map_row.version is distinct from (p_capture->>'mappingVersion')::bigint then
    raise exception using errcode='22023',message='PRINTLAB_HERMA_MAPPING_CHANGED'; end if;
  if exists(select 1 from public.herma_product_mapping_widths w join public.substrate_specifications s on s.product_id=w.product_id
    where w.barcode=barcode_value and s.width_mm=width_value)
    or exists(select 1 from public.material_products p join public.substrate_specifications s on s.product_id=p.id
      where lower(btrim(p.supplier_manufacturer))=lower(btrim(details->>'supplierManufacturer'))
        and lower(btrim(p.supplier_product_code))=lower(btrim(details->>'supplierProductCode')) and s.width_mm=width_value) then
    raise exception using errcode='22023',message='PRINTLAB_HERMA_WIDTH_EXISTS'; end if;
  new_product_id:=public.save_substrate_product(null,null,details->>'displayName',details->>'supplierManufacturer',details->>'supplierProductCode',
    details->>'reportingGroup',details->>'storageLocation',(details->>'lowStockCount')::integer,details->>'technicalNotes',width_value,
    details->>'materialFamily',details->>'appearance',nullif(details->>'thicknessMicrometres','')::numeric,
    nullif(details->>'grammageGPerM2','')::numeric,details->>'treatmentSpecification',nullif(details->>'coreDiameterMm','')::numeric,
    details->>'faceMaterialCode',details->>'adhesiveCode',details->>'linerCode');
  select array_agg(w.product_id order by w.product_id) || array[new_product_id] into members
    from public.herma_product_mapping_widths w where w.barcode=barcode_value;
  new_version:=app_private.save_herma_mapping(barcode_value,map_row.default_product_id,members,map_row.version,true);
  canonical:=p_capture || jsonb_build_object('productId',new_product_id,'productVersion',1,'mappingVersion',new_version);
  result:=app_private.receive_herma_batch(canonical,p_adoption_id,p_adoption_reason);
  result:=result || jsonb_build_object('productId',new_product_id);
  insert into app_private.herma_new_width_results(draft_id,original_capture,product_id,receipt_result,confirmed_by)
    values(draft,p_capture,new_product_id,result,auth.uid());
  return result;
end $$;
revoke all on function app_private.receive_herma_new_width(jsonb,uuid,text) from public, anon, authenticated;
grant execute on function app_private.receive_herma_new_width(jsonb,uuid,text) to authenticated;
create function public.receive_herma_new_width(p_capture jsonb,p_adoption_id uuid default null,p_adoption_reason text default null)
returns jsonb language sql security invoker set search_path='' as $$ select app_private.receive_herma_new_width(p_capture,p_adoption_id,p_adoption_reason) $$;
revoke all on function public.receive_herma_new_width(jsonb,uuid,text) from public, anon, authenticated;
grant execute on function public.receive_herma_new_width(jsonb,uuid,text) to authenticated;

-- Uses the same transaction lock as both receipt paths. An in-flight receipt
-- either commits first and is reported, or cancellation fences every retry.
create function app_private.cancel_herma_draft(p_draft uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing app_private.herma_receipt_results%rowtype;
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance()
     or not app_private.has_permission('inventory.offline_review') then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_draft is null or nullif(pg_catalog.btrim(p_reason),'') is null then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_REASON'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('herma-draft:'||p_draft::text,0));
  select * into existing from app_private.herma_receipt_results where draft_id=p_draft;
  if found then return jsonb_build_object('status','synced','movementIds',existing.movement_ids); end if;
  if exists(select 1 from app_private.herma_cancelled_drafts where draft_id=p_draft) then
    return jsonb_build_object('status','cancelled'); end if;
  insert into app_private.herma_cancelled_drafts(draft_id,cancelled_by,reason)
    values(p_draft,auth.uid(),pg_catalog.btrim(p_reason));
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.herma_batch.cancelled','succeeded','herma_batch',p_draft::text,
    jsonb_build_object('reason',pg_catalog.btrim(p_reason)));
  return jsonb_build_object('status','cancelled');
end $$;
revoke all on function app_private.cancel_herma_draft(uuid,text) from public, anon, authenticated;
grant execute on function app_private.cancel_herma_draft(uuid,text) to authenticated;
create function public.cancel_herma_draft(p_draft uuid,p_reason text) returns jsonb
language sql security invoker set search_path='' as $$ select app_private.cancel_herma_draft(p_draft,p_reason) $$;
revoke all on function public.cancel_herma_draft(uuid,text) from public, anon, authenticated;
grant execute on function public.cancel_herma_draft(uuid,text) to authenticated;
