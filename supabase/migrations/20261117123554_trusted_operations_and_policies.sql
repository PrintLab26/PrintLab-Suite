-- PrintLab Suite Slice 2: trusted write boundaries and immutable evidence.
-- Decisions: D-015 through D-020, D-060 through D-062, D-105, D-109,
-- D-120 through D-124.

create or replace function app_private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger user_profiles_set_updated_at before update on public.user_profiles
for each row execute function app_private.set_updated_at();
create trigger material_products_set_updated_at before update on public.material_products
for each row execute function app_private.set_updated_at();
create trigger substrate_stock_groups_set_updated_at before update on public.substrate_stock_groups
for each row execute function app_private.set_updated_at();
create trigger coating_stock_set_updated_at before update on public.coating_adhesive_stock
for each row execute function app_private.set_updated_at();

create or replace function app_private.reject_evidence_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'PRINTLAB_IMMUTABLE_EVIDENCE';
end;
$$;

create trigger security_audit_events_immutable before update or delete on public.security_audit_events
for each row execute function app_private.reject_evidence_mutation();
create trigger inventory_movements_immutable before update or delete on public.inventory_movements
for each row execute function app_private.reject_evidence_mutation();
create trigger email_delivery_attempts_immutable before update or delete on public.email_delivery_attempts
for each row execute function app_private.reject_evidence_mutation();

create or replace function app_private.assert_product_specialization()
returns trigger language plpgsql set search_path = '' as $$
declare
  expected_kind text := tg_argv[0];
  actual_kind text;
begin
  select product_kind into actual_kind from public.material_products where id = new.product_id;
  if actual_kind is distinct from expected_kind then
    raise exception using errcode = '23514', message = 'PRINTLAB_PRODUCT_KIND_MISMATCH';
  end if;
  return new;
end;
$$;

create trigger substrate_specifications_require_substrate
before insert or update on public.substrate_specifications
for each row execute function app_private.assert_product_specialization('substrate');
create trigger coating_specifications_require_coating
before insert or update on public.coating_adhesive_specifications
for each row execute function app_private.assert_product_specialization('coating_adhesive');

create or replace function public.append_security_audit_event(
  actor_user_id uuid, actor_context text, action_code text, result_code text,
  target_type text, target_reference text default null,
  safe_metadata jsonb default '{}'::jsonb
)
returns bigint language sql security definer set search_path = '' as $$
  insert into public.security_audit_events (
    actor_user_id, actor_context, action_code, result_code,
    target_type, target_reference, safe_metadata
  ) values (
    actor_user_id, actor_context, action_code, result_code,
    target_type, target_reference, coalesce(safe_metadata, '{}'::jsonb)
  ) returning id;
$$;

create or replace function public.record_technical_event(
  environment text, build_version text, module_name text, operation_name text,
  error_code text, result_code text, actor_user_id uuid default null,
  session_reference text default null, device_reference text default null,
  browser_summary text default null, safe_context jsonb default '{}'::jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  trusted_severity text;
  created_reference uuid;
begin
  select catalog.severity into trusted_severity
  from public.technical_error_catalog catalog where catalog.code = error_code;
  if trusted_severity is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_UNKNOWN_ERROR_CODE';
  end if;
  insert into public.technical_events (
    environment, build_version, module_name, operation_name, error_code,
    severity, result_code, actor_user_id, session_reference, device_reference,
    browser_summary, safe_context
  ) values (
    environment, build_version, module_name, operation_name, error_code,
    trusted_severity, result_code, actor_user_id, session_reference,
    device_reference, browser_summary, coalesce(safe_context, '{}'::jsonb)
  ) returning reference_id into created_reference;
  return created_reference;
end;
$$;

create or replace function public.enqueue_email(
  deterministic_key text, event_type text, recipient_addresses text[],
  template_key text, safe_payload jsonb default '{}'::jsonb,
  available_at timestamptz default now()
)
returns bigint language sql security definer set search_path = '' as $$
  insert into public.email_outbox (
    deterministic_key, event_type, recipient_addresses,
    template_key, safe_payload, available_at
  ) values (
    deterministic_key, event_type, recipient_addresses,
    template_key, coalesce(safe_payload, '{}'::jsonb), available_at
  )
  on conflict (deterministic_key) do update
    set deterministic_key = excluded.deterministic_key
  returning id;
$$;

create or replace function public.cleanup_technical_events()
returns table (
  expired_removed integer, noncritical_removed integer,
  hard_cap_removed integer, remaining_count integer
)
language plpgsql security definer set search_path = '' as $$
declare
  expired_count integer := 0;
  noncritical_count integer := 0;
  hard_cap_count integer := 0;
  current_count integer := 0;
begin
  delete from public.technical_events where occurred_at < now() - interval '90 days';
  get diagnostics expired_count = row_count;
  select count(*) into current_count from public.technical_events;
  if current_count > 10000 then
    with removable as (
      select id from public.technical_events where severity <> 'critical'
      order by occurred_at, id limit (current_count - 10000)
    )
    delete from public.technical_events event using removable where event.id = removable.id;
    get diagnostics noncritical_count = row_count;
  end if;
  select count(*) into current_count from public.technical_events;
  if current_count > 10000 then
    with removable as (
      select id from public.technical_events order by occurred_at, id
      limit (current_count - 10000)
    )
    delete from public.technical_events event using removable where event.id = removable.id;
    get diagnostics hard_cap_count = row_count;
  end if;
  select count(*) into current_count from public.technical_events;
  insert into public.technical_event_cleanup_runs (
    expired_removed, noncritical_removed, hard_cap_removed, remaining_count
  ) values (expired_count, noncritical_count, hard_cap_count, current_count);
  return query select expired_count, noncritical_count, hard_cap_count, current_count;
end;
$$;

revoke all on function public.append_security_audit_event(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.record_technical_event(text, text, text, text, text, text, uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.enqueue_email(text, text, text[], text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.cleanup_technical_events() from public, anon, authenticated;
grant execute on function public.append_security_audit_event(uuid, text, text, text, text, text, jsonb) to service_role;
grant execute on function public.record_technical_event(text, text, text, text, text, text, uuid, text, text, text, jsonb) to service_role;
grant execute on function public.enqueue_email(text, text, text[], text, jsonb, timestamptz) to service_role;
grant execute on function public.cleanup_technical_events() to service_role;

revoke all on all sequences in schema public from anon, authenticated;
