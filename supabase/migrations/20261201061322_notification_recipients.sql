-- D-051/D-071: recipient addresses and subscriptions are protected settings.
create table app_private.inventory_notification_recipients (
  id uuid primary key,
  email text not null,
  enabled boolean not null,
  low_stock boolean not null,
  delivery_reminder boolean not null,
  overdue_digest boolean not null,
  receipt_variance boolean not null,
  removed boolean not null default false,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);
create unique index inventory_notification_recipients_email_active_idx on app_private.inventory_notification_recipients(lower(email)) where not removed;
revoke all on app_private.inventory_notification_recipients from public, anon, authenticated;

create table app_private.inventory_recipient_commands (
  operation_id uuid primary key,
  actor_user_id uuid not null references public.user_profiles(user_id),
  request jsonb not null,
  recipient_id uuid not null references app_private.inventory_notification_recipients(id)
);
revoke all on app_private.inventory_recipient_commands from public, anon, authenticated;

create function app_private.list_inventory_recipients()
returns table(id uuid,email text,enabled boolean,low_stock boolean,delivery_reminder boolean,overdue_digest boolean,receipt_variance boolean,version bigint)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('inventory.notifications_manage') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select r.id,r.email,r.enabled,r.low_stock,r.delivery_reminder,r.overdue_digest,r.receipt_variance,r.version from app_private.inventory_notification_recipients r where not r.removed order by lower(r.email),r.id;
end $$;

create function app_private.manage_inventory_recipient(p_request jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  op uuid := (p_request->>'operationId')::uuid;
  target uuid := (p_request->>'recipientId')::uuid;
  action text := p_request->>'action';
  expected bigint := nullif(p_request->>'version','')::bigint;
  address text := pg_catalog.btrim(p_request->>'email');
  prior app_private.inventory_notification_recipients%rowtype;
  command app_private.inventory_recipient_commands%rowtype;
begin
  if auth.uid() is null or not app_private.has_permission('inventory.notifications_manage') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if op is null or target is null or action is null or action not in ('save','remove') then raise exception using errcode='22023',message='PRINTLAB_INVALID_RECIPIENT'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(op::text,0));
  select * into command from app_private.inventory_recipient_commands c where c.operation_id=op;
  if found then
    if command.actor_user_id=auth.uid() and command.request=p_request then return command.recipient_id; end if;
    raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  select * into prior from app_private.inventory_notification_recipients r where r.id=target for update;
  if found and (prior.removed or prior.version is distinct from expected) or not found and expected is not null then raise exception using errcode='P0001',message='PRINTLAB_STALE_RECIPIENT'; end if;
  if action='remove' then
    if prior.id is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_RECIPIENT'; end if;
    update app_private.inventory_notification_recipients set removed=true,version=version+1,updated_at=now() where id=target;
  else
    if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or pg_catalog.jsonb_typeof(p_request->'enabled') is distinct from 'boolean'
      or pg_catalog.jsonb_typeof(p_request->'lowStock') is distinct from 'boolean'
      or pg_catalog.jsonb_typeof(p_request->'deliveryReminder') is distinct from 'boolean'
      or pg_catalog.jsonb_typeof(p_request->'overdueDigest') is distinct from 'boolean'
      or pg_catalog.jsonb_typeof(p_request->'receiptVariance') is distinct from 'boolean' then raise exception using errcode='22023',message='PRINTLAB_INVALID_RECIPIENT'; end if;
    if prior.id is null then
      insert into app_private.inventory_notification_recipients(id,email,enabled,low_stock,delivery_reminder,overdue_digest,receipt_variance)
      values(target,address,(p_request->>'enabled')::boolean,(p_request->>'lowStock')::boolean,(p_request->>'deliveryReminder')::boolean,(p_request->>'overdueDigest')::boolean,(p_request->>'receiptVariance')::boolean);
    else
      update app_private.inventory_notification_recipients set email=address,enabled=(p_request->>'enabled')::boolean,low_stock=(p_request->>'lowStock')::boolean,delivery_reminder=(p_request->>'deliveryReminder')::boolean,overdue_digest=(p_request->>'overdueDigest')::boolean,receipt_variance=(p_request->>'receiptVariance')::boolean,version=version+1,updated_at=now() where id=target;
    end if;
  end if;
  insert into app_private.inventory_recipient_commands(operation_id,actor_user_id,request,recipient_id) values(op,auth.uid(),p_request,target);
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.recipient.'||action,'succeeded','inventory_recipient',target::text,pg_catalog.jsonb_build_object(
    'operation_id',op,'previous_version',prior.version,
    'email_changed',case when action='save' then prior.email is distinct from address else false end,
    'before',case when prior.id is null then null else pg_catalog.jsonb_build_object('enabled',prior.enabled,'low_stock',prior.low_stock,'delivery_reminder',prior.delivery_reminder,'overdue_digest',prior.overdue_digest,'receipt_variance',prior.receipt_variance) end,
    'after',case when action='save' then pg_catalog.jsonb_build_object('enabled',(p_request->>'enabled')::boolean,'low_stock',(p_request->>'lowStock')::boolean,'delivery_reminder',(p_request->>'deliveryReminder')::boolean,'overdue_digest',(p_request->>'overdueDigest')::boolean,'receipt_variance',(p_request->>'receiptVariance')::boolean) else null end));
  return target;
end $$;
revoke all on function app_private.list_inventory_recipients(), app_private.manage_inventory_recipient(jsonb) from public, anon, authenticated;
grant execute on function app_private.list_inventory_recipients(), app_private.manage_inventory_recipient(jsonb) to authenticated;
create function public.list_inventory_recipients() returns table(id uuid,email text,enabled boolean,low_stock boolean,delivery_reminder boolean,overdue_digest boolean,receipt_variance boolean,version bigint) language sql security invoker set search_path='' as $$ select * from app_private.list_inventory_recipients(); $$;
create function public.manage_inventory_recipient(p_request jsonb) returns uuid language sql security invoker set search_path='' as $$ select app_private.manage_inventory_recipient(p_request); $$;
revoke all on function public.list_inventory_recipients(), public.manage_inventory_recipient(jsonb) from public, anon, authenticated;
grant execute on function public.list_inventory_recipients(), public.manage_inventory_recipient(jsonb) to authenticated;
