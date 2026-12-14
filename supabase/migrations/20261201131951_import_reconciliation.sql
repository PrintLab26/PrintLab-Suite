-- D-150: protected evidence for owner-approved opening imports. No direct API access.
create table app_private.inventory_import_evidence (
  id uuid primary key,
  actor_user_id uuid not null references public.user_profiles(user_id),
  session_id uuid not null,
  approved_at timestamptz not null default now(),
  original_file bytea not null check (octet_length(original_file) between 1 and 5000000),
  mapping jsonb not null check (jsonb_typeof(mapping) = 'object'),
  validation jsonb not null check (jsonb_typeof(validation) = 'object'),
  reconciliation jsonb not null check (jsonb_typeof(reconciliation) = 'object'),
  summary jsonb not null check (jsonb_typeof(summary) = 'object')
);
create table app_private.inventory_import_withdrawals (
  import_id uuid primary key references app_private.inventory_import_evidence(id),
  actor_user_id uuid not null references public.user_profiles(user_id),
  session_id uuid not null,
  withdrawn_at timestamptz not null default now(),
  reason text not null check (nullif(btrim(reason), '') is not null)
);
revoke all on app_private.inventory_import_evidence, app_private.inventory_import_withdrawals from public, anon, authenticated;
create trigger inventory_import_evidence_immutable before update or delete on app_private.inventory_import_evidence
  for each row execute function app_private.reject_evidence_mutation();
create trigger inventory_import_withdrawals_immutable before update or delete on app_private.inventory_import_withdrawals
  for each row execute function app_private.reject_evidence_mutation();

-- Parse RFC-style comma CSV on the server so evidence and validated values agree.
create function app_private.parse_import_csv(source text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare i integer := 1; c text; value text := ''; row_values jsonb := '[]'::jsonb;
  all_rows jsonb := '[]'::jsonb; quoted boolean := false; closed boolean := false;
begin
  if left(source,1)=chr(65279) then source:=substr(source,2); end if;
  while i <= char_length(source) loop
    c:=substr(source,i,1);
    if quoted then
      if c='"' then
        if substr(source,i+1,1)='"' then value:=value||'"'; i:=i+1;
        else quoted:=false; closed:=true; end if;
      else value:=value||c; end if;
    elsif c='"' then
      if value<>'' or closed then raise exception using errcode='22023',message='PRINTLAB_INVALID_CSV'; end if;
      quoted:=true;
    elsif c=',' or c=E'\n' or c=E'\r' then
      row_values:=row_values||jsonb_build_array(value); value:=''; closed:=false;
      if c<>',' then
        if c=E'\r' and substr(source,i+1,1)=E'\n' then i:=i+1; end if;
        all_rows:=all_rows||jsonb_build_array(row_values); row_values:='[]'::jsonb;
      end if;
    else
      if closed then raise exception using errcode='22023',message='PRINTLAB_INVALID_CSV'; end if;
      value:=value||c;
    end if;
    i:=i+1;
  end loop;
  if quoted then raise exception using errcode='22023',message='PRINTLAB_INVALID_CSV'; end if;
  if jsonb_array_length(row_values)>0 or value<>'' or closed then
    all_rows:=all_rows||jsonb_build_array(row_values||jsonb_build_array(value));
  end if;
  if jsonb_array_length(all_rows)<2 then raise exception using errcode='22023',message='PRINTLAB_INVALID_CSV'; end if;
  return all_rows;
end $$;
revoke all on function app_private.parse_import_csv(text) from public, anon, authenticated;

-- Approval must re-read the actual supplied file, not trust a browser preview.
create function app_private.validate_import_csv(p_file bytea,p_kind text,p_mapping jsonb,p_skips jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare parsed jsonb; headers jsonb; row_values jsonb; values_by_field jsonb; out_rows jsonb := '[]'::jsonb;
  required text[]; optional_fields text[]; fields text[]; field text; idx integer; v text;
  used integer[] := '{}'; row_index integer; number_value numeric;
begin
  if p_file is null or octet_length(p_file)=0 or octet_length(p_file)>5000000 or p_kind not in ('substrate','coating_adhesive') or jsonb_typeof(p_mapping)<>'object' then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_IMPORT';
  end if;
  parsed:=app_private.parse_import_csv(convert_from(p_file,'UTF8')); headers:=parsed->0;
  if p_skips is not null and (jsonb_typeof(p_skips)<>'array' or jsonb_array_length(p_skips)<>jsonb_array_length(parsed)-1) then raise exception using errcode='22023',message='PRINTLAB_INVALID_SKIP'; end if;
  if jsonb_array_length(headers)=0 or exists(select 1 from jsonb_array_elements_text(headers) x where btrim(x)='') or
    (select count(*)<>count(distinct lower(btrim(x))) from jsonb_array_elements_text(headers) x) then raise exception using errcode='22023',message='PRINTLAB_INVALID_CSV'; end if;
  required:=case p_kind when 'substrate' then array['name','location','threshold','quantity','supplier','code','width','length'] else array['name','location','threshold','quantity','weight'] end;
  optional_fields:=case p_kind when 'substrate' then array['reporting','notes','family','appearance','thickness','grammage','treatment','core','face','adhesive','liner'] else array[]::text[] end;
  fields:=required||optional_fields;
  if exists(select 1 from jsonb_object_keys(p_mapping) k where not k=any(fields)) then raise exception using errcode='22023',message='PRINTLAB_INVALID_MAPPING'; end if;
  foreach field in array fields loop
    v:=p_mapping->>field;
    if v is null then if field=any(required) then raise exception using errcode='22023',message='PRINTLAB_INVALID_MAPPING'; end if; continue; end if;
    if v !~ '^\d+$' then raise exception using errcode='22023',message='PRINTLAB_INVALID_MAPPING'; end if;
    idx:=v::integer;
    if idx<0 or idx>=jsonb_array_length(headers) or idx=any(used) then raise exception using errcode='22023',message='PRINTLAB_INVALID_MAPPING'; end if;
    used:=array_append(used,idx);
  end loop;
  for row_index in 1..jsonb_array_length(parsed)-1 loop
    row_values:=parsed->row_index;
    if p_skips is not null and jsonb_typeof(p_skips->(row_index-1))<>'null' then
      if jsonb_typeof(p_skips->(row_index-1))<>'string' or nullif(btrim(p_skips->>(row_index-1)),'') is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_SKIP'; end if;
      out_rows:=out_rows||jsonb_build_array(jsonb_build_object('_skipped',true,'reason',btrim(p_skips->>(row_index-1)),'raw',row_values));
      continue;
    end if;
    if jsonb_array_length(row_values)<>jsonb_array_length(headers) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ROW'; end if;
    values_by_field:='{}'::jsonb;
    foreach field in array fields loop
      v:=case when p_mapping ? field then btrim(row_values->>((p_mapping->>field)::integer)) else '' end;
      if field=any(required) and v='' then raise exception using errcode='22023',message='PRINTLAB_INVALID_ROW'; end if;
      if field in ('threshold','quantity','length','width','weight','thickness','grammage','core') and v<>'' then
        if v !~ '^\d+(\.\d+)?$' then raise exception using errcode='22023',message='PRINTLAB_INVALID_ROW'; end if;
        number_value:=v::numeric;
        if field in ('threshold','quantity','length') then
          if v !~ '^\d+$' or number_value>2147483647 or (field='length' and number_value=0) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ROW'; end if;
        elsif number_value<=0 or scale(number_value)>3 or number_value>(case when field='weight' then 999999999.999 else 9999999.999 end) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ROW'; end if;
      end if;
      values_by_field:=values_by_field||jsonb_build_object(field,v);
    end loop;
    if exists(select 1 from jsonb_array_elements_text(row_values) with ordinality r(value,position) where btrim(value)<>'' and not (position-1)::integer=any(used)) then raise exception using errcode='22023',message='PRINTLAB_UNMAPPED_VALUE'; end if;
    out_rows:=out_rows||jsonb_build_array(values_by_field);
  end loop;
  return out_rows;
end $$;
revoke all on function app_private.validate_import_csv(bytea,text,jsonb,jsonb) from public,anon,authenticated;

-- Imported products and groups are tracked so withdrawal can reject dependent activity.
create table app_private.inventory_import_products (
  import_id uuid not null references app_private.inventory_import_evidence(id),
  product_id uuid not null unique references public.material_products(id),
  primary key(import_id,product_id)
);
create table app_private.inventory_import_groups (
  import_id uuid not null references app_private.inventory_import_evidence(id),
  product_id uuid not null references public.material_products(id),
  stock_group_id uuid references public.substrate_stock_groups(id),
  source_count integer not null check (source_count>=0),
  physical_count integer not null check (physical_count>=0),
  opening_movement_id bigint references public.inventory_movements(id)
);
revoke all on app_private.inventory_import_products, app_private.inventory_import_groups from public,anon,authenticated;
create trigger inventory_import_products_immutable before update or delete on app_private.inventory_import_products for each row execute function app_private.reject_evidence_mutation();
create trigger inventory_import_groups_immutable before update or delete on app_private.inventory_import_groups for each row execute function app_private.reject_evidence_mutation();

-- Approved file and all opening records commit atomically. Retries reuse the ID.
create function app_private.approve_inventory_import(p_id uuid,p_kind text,p_file bytea,p_mapping jsonb,p_counts jsonb,p_skips jsonb) returns uuid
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
    if exists(select 1 from public.material_products p where p.product_kind=p_kind and lower(btrim(p.display_name))=lower(btrim(item->>'name'))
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

-- Serialize a new order against withdrawal, then recheck its product state.
create function app_private.guard_import_order() returns trigger language plpgsql security definer set search_path='' as $$
declare active boolean;
begin
  if exists(select 1 from app_private.inventory_import_products where product_id=new.product_id) then
    select not is_archived into active from public.material_products where id=new.product_id for update;
    if not coalesce(active,false) then raise exception using errcode='22023',message='PRINTLAB_IMPORT_WITHDRAWN'; end if;
  end if;
  return new;
end $$;
create trigger guard_import_order before insert on public.inventory_orders for each row execute function app_private.guard_import_order();

create function app_private.withdraw_inventory_import(p_id uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare product record; stock record; original app_private.inventory_import_evidence%rowtype;
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if nullif(btrim(p_reason),'') is null then raise exception using errcode='22023',message='PRINTLAB_REASON_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory-import:'||p_id::text,0));
  select * into original from app_private.inventory_import_evidence where id=p_id;
  if not found then raise exception using errcode='22023',message='PRINTLAB_IMPORT_NOT_FOUND'; end if;
  if exists(select 1 from app_private.inventory_import_withdrawals where import_id=p_id) then return false; end if;
  for product in select p.id,p.version,p.is_archived from public.material_products p join app_private.inventory_import_products ip on ip.product_id=p.id where ip.import_id=p_id order by p.id for update of p loop
    if product.version<>1 or product.is_archived
      or exists(select 1 from public.inventory_orders where product_id=product.id)
      or exists(select 1 from public.material_qr_pairs where product_id=product.id)
      or exists(select 1 from public.inventory_count_entries where product_id=product.id)
      or exists(select 1 from public.inventory_movements m where m.product_id=product.id and not exists(select 1 from app_private.inventory_import_groups g where g.import_id=p_id and g.opening_movement_id=m.id)) then
      raise exception using errcode='P0001',message='PRINTLAB_IMPORT_HAS_DEPENDENCIES';
    end if;
  end loop;
  insert into app_private.inventory_import_withdrawals(import_id,actor_user_id,session_id,reason) values(p_id,auth.uid(),app_private.request_session_id(),btrim(p_reason));
  -- Withdrawn products are archived before reversals so no low-stock email is queued for them.
  update public.material_products set is_archived=true,version=version+1,updated_at=now() where id in (select product_id from app_private.inventory_import_products where import_id=p_id);
  for stock in select g.*,p.product_kind,s.metres_per_roll,c.kilograms_per_container from app_private.inventory_import_groups g join public.material_products p on p.id=g.product_id left join public.substrate_stock_groups s on s.id=g.stock_group_id left join public.coating_adhesive_specifications c on c.product_id=g.product_id where g.import_id=p_id loop
    if stock.stock_group_id is not null then
      update public.substrate_stock_groups set full_roll_count=0,version=version+1,updated_at=now() where id=stock.stock_group_id and full_roll_count=stock.physical_count;
    else update public.coating_adhesive_stock set full_container_count=0,version=version+1,updated_at=now() where product_id=stock.product_id and full_container_count=stock.physical_count; end if;
    if not found then raise exception using errcode='P0001',message='PRINTLAB_IMPORT_HAS_DEPENDENCIES'; end if;
    if stock.physical_count>0 then
      insert into public.inventory_movements(operation_id,product_id,substrate_stock_group_id,movement_type,item_count_delta,before_count,after_count,metres_per_roll,metre_delta,kilogram_delta,reason_code,reason_note,actor_user_id,actor_context,source_reference)
        values(extensions.gen_random_uuid(),stock.product_id,stock.stock_group_id,'correction',-stock.physical_count,stock.physical_count,0,stock.metres_per_roll,case when stock.stock_group_id is not null then -stock.physical_count::bigint*stock.metres_per_roll end,case when stock.stock_group_id is null then -stock.physical_count*stock.kilograms_per_container end,'other','Pre-live import withdrawal',auth.uid(),'import',p_id::text);
    end if;
  end loop;
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.import.withdrawn','succeeded','inventory_import',p_id::text,'{}'::jsonb);
  return true;
end $$;

revoke all on function app_private.approve_inventory_import(uuid,text,bytea,jsonb,jsonb,jsonb),app_private.withdraw_inventory_import(uuid,text),app_private.guard_import_order() from public,anon,authenticated;
grant execute on function app_private.approve_inventory_import(uuid,text,bytea,jsonb,jsonb,jsonb),app_private.withdraw_inventory_import(uuid,text) to authenticated;
create function public.approve_inventory_import(p_id uuid,p_kind text,p_file bytea,p_mapping jsonb,p_counts jsonb,p_skips jsonb) returns uuid language sql security invoker set search_path='' as $$ select app_private.approve_inventory_import(p_id,p_kind,p_file,p_mapping,p_counts,p_skips); $$;
create function public.withdraw_inventory_import(p_id uuid,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select app_private.withdraw_inventory_import(p_id,p_reason); $$;
revoke all on function public.approve_inventory_import(uuid,text,bytea,jsonb,jsonb,jsonb),public.withdraw_inventory_import(uuid,text) from public,anon,authenticated;
grant execute on function public.approve_inventory_import(uuid,text,bytea,jsonb,jsonb,jsonb),public.withdraw_inventory_import(uuid,text) to authenticated;

create function app_private.list_inventory_imports() returns table(id uuid,approved_at timestamptz,withdrawn_at timestamptz,summary jsonb)
language plpgsql security definer set search_path='' as $$
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select e.id,e.approved_at,w.withdrawn_at,e.summary from app_private.inventory_import_evidence e left join app_private.inventory_import_withdrawals w on w.import_id=e.id order by e.approved_at desc;
end $$;
create function app_private.read_inventory_import(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  select jsonb_build_object('file_base64',encode(e.original_file,'base64'),'mapping',e.mapping,'validation',e.validation,'reconciliation',e.reconciliation,'summary',e.summary,'approved_at',e.approved_at,'actor',e.actor_user_id,'withdrawn_at',w.withdrawn_at,'withdrawal_reason',w.reason) into result
    from app_private.inventory_import_evidence e left join app_private.inventory_import_withdrawals w on w.import_id=e.id where e.id=p_id;
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.import.evidence_viewed','succeeded','inventory_import',p_id::text,'{}'::jsonb);
  return result;
end $$;
create function public.list_inventory_imports() returns table(id uuid,approved_at timestamptz,withdrawn_at timestamptz,summary jsonb) language sql security invoker set search_path='' as $$ select * from app_private.list_inventory_imports(); $$;
create function public.read_inventory_import(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select app_private.read_inventory_import(p_id); $$;
revoke all on function app_private.list_inventory_imports(),app_private.read_inventory_import(uuid),public.list_inventory_imports(),public.read_inventory_import(uuid) from public,anon,authenticated;
grant execute on function app_private.list_inventory_imports(),app_private.read_inventory_import(uuid),public.list_inventory_imports(),public.read_inventory_import(uuid) to authenticated;
