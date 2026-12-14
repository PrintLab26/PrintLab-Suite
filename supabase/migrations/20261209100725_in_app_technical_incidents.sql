-- D-166: preserve existing evidence while preventing new technical emails.
create or replace function app_private.enqueue_technical_incident(p_id uuid,p_kind text,p_now timestamptz) returns integer
language plpgsql security definer set search_path='' as $$
begin
  if p_kind not in ('initial','reminder','recovery') then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_INCIDENT_ALERT';
  end if;
  return 0;
end $$;

create function app_private.open_technical_incident_count() returns bigint language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED';
  end if;
  return (select count(*) from app_private.technical_incidents where resolved_at is null);
end $$;
create function public.open_technical_incident_count() returns bigint language sql security invoker set search_path='' as $$
  select app_private.open_technical_incident_count();
$$;

create function app_private.technical_incident_page(p_resolved boolean,p_offset integer,p_limit integer)
returns table(id uuid,environment text,error_code text,first_at timestamptz,last_at timestamptz,first_reference uuid,last_reference uuid,repeat_count integer,resolved_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then
    raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED';
  end if;
  if p_resolved is null or p_offset is null or p_offset < 0 or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception using errcode='22023',message='PRINTLAB_INVALID_PAGE';
  end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','technical.incidents.view','succeeded','technical_incidents',null,'{}'::jsonb);
  return query select i.id,i.environment,i.error_code,i.first_at,i.last_at,i.first_reference,i.last_reference,i.repeat_count,i.resolved_at
    from app_private.technical_incidents i where (i.resolved_at is not null)=p_resolved
    order by i.first_at desc,i.id desc offset p_offset limit p_limit;
end $$;
create function public.technical_incident_page(p_resolved boolean,p_offset integer,p_limit integer)
returns table(id uuid,environment text,error_code text,first_at timestamptz,last_at timestamptz,first_reference uuid,last_reference uuid,repeat_count integer,resolved_at timestamptz)
language sql security invoker set search_path='' as $$ select * from app_private.technical_incident_page(p_resolved,p_offset,p_limit); $$;
revoke all on function app_private.open_technical_incident_count(),public.open_technical_incident_count(),app_private.technical_incident_page(boolean,integer,integer),public.technical_incident_page(boolean,integer,integer) from public,anon,authenticated;
grant execute on function app_private.open_technical_incident_count(),public.open_technical_incident_count(),app_private.technical_incident_page(boolean,integer,integer),public.technical_incident_page(boolean,integer,integer) to authenticated;
