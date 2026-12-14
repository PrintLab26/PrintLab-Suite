-- Empty shared calculator presets. Protected mutations require a live AAL2 session.
insert into public.permission_definitions(code, description)
values ('calculator.label_presets_manage', 'Create, edit and deactivate label calculator presets.');

create table app_private.label_calculator_presets (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(btrim(label)) between 1 and 200),
  max_lanes integer not null check (max_lanes between 1 and 20),
  labels_per_click integer not null check (labels_per_click > 0),
  extra_clicks integer not null check (extra_clicks >= 0),
  calculation_type text not null check (calculation_type in ('standard', 'penta-petit')),
  active boolean not null default true,
  version bigint not null default 1
);
revoke all on app_private.label_calculator_presets from public, anon, authenticated;

create function app_private.list_label_calculator_presets(p_include_inactive boolean default false)
returns table(id uuid, label text, max_lanes integer, labels_per_click integer, extra_clicks integer, calculation_type text, active boolean, version bigint)
language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.current_session_is_authorized() then
    raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED';
  end if;
  if p_include_inactive and not app_private.has_permission('calculator.label_presets_manage') then
    raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED';
  end if;
  return query select p.id,p.label,p.max_lanes,p.labels_per_click,p.extra_clicks,p.calculation_type,p.active,p.version
    from app_private.label_calculator_presets p where p.active or p_include_inactive order by p.label,p.id;
end $$;

create function app_private.save_label_calculator_preset(p_id uuid, p_version bigint, p_label text, p_max_lanes integer, p_labels_per_click integer, p_extra_clicks integer, p_type text, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved_id uuid; previous_version bigint;
begin
  if not app_private.has_permission('calculator.label_presets_manage') then
    raise exception using errcode='42501', message='PRINTLAB_PERMISSION_DENIED';
  end if;
  if nullif(pg_catalog.btrim(p_label),'') is null or length(p_label)>200 or p_max_lanes is null or p_max_lanes not between 1 and 20 or p_labels_per_click is null or p_labels_per_click < 1 or p_extra_clicks is null or p_extra_clicks < 0 or p_type is null or p_type not in ('standard','penta-petit') or p_active is null then
    raise exception using errcode='22023', message='PRINTLAB_INVALID_PRESET';
  end if;
  if p_id is null then
    if p_version is not null then raise exception using errcode='22023', message='PRINTLAB_INVALID_PRESET'; end if;
    insert into app_private.label_calculator_presets(label,max_lanes,labels_per_click,extra_clicks,calculation_type,active)
    values(pg_catalog.btrim(p_label),p_max_lanes,p_labels_per_click,p_extra_clicks,p_type,p_active) returning id into saved_id;
  else
    select version into previous_version from app_private.label_calculator_presets where id=p_id for update;
    if not found or p_version is null or p_version <> previous_version then raise exception using errcode='P0001', message='PRINTLAB_STALE_PRESET'; end if;
    update app_private.label_calculator_presets set label=pg_catalog.btrim(p_label),max_lanes=p_max_lanes,labels_per_click=p_labels_per_click,extra_clicks=p_extra_clicks,calculation_type=p_type,active=p_active,version=version+1 where id=p_id returning id into saved_id;
  end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','calculator.label_preset.save','succeeded','label_preset',saved_id::text,pg_catalog.jsonb_build_object('previous_version',previous_version,'active',p_active));
  return saved_id;
end $$;
revoke all on function app_private.list_label_calculator_presets(boolean), app_private.save_label_calculator_preset(uuid,bigint,text,integer,integer,integer,text,boolean) from public,anon,authenticated;
grant execute on function app_private.list_label_calculator_presets(boolean), app_private.save_label_calculator_preset(uuid,bigint,text,integer,integer,integer,text,boolean) to authenticated;
create function public.list_label_calculator_presets(p_include_inactive boolean default false) returns table(id uuid,label text,max_lanes integer,labels_per_click integer,extra_clicks integer,calculation_type text,active boolean,version bigint) language sql security invoker set search_path='' as $$ select * from app_private.list_label_calculator_presets(p_include_inactive); $$;
create function public.save_label_calculator_preset(p_id uuid,p_version bigint,p_label text,p_max_lanes integer,p_labels_per_click integer,p_extra_clicks integer,p_type text,p_active boolean) returns uuid language sql security invoker set search_path='' as $$ select app_private.save_label_calculator_preset(p_id,p_version,p_label,p_max_lanes,p_labels_per_click,p_extra_clicks,p_type,p_active); $$;
revoke all on function public.list_label_calculator_presets(boolean), public.save_label_calculator_preset(uuid,bigint,text,integer,integer,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.list_label_calculator_presets(boolean), public.save_label_calculator_preset(uuid,bigint,text,integer,integer,integer,text,boolean) to authenticated;
