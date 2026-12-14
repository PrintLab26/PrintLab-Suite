-- D-074/D-152: staged migration labels and private rollback materials.
do $$ begin
  if exists(select 1 from app_private.inventory_import_products i join public.material_products p on p.id=i.product_id and not p.is_archived join public.material_qr_pairs q on q.product_id=p.id and q.retired_at is null) then
    raise exception using errcode='P0001',message='PRINTLAB_EXISTING_ACTIVE_MIGRATION_QR';
  end if;
end $$;
create table app_private.qr_cutover_stages (
  id uuid primary key, product_id uuid not null references public.material_products(id),
  receive_id uuid not null unique, pick_id uuid not null unique,
  created_by uuid not null references public.user_profiles(user_id), created_at timestamptz not null default now(),
  receive_tested boolean not null default false, pick_tested boolean not null default false,
  unique(product_id), check(receive_id<>pick_id)
);
create table app_private.qr_rollback_archives (
  id uuid primary key, product_id uuid not null references public.material_products(id),
  created_by uuid not null references public.user_profiles(user_id), created_at timestamptz not null default now(),
  legacy_receive text not null check (btrim(legacy_receive)<>''), legacy_pick text not null check (btrim(legacy_pick)<>''),
  filename text not null, artifact bytea not null check(octet_length(artifact) between 1 and 5000000)
);
create table app_private.qr_cutover_rehearsals (
  id uuid primary key, stage_id uuid not null references app_private.qr_cutover_stages(id),
  archive_id uuid not null references app_private.qr_rollback_archives(id),
  actor_user_id uuid not null references public.user_profiles(user_id), rehearsed_at timestamptz not null default now()
);
create table app_private.qr_cutover_activations (
  stage_id uuid primary key references app_private.qr_cutover_stages(id),
  actor_user_id uuid not null references public.user_profiles(user_id), activated_at timestamptz not null default now()
);
create table app_private.qr_activation_locks (stage_id uuid primary key references app_private.qr_cutover_stages(id),transaction_id xid8 not null);
revoke all on app_private.qr_cutover_stages,app_private.qr_rollback_archives,app_private.qr_cutover_rehearsals,app_private.qr_cutover_activations,app_private.qr_activation_locks from public,anon,authenticated;
create trigger qr_rollback_archives_immutable before update or delete on app_private.qr_rollback_archives for each row execute function app_private.reject_evidence_mutation();
create trigger qr_cutover_rehearsals_immutable before update or delete on app_private.qr_cutover_rehearsals for each row execute function app_private.reject_evidence_mutation();
create trigger qr_cutover_activations_immutable before update or delete on app_private.qr_cutover_activations for each row execute function app_private.reject_evidence_mutation();

-- Prevent bypass through the pre-existing immediate-activation endpoint.
create function app_private.guard_migrated_qr_activation() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from app_private.inventory_import_products p where p.product_id=new.product_id)
    and not exists(select 1 from app_private.qr_cutover_activations a join app_private.qr_cutover_stages s on s.id=a.stage_id where s.product_id=new.product_id)
    and not exists(select 1 from app_private.qr_activation_locks a join app_private.qr_cutover_stages s on s.id=a.stage_id where a.transaction_id=pg_current_xact_id() and s.product_id=new.product_id and s.receive_id=new.receive_id and s.pick_id=new.pick_id) then raise exception using errcode='22023',message='PRINTLAB_QR_STAGE_REQUIRED'; end if;
  return new;
end $$;

create trigger guard_migrated_qr_activation before insert on public.material_qr_pairs for each row execute function app_private.guard_migrated_qr_activation();

create function app_private.stage_migration_qr(p_id uuid,p_product uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare prior app_private.qr_cutover_stages%rowtype;
begin
  if not app_private.has_permission('inventory.qr_replace') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_id is null or p_product is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  perform pg_advisory_xact_lock(hashtextextended('staged-qr:'||p_product::text,0));
  select * into prior from app_private.qr_cutover_stages where id=p_id;
  if found then if prior.product_id=p_product and prior.created_by=auth.uid() then return p_id; end if; raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
  if not exists(select 1 from app_private.inventory_import_products i join public.material_products p on p.id=i.product_id where p.id=p_product and not p.is_archived) then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  if exists(select 1 from public.material_qr_pairs where product_id=p_product and retired_at is null) then raise exception using errcode='22023',message='PRINTLAB_QR_ACTIVE_CONFLICT'; end if;
  insert into app_private.qr_cutover_stages(id,product_id,receive_id,pick_id,created_by) values(p_id,p_product,extensions.gen_random_uuid(),extensions.gen_random_uuid(),auth.uid());
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.stage_created','succeeded','material_product',p_product::text,jsonb_build_object('stage',p_id));
  return p_id;
end $$;
create function app_private.list_migration_qr() returns table(id uuid,product_id uuid,receive_id uuid,pick_id uuid,receive_tested boolean,pick_tested boolean,activated boolean,is_current boolean) language plpgsql security definer set search_path='' as $$
begin
  if not app_private.has_permission('inventory.qr_replace') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select s.id,s.product_id,s.receive_id,s.pick_id,s.receive_tested,s.pick_tested,exists(select 1 from app_private.qr_cutover_activations a where a.stage_id=s.id),exists(select 1 from public.material_qr_pairs q where q.id=s.id and q.retired_at is null) from app_private.qr_cutover_stages s join public.material_products p on p.id=s.product_id where not p.is_archived order by s.created_at desc;
end $$;
create function app_private.list_migration_qr_products() returns table(id uuid,display_name text,product_kind text) language plpgsql security definer set search_path='' as $$
begin
  if not app_private.has_permission('inventory.qr_replace') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select p.id,p.display_name,p.product_kind from public.material_products p join app_private.inventory_import_products i on i.product_id=p.id where not p.is_archived order by p.display_name,p.id;
end $$;
create function app_private.test_migration_qr(p_stage uuid,p_code uuid) returns text language plpgsql security definer set search_path='' as $$
declare stage app_private.qr_cutover_stages%rowtype; action text;
begin
  if not app_private.has_permission('inventory.qr_replace') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  select * into stage from app_private.qr_cutover_stages where id=p_stage for update;
  if not found or p_code is null or p_code not in (stage.receive_id,stage.pick_id) or exists(select 1 from app_private.qr_cutover_activations where stage_id=p_stage) or not exists(select 1 from public.material_products where id=stage.product_id and not is_archived) then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  action:=case when p_code=stage.receive_id then 'receive' else 'pick' end;
  update app_private.qr_cutover_stages set receive_tested=receive_tested or action='receive',pick_tested=pick_tested or action='pick' where id=p_stage;
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.stage_tested','succeeded','material_product',stage.product_id::text,jsonb_build_object('stage',p_stage,'action',action));
  return action;
end $$;

create function app_private.archive_legacy_qr(p_id uuid,p_product uuid,p_receive text,p_pick text,p_filename text,p_artifact bytea) returns uuid language plpgsql security definer set search_path='' as $$
declare prior app_private.qr_rollback_archives%rowtype;
begin
  if app_private.import_preview_access()<>'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_id is null or p_product is null or nullif(btrim(p_receive),'') is null or nullif(btrim(p_pick),'') is null or length(p_receive)>2048 or length(p_pick)>2048 or p_receive=p_pick or p_filename is null or length(p_filename)>255 or p_filename ~ '[/\\]' or p_artifact is null or octet_length(p_artifact) not between 1 and 5000000 then raise exception using errcode='22023',message='PRINTLAB_INVALID_ARCHIVE'; end if;
  if not ((right(lower(p_filename),4)='.pdf' and substring(p_artifact from 1 for 5)=decode('255044462d','hex')) or (right(lower(p_filename),4)='.png' and substring(p_artifact from 1 for 8)=decode('89504e470d0a1a0a','hex'))) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ARCHIVE'; end if;
  if exists(select 1 from public.material_qr_pairs q where ('printlab-material:v1:'||q.receive_id::text) in (p_receive,p_pick) or ('printlab-material:v1:'||q.pick_id::text) in (p_receive,p_pick)) or exists(select 1 from app_private.qr_cutover_stages q where ('printlab-material:v1:'||q.receive_id::text) in (p_receive,p_pick) or ('printlab-material:v1:'||q.pick_id::text) in (p_receive,p_pick)) then raise exception using errcode='22023',message='PRINTLAB_INVALID_ARCHIVE'; end if;
  perform pg_advisory_xact_lock(hashtextextended('qr-archive:'||p_id::text,0));
  select * into prior from app_private.qr_rollback_archives where id=p_id;
  if found then if prior.created_by=auth.uid() and prior.product_id=p_product and prior.legacy_receive=p_receive and prior.legacy_pick=p_pick and prior.filename=p_filename and prior.artifact=p_artifact then return p_id; end if; raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
  if not exists(select 1 from app_private.qr_cutover_stages where product_id=p_product) then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  insert into app_private.qr_rollback_archives(id,product_id,created_by,legacy_receive,legacy_pick,filename,artifact) values(p_id,p_product,auth.uid(),p_receive,p_pick,p_filename,p_artifact);
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.rollback_archived','succeeded','material_product',p_product::text,jsonb_build_object('archive',p_id));
  return p_id;
end $$;
create function app_private.read_legacy_qr(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if app_private.import_preview_access()<>'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  select jsonb_build_object('id',a.id,'product_id',a.product_id,'receive',a.legacy_receive,'pick',a.legacy_pick,'filename',a.filename,'file_base64',encode(a.artifact,'base64')) into result from app_private.qr_rollback_archives a where a.id=p_id;
  if found then perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.rollback_viewed','succeeded','qr_rollback_archive',p_id::text,'{}'::jsonb); end if;
  return result;
end $$;
create function app_private.list_legacy_qr() returns table(id uuid,product_id uuid,created_at timestamptz) language plpgsql security definer set search_path='' as $$
begin
  if app_private.import_preview_access()<>'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select a.id,a.product_id,a.created_at from app_private.qr_rollback_archives a order by a.created_at desc;
end $$;
create function app_private.rehearse_qr_cutover(p_id uuid,p_stage uuid,p_archive uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare prior app_private.qr_cutover_rehearsals%rowtype; stage app_private.qr_cutover_stages%rowtype;
begin
  if app_private.import_preview_access()<>'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_id is null or p_stage is null or p_archive is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_REHEARSAL'; end if;
  perform pg_advisory_xact_lock(hashtextextended('qr-rehearsal:'||p_id::text,0));
  select * into prior from app_private.qr_cutover_rehearsals where id=p_id;
  if found then if prior.stage_id=p_stage and prior.archive_id=p_archive and prior.actor_user_id=auth.uid() then return p_id; end if; raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
  select * into stage from app_private.qr_cutover_stages where id=p_stage for update;
  if not found or not stage.receive_tested or not stage.pick_tested or exists(select 1 from app_private.qr_cutover_activations where stage_id=p_stage) or not exists(select 1 from app_private.qr_rollback_archives where id=p_archive and product_id=stage.product_id) or not exists(select 1 from public.material_products where id=stage.product_id and not is_archived and display_name like 'TEST ONLY%') then raise exception using errcode='22023',message='PRINTLAB_REHEARSAL_NOT_READY'; end if;
  insert into app_private.qr_cutover_rehearsals(id,stage_id,archive_id,actor_user_id) values(p_id,p_stage,p_archive,auth.uid());
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.cutover_rehearsed','succeeded','material_product',stage.product_id::text,jsonb_build_object('rehearsal',p_id));
  return p_id;
end $$;

-- Owner attests the separately approved physical cutover; rehearsals never call this.
create function app_private.activate_migration_qr(p_stage uuid,p_confirmed boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare stage app_private.qr_cutover_stages%rowtype; product_id uuid;
begin
  if app_private.import_preview_access()<>'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_confirmed is distinct from true then raise exception using errcode='22023',message='PRINTLAB_CUTOVER_CONFIRMATION_REQUIRED'; end if;
  lock table public.material_products in share row exclusive mode;
  select * into stage from app_private.qr_cutover_stages where id=p_stage for update;
  if not found then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  if exists(select 1 from app_private.qr_cutover_activations where stage_id=p_stage) then return p_stage; end if;
  select p.id into product_id from public.material_products p where p.id=stage.product_id and not p.is_archived for update;
  if product_id is null or not stage.receive_tested or not stage.pick_tested or not exists(select 1 from app_private.qr_rollback_archives where product_id=stage.product_id) or exists(select 1 from public.material_qr_pairs where product_id=stage.product_id and retired_at is null) then raise exception using errcode='22023',message='PRINTLAB_CUTOVER_NOT_READY'; end if;
  if exists(select 1 from app_private.inventory_import_products i join public.material_products p on p.id=i.product_id and not p.is_archived left join app_private.qr_cutover_stages s on s.product_id=p.id where s.id is null or not s.receive_tested or not s.pick_tested or not exists(select 1 from app_private.qr_rollback_archives a where a.product_id=p.id)) then raise exception using errcode='22023',message='PRINTLAB_CUTOVER_NOT_READY'; end if;
  insert into app_private.qr_activation_locks(stage_id,transaction_id) values(p_stage,pg_current_xact_id());
  insert into public.material_qr_pairs(id,product_id,receive_id,pick_id,operation_id,created_by) values(stage.id,stage.product_id,stage.receive_id,stage.pick_id,stage.id,auth.uid());
  delete from app_private.qr_activation_locks where stage_id=p_stage;
  insert into app_private.qr_cutover_activations(stage_id,actor_user_id) values(p_stage,auth.uid());
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.cutover_activated','succeeded','material_product',stage.product_id::text,jsonb_build_object('stage',p_stage,'physical_and_cutover_confirmed',true));
  return p_stage;
end $$;

create function public.stage_migration_qr(p_id uuid,p_product uuid) returns uuid language sql security invoker set search_path='' as $$ select app_private.stage_migration_qr(p_id,p_product); $$;
create function public.list_migration_qr() returns table(id uuid,product_id uuid,receive_id uuid,pick_id uuid,receive_tested boolean,pick_tested boolean,activated boolean,is_current boolean) language sql security invoker set search_path='' as $$ select * from app_private.list_migration_qr(); $$;
create function public.list_migration_qr_products() returns table(id uuid,display_name text,product_kind text) language sql security invoker set search_path='' as $$ select * from app_private.list_migration_qr_products(); $$;
create function public.test_migration_qr(p_stage uuid,p_code uuid) returns text language sql security invoker set search_path='' as $$ select app_private.test_migration_qr(p_stage,p_code); $$;
create function public.archive_legacy_qr(p_id uuid,p_product uuid,p_receive text,p_pick text,p_filename text,p_artifact bytea) returns uuid language sql security invoker set search_path='' as $$ select app_private.archive_legacy_qr(p_id,p_product,p_receive,p_pick,p_filename,p_artifact); $$;
create function public.read_legacy_qr(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select app_private.read_legacy_qr(p_id); $$;
create function public.list_legacy_qr() returns table(id uuid,product_id uuid,created_at timestamptz) language sql security invoker set search_path='' as $$ select * from app_private.list_legacy_qr(); $$;
create function public.rehearse_qr_cutover(p_id uuid,p_stage uuid,p_archive uuid) returns uuid language sql security invoker set search_path='' as $$ select app_private.rehearse_qr_cutover(p_id,p_stage,p_archive); $$;
create function public.activate_migration_qr(p_stage uuid,p_confirmed boolean) returns uuid language sql security invoker set search_path='' as $$ select app_private.activate_migration_qr(p_stage,p_confirmed); $$;
revoke all on function app_private.guard_migrated_qr_activation(),app_private.stage_migration_qr(uuid,uuid),app_private.list_migration_qr(),app_private.test_migration_qr(uuid,uuid),app_private.archive_legacy_qr(uuid,uuid,text,text,text,bytea),app_private.read_legacy_qr(uuid),app_private.list_legacy_qr(),app_private.rehearse_qr_cutover(uuid,uuid,uuid),public.stage_migration_qr(uuid,uuid),public.list_migration_qr(),public.test_migration_qr(uuid,uuid),public.archive_legacy_qr(uuid,uuid,text,text,text,bytea),public.read_legacy_qr(uuid),public.list_legacy_qr(),public.rehearse_qr_cutover(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function app_private.list_migration_qr_products(),public.list_migration_qr_products() from public,anon,authenticated;
revoke all on function app_private.activate_migration_qr(uuid,boolean),public.activate_migration_qr(uuid,boolean) from public,anon,authenticated;
grant execute on function app_private.stage_migration_qr(uuid,uuid),app_private.list_migration_qr(),app_private.test_migration_qr(uuid,uuid),app_private.archive_legacy_qr(uuid,uuid,text,text,text,bytea),app_private.read_legacy_qr(uuid),app_private.list_legacy_qr(),app_private.rehearse_qr_cutover(uuid,uuid,uuid),public.stage_migration_qr(uuid,uuid),public.list_migration_qr(),public.test_migration_qr(uuid,uuid),public.archive_legacy_qr(uuid,uuid,text,text,text,bytea),public.read_legacy_qr(uuid),public.list_legacy_qr(),public.rehearse_qr_cutover(uuid,uuid,uuid) to authenticated;
grant execute on function app_private.list_migration_qr_products(),public.list_migration_qr_products() to authenticated;
grant execute on function app_private.activate_migration_qr(uuid,boolean),public.activate_migration_qr(uuid,boolean) to authenticated;
