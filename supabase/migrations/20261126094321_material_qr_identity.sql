-- D-059: versioned opaque QR identities, with atomic audited replacement.
create table public.material_qr_pairs (
  id uuid primary key default extensions.gen_random_uuid(),
  product_id uuid not null references public.material_products(id),
  receive_id uuid not null unique default extensions.gen_random_uuid(),
  pick_id uuid not null unique default extensions.gen_random_uuid(),
  operation_id uuid not null unique,
  replaced_pair_id uuid references public.material_qr_pairs(id),
  created_by uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now(),
  retired_at timestamptz
);
create unique index material_qr_pairs_one_active on public.material_qr_pairs(product_id) where retired_at is null;
alter table public.material_qr_pairs enable row level security;
alter table public.material_qr_pairs force row level security;
revoke all on public.material_qr_pairs from public, anon, authenticated;
grant select on public.material_qr_pairs to authenticated;
create policy material_qr_active_read on public.material_qr_pairs for select to authenticated using (retired_at is null and app_private.current_session_meets_assurance());

create function app_private.write_material_qr_pair(operation_id uuid, product_id uuid, expected_pair uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); prior public.material_qr_pairs%rowtype; active public.material_qr_pairs%rowtype; result uuid; product public.material_products%rowtype;
begin
  if actor is null or not app_private.has_permission('inventory.qr_replace') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if operation_id is null or product_id is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(operation_id::text,0));
  select * into prior from public.material_qr_pairs q where q.operation_id=write_material_qr_pair.operation_id;
  if found then
    if prior.product_id <> product_id or prior.created_by <> actor or prior.replaced_pair_id is distinct from expected_pair then raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
    return prior.id;
  end if;
  select * into product from public.material_products p where p.id=write_material_qr_pair.product_id for update;
  if not found or product.is_archived then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  select * into active from public.material_qr_pairs q where q.product_id=write_material_qr_pair.product_id and q.retired_at is null for update;
  if active.id is distinct from expected_pair then raise exception using errcode='40001',message='PRINTLAB_QR_STALE'; end if;
  if active.id is not null then update public.material_qr_pairs set retired_at=now() where id=active.id; end if;
  insert into public.material_qr_pairs(product_id,operation_id,replaced_pair_id,created_by) values (product_id,operation_id,expected_pair,actor) returning id into result;
  perform public.append_security_audit_event(actor,'named_user',case when active.id is null then 'inventory.qr.created' else 'inventory.qr.replaced' end,'succeeded','material_product',product_id::text,pg_catalog.jsonb_build_object('old_pair',active.id,'old_receive',active.receive_id,'old_pick',active.pick_id,'new_pair',result));
  return result;
end $$;
revoke all on function app_private.write_material_qr_pair(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function app_private.write_material_qr_pair(uuid,uuid,uuid) to authenticated;
create function public.write_material_qr_pair(operation_id uuid,product_id uuid,expected_pair uuid) returns uuid language sql security invoker set search_path='' as $$ select app_private.write_material_qr_pair(operation_id,product_id,expected_pair); $$;
revoke all on function public.write_material_qr_pair(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.write_material_qr_pair(uuid,uuid,uuid) to authenticated;

create function app_private.resolve_material_qr(qr_id uuid) returns table(product_id uuid,product_name text,product_kind text,action text) language sql stable security definer set search_path='' as $$
  select p.id,p.display_name,p.product_kind,case when q.receive_id=qr_id then 'receive' else 'pick' end
  from public.material_qr_pairs q join public.material_products p on p.id=q.product_id
  where app_private.current_session_meets_assurance() and not p.is_archived and q.retired_at is null and qr_id in (q.receive_id,q.pick_id);
$$;
revoke all on function app_private.resolve_material_qr(uuid) from public,anon,authenticated;
grant execute on function app_private.resolve_material_qr(uuid) to authenticated;
create function public.resolve_material_qr(qr_id uuid) returns table(product_id uuid,product_name text,product_kind text,action text) language sql stable security invoker set search_path='' as $$ select * from app_private.resolve_material_qr(qr_id); $$;
revoke all on function public.resolve_material_qr(uuid) from public,anon,authenticated;
grant execute on function public.resolve_material_qr(uuid) to authenticated;
