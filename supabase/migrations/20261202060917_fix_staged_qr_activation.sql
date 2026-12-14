-- Avoid ambiguity between the local variable and product_id columns.
create or replace function app_private.activate_migration_qr(p_stage uuid,p_confirmed boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare stage app_private.qr_cutover_stages%rowtype; v_product_id uuid;
begin
  if app_private.import_preview_access()<>'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_confirmed is distinct from true then raise exception using errcode='22023',message='PRINTLAB_CUTOVER_CONFIRMATION_REQUIRED'; end if;
  lock table public.material_products in share row exclusive mode;
  select * into stage from app_private.qr_cutover_stages where id=p_stage for update;
  if not found then raise exception using errcode='22023',message='PRINTLAB_INVALID_QR'; end if;
  if exists(select 1 from app_private.qr_cutover_activations where stage_id=p_stage) then return p_stage; end if;
  select p.id into v_product_id from public.material_products p where p.id=stage.product_id and not p.is_archived for update;
  if v_product_id is null or not stage.receive_tested or not stage.pick_tested or not exists(select 1 from app_private.qr_rollback_archives where product_id=stage.product_id) or exists(select 1 from public.material_qr_pairs where product_id=stage.product_id and retired_at is null) then raise exception using errcode='22023',message='PRINTLAB_CUTOVER_NOT_READY'; end if;
  if exists(select 1 from app_private.inventory_import_products i join public.material_products p on p.id=i.product_id and not p.is_archived left join app_private.qr_cutover_stages s on s.product_id=p.id where s.id is null or not s.receive_tested or not s.pick_tested or not exists(select 1 from app_private.qr_rollback_archives a where a.product_id=p.id)) then raise exception using errcode='22023',message='PRINTLAB_CUTOVER_NOT_READY'; end if;
  insert into app_private.qr_activation_locks(stage_id,transaction_id) values(p_stage,pg_current_xact_id());
  insert into public.material_qr_pairs(id,product_id,receive_id,pick_id,operation_id,created_by) values(stage.id,stage.product_id,stage.receive_id,stage.pick_id,stage.id,auth.uid());
  delete from app_private.qr_activation_locks where stage_id=p_stage;
  insert into app_private.qr_cutover_activations(stage_id,actor_user_id) values(p_stage,auth.uid());
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.qr.cutover_activated','succeeded','material_product',stage.product_id::text,jsonb_build_object('stage',p_stage,'physical_and_cutover_confirmed',true));
  return p_stage;
end $$;
