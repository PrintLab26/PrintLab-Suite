-- D-169, D-171, D-173. Product barcode mapping only; no receipt or stock write.
create function app_private.is_valid_ean13(code text) returns boolean
language sql immutable set search_path = '' as $$
  select case when code ~ '^[0-9]{13}$' then
    (select (10 - sum((substr(code, n, 1)::int) * case when n % 2 = 1 then 1 else 3 end) % 10) % 10 = substr(code, 13, 1)::int
     from pg_catalog.generate_series(1,12) n) else false end
$$;

create table public.herma_product_mappings (
  barcode text primary key check (app_private.is_valid_ean13(barcode)),
  default_product_id uuid not null references public.material_products(id),
  is_active boolean not null default true,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);
create table public.herma_product_mapping_widths (
  barcode text not null references public.herma_product_mappings(barcode),
  product_id uuid not null references public.material_products(id),
  primary key (barcode, product_id)
);
alter table public.herma_product_mappings enable row level security;
alter table public.herma_product_mappings force row level security;
alter table public.herma_product_mapping_widths enable row level security;
alter table public.herma_product_mapping_widths force row level security;
revoke all on public.herma_product_mappings, public.herma_product_mapping_widths from public, anon, authenticated;
grant select on public.herma_product_mappings, public.herma_product_mapping_widths to authenticated;
create policy herma_mapping_read on public.herma_product_mappings for select to authenticated using (app_private.current_session_meets_assurance());
create policy herma_mapping_width_read on public.herma_product_mapping_widths for select to authenticated using (app_private.current_session_meets_assurance());

create function app_private.save_herma_mapping(p_barcode text, p_default uuid, p_products uuid[], p_expected_version bigint, p_active boolean default true)
returns bigint language plpgsql security definer set search_path = '' as $$
declare old_version bigint; new_version bigint; existing public.herma_product_mappings%rowtype; previous_products jsonb;
begin
  if auth.uid() is null or not app_private.has_permission('inventory.products_manage') then
    raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED';
  end if;
  if p_products is not null then
    perform 1 from public.material_products m where m.id=any(p_products) order by m.id for update;
    perform 1 from public.substrate_specifications s where s.product_id=any(p_products) order by s.product_id for update;
  end if;
  if not app_private.is_valid_ean13(p_barcode) or p_default is null or p_products is null or p_active is null
     or cardinality(p_products) = 0 or array_position(p_products, null) is not null
     or not p_default = any(p_products)
     or (select count(distinct p) from unnest(p_products) p) <> cardinality(p_products)
     or exists (select 1 from unnest(p_products) x(id) left join public.material_products m on m.id=x.id
       left join public.substrate_specifications s on s.product_id=x.id
       where m.id is null or m.is_archived or m.product_kind <> 'substrate' or s.width_mm is null)
     or (select count(distinct s.width_mm) from public.substrate_specifications s where s.product_id=any(p_products)) <> cardinality(p_products)
  then raise exception using errcode='22023', message='PRINTLAB_INVALID_HERMA_MAPPING'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('herma:' || p_barcode, 0));
  select * into existing from public.herma_product_mappings m where m.barcode=p_barcode for update;
  if found then
    old_version := existing.version;
    if p_expected_version is distinct from old_version then raise exception using errcode='P0001', message='PRINTLAB_STALE_HERMA_MAPPING'; end if;
    select pg_catalog.jsonb_agg(w.product_id order by w.product_id) into previous_products
      from public.herma_product_mapping_widths w where w.barcode=p_barcode;
    update public.herma_product_mappings set default_product_id=p_default,is_active=p_active,version=version+1,updated_at=now()
      where barcode=p_barcode returning version into new_version;
    delete from public.herma_product_mapping_widths where barcode=p_barcode;
  else
    if p_expected_version is not null then raise exception using errcode='P0001', message='PRINTLAB_STALE_HERMA_MAPPING'; end if;
    insert into public.herma_product_mappings(barcode,default_product_id,is_active) values(p_barcode,p_default,p_active) returning version into new_version;
  end if;
  insert into public.herma_product_mapping_widths(barcode,product_id) select p_barcode, x from unnest(p_products) x;
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.herma_mapping.saved','succeeded','herma_mapping',p_barcode,
    pg_catalog.jsonb_build_object('previous_version',old_version,'version',new_version,'previous_default_product_id',existing.default_product_id,
      'previous_products',previous_products,'previous_active',existing.is_active,'active',p_active,'default_product_id',p_default,'products',to_jsonb(p_products)));
  return new_version;
end $$;
revoke all on function app_private.save_herma_mapping(text,uuid,uuid[],bigint,boolean) from public, anon, authenticated;
grant execute on function app_private.save_herma_mapping(text,uuid,uuid[],bigint,boolean) to authenticated;
create function public.save_herma_mapping(p_barcode text,p_default uuid,p_products uuid[],p_expected_version bigint,p_active boolean default true)
returns bigint language sql security invoker set search_path='' as $$ select app_private.save_herma_mapping(p_barcode,p_default,p_products,p_expected_version,p_active) $$;
revoke all on function public.save_herma_mapping(text,uuid,uuid[],bigint,boolean) from public, anon, authenticated;
grant execute on function public.save_herma_mapping(text,uuid,uuid[],bigint,boolean) to authenticated;
