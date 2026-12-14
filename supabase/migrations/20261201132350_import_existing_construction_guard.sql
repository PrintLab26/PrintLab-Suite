-- Block possible existing constructions, even when their display name differs.
create or replace function app_private.approve_inventory_import(p_id uuid,p_kind text,p_file bytea,p_mapping jsonb,p_counts jsonb,p_skips jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare rows jsonb; item jsonb; physical integer; source_count integer; product_id uuid; group_id uuid;
  movement_id bigint; item_index integer; prior app_private.inventory_import_evidence%rowtype;
  products jsonb := '{}'::jsonb; identity_key text;
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_id is null or coalesce(jsonb_typeof(p_counts),'') <> 'array' or coalesce(jsonb_typeof(p_skips),'') <> 'array' then raise exception using errcode='22023',message='PRINTLAB_INVALID_IMPORT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory-import:'||p_id::text,0));
  select * into prior from app_private.inventory_import_evidence e where e.id=p_id;
  if found then
    if prior.actor_user_id=auth.uid() and prior.original_file=p_file and prior.mapping=p_mapping and prior.validation->>'kind'=p_kind and prior.reconciliation->'counts'=p_counts and prior.reconciliation->'skips'=p_skips then return p_id; end if;
    raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  rows:=app_private.validate_import_csv(p_file,p_kind,p_mapping,p_skips);
  if jsonb_array_length(rows)<>jsonb_array_length(p_counts) then raise exception using errcode='22023',message='PRINTLAB_INVALID_COUNT'; end if;
  if not exists(select 1 from jsonb_array_elements(rows) r where not coalesce((r->>'_skipped')::boolean,false)) then raise exception using errcode='22023',message='PRINTLAB_INVALID_IMPORT'; end if;
  lock table public.material_products in share row exclusive mode;
  if p_kind='coating_adhesive' and exists(select 1 from jsonb_array_elements(rows) r where not coalesce((r->>'_skipped')::boolean,false) group by lower(r->>'name') having count(*)>1) then raise exception using errcode='22023',message='PRINTLAB_IMPORT_DUPLICATE'; end if;
  if p_kind='substrate' and exists(select 1 from jsonb_array_elements(rows) r where not coalesce((r->>'_skipped')::boolean,false) group by r->>'supplier',r->>'code' having count(distinct (r-'length'-'quantity'))>1) then raise exception using errcode='22023',message='PRINTLAB_IMPORT_CONFLICT'; end if;
  if p_kind='substrate' and exists(select 1 from jsonb_array_elements(rows) r where not coalesce((r->>'_skipped')::boolean,false) group by r->>'supplier',r->>'code',(r->>'length')::integer having count(*)>1) then raise exception using errcode='22023',message='PRINTLAB_IMPORT_DUPLICATE'; end if;
  for item_index in 0..jsonb_array_length(rows)-1 loop
    item:=rows->item_index;
    if coalesce((item->>'_skipped')::boolean,false) then if jsonb_typeof(p_counts->item_index)<>'null' then raise exception using errcode='22023',message='PRINTLAB_INVALID_SKIP'; end if; continue; end if;
    if jsonb_typeof(p_counts->item_index) <> 'number' or (p_counts->>item_index) !~ '^\d+$' or (p_counts->>item_index)::numeric>2147483647 then raise exception using errcode='22023',message='PRINTLAB_INVALID_COUNT'; end if;
    if exists(select 1 from public.material_products p where p.product_kind=p_kind and (lower(btrim(p.display_name))=lower(btrim(item->>'name')) or (p_kind='substrate' and lower(btrim(p.supplier_manufacturer))=lower(btrim(item->>'supplier')) and lower(btrim(p.supplier_product_code))=lower(btrim(item->>'code'))))
      and not exists(select 1 from app_private.inventory_import_products ip join app_private.inventory_import_withdrawals w on w.import_id=ip.import_id where ip.product_id=p.id)) then
      raise exception using errcode='22023',message='PRINTLAB_IMPORT_EXISTING_PRODUCT';
    end if;
  end loop;
  insert into app_private.inventory_import_evidence(id,actor_user_id,session_id,original_file,mapping,validation,reconciliation,summary)
    values(p_id,auth.uid(),app_private.request_session_id(),p_file,p_mapping,jsonb_build_object('kind',p_kind,'rows',rows),jsonb_build_object('counts',p_counts,'skips',p_skips),jsonb_build_object('row_count',jsonb_array_length(rows)));
  for item_index in 0..jsonb_array_length(rows)-1 loop
    item:=rows->item_index; if coalesce((item->>'_skipped')::boolean,false) then continue; end if; physical:=(p_counts->>item_index)::integer; source_count:=(item->>'quantity')::integer;
    identity_key:=case when p_kind='substrate' then jsonb_build_array(item->>'supplier',item->>'code')::text else item_index::text end;
    product_id:=(products->>identity_key)::uuid;
    if product_id is null then
      product_id:=extensions.gen_random_uuid();
      insert into public.material_products(id,product_kind,display_name,storage_location,low_stock_count,supplier_manufacturer,supplier_product_code,reporting_group,technical_notes)
        values(product_id,p_kind,item->>'name',item->>'location',(item->>'threshold')::integer,nullif(item->>'supplier',''),nullif(item->>'code',''),nullif(item->>'reporting',''),nullif(item->>'notes',''));
      if p_kind='substrate' then
        insert into public.substrate_specifications(product_id,width_mm,material_family,appearance,thickness_micrometres,grammage_g_per_m2,treatment_specification,core_diameter_mm,face_material_code,adhesive_code,liner_code)
          values(product_id,(item->>'width')::numeric,nullif(item->>'family',''),nullif(item->>'appearance',''),nullif(item->>'thickness','')::numeric,nullif(item->>'grammage','')::numeric,nullif(item->>'treatment',''),nullif(item->>'core','')::numeric,nullif(item->>'face',''),nullif(item->>'adhesive',''),nullif(item->>'liner',''));
      else
        insert into public.coating_adhesive_specifications(product_id,kilograms_per_container) values(product_id,(item->>'weight')::numeric);
      end if;
      insert into app_private.inventory_import_products(import_id,product_id) values(p_id,product_id);
      products:=products||jsonb_build_object(identity_key,product_id);
    end if;
    group_id:=null; movement_id:=null;
    if p_kind='substrate' then
      group_id:=extensions.gen_random_uuid();
      insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values(group_id,product_id,(item->>'length')::integer,physical);
    else insert into public.coating_adhesive_stock(product_id,full_container_count) values(product_id,physical); end if;
    if physical>0 then
      insert into public.inventory_movements(operation_id,product_id,substrate_stock_group_id,movement_type,item_count_delta,before_count,after_count,metres_per_roll,metre_delta,kilogram_delta,actor_user_id,actor_context,source_reference)
        values(extensions.gen_random_uuid(),product_id,group_id,'opening',physical,0,physical,nullif(item->>'length','')::integer,case when p_kind='substrate' then physical::bigint*(item->>'length')::integer end,case when p_kind='coating_adhesive' then physical*(item->>'weight')::numeric end,auth.uid(),'import',p_id::text) returning id into movement_id;
    end if;
    insert into app_private.inventory_import_groups(import_id,product_id,stock_group_id,source_count,physical_count,opening_movement_id) values(p_id,product_id,group_id,source_count,physical,movement_id);
  end loop;
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.import.approved','succeeded','inventory_import',p_id::text,jsonb_build_object('row_count',jsonb_array_length(rows)));
  return p_id;
end $$;

create function app_private.withdrawn_import_product_ids() returns table(product_id uuid) language plpgsql security definer set search_path='' as $$
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select p.product_id from app_private.inventory_import_products p join app_private.inventory_import_withdrawals w on w.import_id=p.import_id;
end $$;
create function public.withdrawn_import_product_ids() returns table(product_id uuid) language sql security invoker set search_path='' as $$ select * from app_private.withdrawn_import_product_ids(); $$;
revoke all on function app_private.withdrawn_import_product_ids(),public.withdrawn_import_product_ids() from public,anon,authenticated;
grant execute on function app_private.withdrawn_import_product_ids(),public.withdrawn_import_product_ids() to authenticated;
