-- D-120/D-124/D-148: separate technical recipients and protected incidents.
create table app_private.technical_alert_recipients (
  id uuid primary key,email text not null,enabled boolean not null,removed boolean not null default false,
  version bigint not null default 1,updated_at timestamptz not null default now()
);
create unique index technical_alert_recipients_email_active_idx on app_private.technical_alert_recipients(lower(email)) where not removed;
revoke all on app_private.technical_alert_recipients from public,anon,authenticated;
create table app_private.technical_recipient_commands (
  operation_id uuid primary key,actor_user_id uuid not null references public.user_profiles(user_id),request jsonb not null,
  recipient_id uuid not null references app_private.technical_alert_recipients(id)
);
revoke all on app_private.technical_recipient_commands from public,anon,authenticated;

create function app_private.list_technical_recipients() returns table(id uuid,email text,enabled boolean,version bigint) language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('system.configure') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select r.id,r.email,r.enabled,r.version from app_private.technical_alert_recipients r where not r.removed order by lower(r.email),r.id;
end $$;
create function app_private.manage_technical_recipient(p_request jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare op uuid:=(p_request->>'operationId')::uuid; target uuid:=(p_request->>'recipientId')::uuid; action text:=p_request->>'action'; expected bigint:=nullif(p_request->>'version','')::bigint; address text:=pg_catalog.btrim(p_request->>'email'); prior app_private.technical_alert_recipients%rowtype; command app_private.technical_recipient_commands%rowtype;
begin
  if auth.uid() is null or not app_private.has_permission('system.configure') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if op is null or target is null or action is null or action not in ('save','remove') then raise exception using errcode='22023',message='PRINTLAB_INVALID_RECIPIENT'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(op::text,0));
  select * into command from app_private.technical_recipient_commands c where c.operation_id=op;
  if found then if command.actor_user_id=auth.uid() and command.request=p_request then return command.recipient_id; end if; raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT'; end if;
  select * into prior from app_private.technical_alert_recipients r where r.id=target for update;
  if found and (prior.removed or prior.version is distinct from expected) or not found and expected is not null then raise exception using errcode='P0001',message='PRINTLAB_STALE_RECIPIENT'; end if;
  if action='remove' then
    if prior.id is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_RECIPIENT'; end if;
    update app_private.technical_alert_recipients set removed=true,version=version+1,updated_at=now() where id=target;
  else
    if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or pg_catalog.jsonb_typeof(p_request->'enabled') is distinct from 'boolean' then raise exception using errcode='22023',message='PRINTLAB_INVALID_RECIPIENT'; end if;
    if prior.id is null then insert into app_private.technical_alert_recipients(id,email,enabled) values(target,address,(p_request->>'enabled')::boolean);
    else update app_private.technical_alert_recipients set email=address,enabled=(p_request->>'enabled')::boolean,version=version+1,updated_at=now() where id=target; end if;
  end if;
  insert into app_private.technical_recipient_commands(operation_id,actor_user_id,request,recipient_id) values(op,auth.uid(),p_request,target);
  perform public.append_security_audit_event(auth.uid(),'named_user','technical.recipient.'||action,'succeeded','technical_recipient',target::text,pg_catalog.jsonb_build_object('operation_id',op,'previous_version',prior.version,'email_changed',case when action='save' then prior.email is distinct from address else false end,'enabled_before',prior.enabled,'enabled_after',case when action='save' then (p_request->>'enabled')::boolean else null end));
  return target;
end $$;
create function public.list_technical_recipients() returns table(id uuid,email text,enabled boolean,version bigint) language sql security invoker set search_path='' as $$ select * from app_private.list_technical_recipients(); $$;
create function public.manage_technical_recipient(p_request jsonb) returns uuid language sql security invoker set search_path='' as $$ select app_private.manage_technical_recipient(p_request); $$;
revoke all on function app_private.list_technical_recipients(),app_private.manage_technical_recipient(jsonb),public.list_technical_recipients(),public.manage_technical_recipient(jsonb) from public,anon,authenticated;
grant execute on function app_private.list_technical_recipients(),app_private.manage_technical_recipient(jsonb),public.list_technical_recipients(),public.manage_technical_recipient(jsonb) to authenticated;

create table app_private.technical_incidents (
  id uuid primary key default extensions.gen_random_uuid(),environment text not null,error_code text not null references public.technical_error_catalog(code),
  first_at timestamptz not null,last_at timestamptz not null,first_reference uuid not null,last_reference uuid not null,
  repeat_count integer not null default 1,window_start timestamptz not null,window_count integer not null default 1,
  first_alert_at timestamptz,reminder_at timestamptz,recovery_at timestamptz,resolved_at timestamptz,resolved_by uuid references public.user_profiles(user_id)
);
create unique index technical_incidents_open_signature_idx on app_private.technical_incidents(environment,error_code) where resolved_at is null;
revoke all on app_private.technical_incidents from public,anon,authenticated;

create function app_private.enqueue_technical_incident(p_id uuid,p_kind text,p_now timestamptz) returns integer language plpgsql security definer set search_path='' as $$
declare incident app_private.technical_incidents%rowtype; recipient record; message_key text; amount integer:=0; summary text;
begin
  if p_kind not in ('initial','reminder','recovery') then raise exception using errcode='22023',message='PRINTLAB_INVALID_INCIDENT_ALERT'; end if;
  select * into incident from app_private.technical_incidents where id=p_id for update;
  if not found then return 0; end if;
  summary:=case p_kind when 'initial' then 'Critical incident' when 'reminder' then 'Critical incident remains unresolved' else 'Critical incident resolved' end;
  for recipient in select id,email from app_private.technical_alert_recipients where enabled and not removed loop
    message_key:='technical:'||p_id::text||':'||p_kind||':'||recipient.id::text;
    if not exists(select 1 from public.email_outbox e where e.deterministic_key=message_key) then
      perform public.enqueue_email(message_key,'technical_'||p_kind,array[recipient.email],'technical_incident',pg_catalog.jsonb_build_object('subject',summary,'text',summary||'. Environment: '||incident.environment||'. Code: '||incident.error_code||'. Reference: '||incident.first_reference::text||'. First observed: '||incident.first_at::text||'. Occurrences: '||incident.repeat_count::text||'. Contact the project owner.'));
      amount:=amount+1;
    end if;
  end loop;
  if amount>0 and p_kind='initial' and incident.first_alert_at is null then update app_private.technical_incidents set first_alert_at=p_now where id=p_id; end if;
  if amount>0 and p_kind='reminder' and incident.reminder_at is null then update app_private.technical_incidents set reminder_at=p_now where id=p_id; end if;
  if amount>0 and p_kind='recovery' and incident.recovery_at is null then update app_private.technical_incidents set recovery_at=p_now where id=p_id; end if;
  return amount;
end $$;

create function app_private.group_critical_technical_event() returns trigger language plpgsql security definer set search_path='' as $$
declare incident app_private.technical_incidents%rowtype;
begin
  if new.severity<>'critical' then return new; end if;
  begin
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('incident:'||new.environment||':'||new.error_code,0));
    select * into incident from app_private.technical_incidents i where i.environment=new.environment and i.error_code=new.error_code and i.resolved_at is null for update;
    if found then
      update app_private.technical_incidents set last_at=new.occurred_at,last_reference=new.reference_id,repeat_count=repeat_count+1,
        window_start=case when new.occurred_at>=window_start+interval '30 minutes' then new.occurred_at else window_start end,
        window_count=case when new.occurred_at>=window_start+interval '30 minutes' then 1 else window_count+1 end where id=incident.id;
    else
      insert into app_private.technical_incidents(environment,error_code,first_at,last_at,first_reference,last_reference,window_start)
      values(new.environment,new.error_code,new.occurred_at,new.occurred_at,new.reference_id,new.reference_id,new.occurred_at) returning * into incident;
    end if;
    begin perform app_private.enqueue_technical_incident(incident.id,'initial',now()); exception when others then null; end;
  exception when others then null; end;
  return new;
end $$;
create trigger technical_critical_incident after insert on public.technical_events for each row execute function app_private.group_critical_technical_event();

create function public.queue_technical_incident_alerts(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path='' as $$
declare incident record; count_queued integer:=0;
begin
  for incident in select id,first_alert_at,reminder_at,recovery_at,resolved_at from app_private.technical_incidents loop
    if incident.resolved_at is null then
      count_queued:=count_queued+app_private.enqueue_technical_incident(incident.id,'initial',p_now);
      if incident.first_alert_at is not null and incident.reminder_at is null and p_now>=incident.first_alert_at+interval '4 hours' then count_queued:=count_queued+app_private.enqueue_technical_incident(incident.id,'reminder',p_now); end if;
    elsif incident.first_alert_at is not null and incident.recovery_at is null then count_queued:=count_queued+app_private.enqueue_technical_incident(incident.id,'recovery',p_now); end if;
  end loop;
  return count_queued;
end $$;
revoke all on function public.queue_technical_incident_alerts(timestamptz) from public,anon,authenticated;
grant execute on function public.queue_technical_incident_alerts(timestamptz) to service_role;

create function app_private.list_technical_incidents() returns table(id uuid,environment text,error_code text,first_at timestamptz,last_at timestamptz,first_reference uuid,last_reference uuid,repeat_count integer,window_start timestamptz,window_count integer,first_alert_at timestamptz,reminder_at timestamptz,resolved_at timestamptz) language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','technical.incidents.view','succeeded','technical_incidents',null,'{}'::jsonb);
  return query select i.id,i.environment,i.error_code,i.first_at,i.last_at,i.first_reference,i.last_reference,i.repeat_count,i.window_start,i.window_count,i.first_alert_at,i.reminder_at,i.resolved_at from app_private.technical_incidents i order by i.first_at desc limit 200;
end $$;
create function app_private.resolve_technical_incident(p_id uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if nullif(pg_catalog.btrim(p_reason),'') is null then raise exception using errcode='22023',message='PRINTLAB_REASON_REQUIRED'; end if;
  update app_private.technical_incidents set resolved_at=now(),resolved_by=auth.uid() where id=p_id and resolved_at is null;
  if not found then return false; end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','technical.incident.resolved','succeeded','technical_incident',p_id::text,pg_catalog.jsonb_build_object('reason_provided',true));
  begin if exists(select 1 from app_private.technical_incidents where id=p_id and first_alert_at is not null) then perform app_private.enqueue_technical_incident(p_id,'recovery',now()); end if; exception when others then null; end;
  return true;
end $$;
create function public.list_technical_incidents() returns table(id uuid,environment text,error_code text,first_at timestamptz,last_at timestamptz,first_reference uuid,last_reference uuid,repeat_count integer,window_start timestamptz,window_count integer,first_alert_at timestamptz,reminder_at timestamptz,resolved_at timestamptz) language sql security invoker set search_path='' as $$ select * from app_private.list_technical_incidents(); $$;
create function public.resolve_technical_incident(p_id uuid,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select app_private.resolve_technical_incident(p_id,p_reason); $$;
revoke all on function app_private.list_technical_incidents(),app_private.resolve_technical_incident(uuid,text),public.list_technical_incidents(),public.resolve_technical_incident(uuid,text) from public,anon,authenticated;
grant execute on function app_private.list_technical_incidents(),app_private.resolve_technical_incident(uuid,text),public.list_technical_incidents(),public.resolve_technical_incident(uuid,text) to authenticated;
revoke all on function app_private.enqueue_technical_incident(uuid,text,timestamptz),app_private.group_critical_technical_event() from public,anon,authenticated;
