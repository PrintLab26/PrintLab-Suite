-- D-120/D-123: every application view/export goes through an audited, sanitized operation.
revoke select on public.technical_events from authenticated;
revoke select on public.technical_event_cleanup_runs from authenticated;

create function app_private.read_technical_events(p_mode text,p_severity text,p_environment text,p_code text,p_reference uuid,p_offset integer,p_limit integer,p_export_id uuid)
returns table(reference_id uuid,occurred_at timestamptz,environment text,build_version text,module_name text,operation_name text,severity text,error_code text,result_code text)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_mode not in ('view','export') or p_mode is null or (p_mode='export' and p_export_id is null) or p_offset is null or p_offset<0 or p_offset>10000 or p_limit is null or p_limit<1 or p_limit>500
    or (p_severity is not null and p_severity not in ('warning','error','critical')) or (p_environment is not null and p_environment not in ('development','staging','production'))
    or (p_code is not null and p_code !~ '^[A-Z][A-Z0-9_]{2,79}$') then raise exception using errcode='22023',message='PRINTLAB_INVALID_TECHNICAL_FILTER'; end if;
  perform public.append_security_audit_event(auth.uid(),'named_user',case when p_mode='export' then 'technical.events.export' else 'technical.events.view' end,'succeeded','technical_events',p_export_id::text,
    pg_catalog.jsonb_build_object('severity',p_severity,'environment',p_environment,'error_code',p_code,'reference',p_reference,'offset',p_offset,'limit',p_limit));
  return query select e.reference_id,e.occurred_at,e.environment,
    case when e.build_version='slice-3r-5' then e.build_version else '[redacted]' end,
    case when e.module_name='access' then e.module_name else '[redacted]' end,
    case when e.operation_name='provider_cleanup' then e.operation_name else '[redacted]' end,
    e.severity,e.error_code,
    case when e.result_code in ('succeeded','failed','denied') then e.result_code else '[redacted]' end
  from public.technical_events e where (p_severity is null or e.severity=p_severity) and (p_environment is null or e.environment=p_environment)
    and (p_code is null or e.error_code=p_code) and (p_reference is null or e.reference_id=p_reference)
  order by e.occurred_at desc,e.id desc offset p_offset limit p_limit;
end $$;
create function public.read_technical_events(p_mode text,p_severity text,p_environment text,p_code text,p_reference uuid,p_offset integer,p_limit integer,p_export_id uuid)
returns table(reference_id uuid,occurred_at timestamptz,environment text,build_version text,module_name text,operation_name text,severity text,error_code text,result_code text)
language sql security invoker set search_path='' as $$ select * from app_private.read_technical_events(p_mode,p_severity,p_environment,p_code,p_reference,p_offset,p_limit,p_export_id); $$;
revoke all on function app_private.read_technical_events(text,text,text,text,uuid,integer,integer,uuid),public.read_technical_events(text,text,text,text,uuid,integer,integer,uuid) from public,anon,authenticated;
grant execute on function app_private.read_technical_events(text,text,text,text,uuid,integer,integer,uuid),public.read_technical_events(text,text,text,text,uuid,integer,integer,uuid) to authenticated;
