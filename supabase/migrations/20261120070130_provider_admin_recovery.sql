-- Development-only migration: do not apply to production. The Critical event
-- environment requires an explicitly reviewed production configuration.
-- The entry point is intentionally held by the database administrator, not
-- exposed through PostgREST or the service role.
insert into public.technical_error_catalog (code, severity, safe_message_en, safe_message_da)
values ('RECOVERY_PROVIDER_CLEANUP_FAILED', 'critical',
  'Account recovery requires administrator repair.',
  'Kontogendannelse kræver reparation af en administrator.')
on conflict (code) do nothing;

create or replace function public.mark_owner_break_glass_provider_cleanup(
  p_recovery_case_id uuid, p_succeeded boolean
) returns boolean language plpgsql security definer set search_path = '' as $$
declare changed boolean;
begin
  if p_succeeded then
    update public.owner_break_glass_details set provider_cleanup_completed_at = now()
      where recovery_case_id = p_recovery_case_id;
    return found;
  end if;
  changed := app_private.transition_recovery_case(p_recovery_case_id, 'pending',
    'provider_cleanup_required', 'provider_operation_failed');
  if changed then
    -- A logging failure must never roll back the access-denial transition.
    begin
      perform public.record_technical_event(
        'development', 'slice-3r-5', 'access', 'provider_cleanup',
        'RECOVERY_PROVIDER_CLEANUP_FAILED', 'failed',
        null, null, null, null, jsonb_build_object('recovery_case_id', p_recovery_case_id));
    exception when others then
      null;
    end;
  end if;
  return changed;
end;
$$;

create or replace function app_private.begin_provider_admin_recovery(
  p_owner_id uuid, p_capability_digest bytea, p_reason_reference text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  case_id uuid;
  expiry timestamptz := now() + interval '30 minutes';
begin
  if p_reason_reference is null or p_reason_reference !~ '^[A-Za-z0-9_-]{8,64}$'
     or p_capability_digest is null or octet_length(p_capability_digest) <> 32
     or not exists (
       select 1 from public.designated_owner_account binding
       join public.user_profiles profile on profile.user_id = binding.owner_user_id
       where binding.owner_user_id = p_owner_id and profile.is_active
     ) then
    raise exception using errcode = '42501', message = 'PRINTLAB_RECOVERY_DENIED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.recovery.user.' || p_owner_id::text, 0)
  );
  if exists (select 1 from public.account_recovery_cases
    where target_user_id = p_owner_id and app_private.recovery_state_is_unfinished(recovery_state)) then
    raise exception using errcode = '42501', message = 'PRINTLAB_RECOVERY_IN_PROGRESS';
  end if;
  -- Expiry limits the capability, not the access-denial case. If the handoff
  -- expires or cleanup fails, trusted repair must retain the denial gate.
  case_id := app_private.create_recovery_case(p_owner_id, 'provider_admin_recovery', 'infinity'::timestamptz, null);
  insert into public.owner_break_glass_details (recovery_case_id) values (case_id);
  update public.break_glass_packs set pack_status = 'invalidated', invalidated_at = now()
    where owner_user_id = p_owner_id and pack_status in ('active', 'pending_confirmation');
  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
    select id, user_id, null, 'break_glass' from auth.sessions where user_id = p_owner_id
    on conflict (session_id) do nothing;
  perform app_private.create_recovery_capability(case_id, p_capability_digest, 'replace_password', expiry);
  perform public.append_security_audit_event(null, 'system', 'provider_admin.recovery_started',
    'succeeded', 'recovery_case', case_id::text, jsonb_build_object('reason_reference', p_reason_reference));
  return case_id;
end;
$$;
revoke all on function app_private.begin_provider_admin_recovery(uuid, bytea, text)
  from public, anon, authenticated, service_role;

create or replace function public.inspect_owner_break_glass_password(p_capability_digest bytea)
returns table (normalized_username text)
language sql security definer set search_path = '' as $$
  select profile.normalized_username
  from public.recovery_capabilities capability
  join public.account_recovery_cases recovery_case on recovery_case.id = capability.recovery_case_id
  join public.owner_break_glass_details details on details.recovery_case_id = recovery_case.id
  join public.user_profiles profile on profile.user_id = recovery_case.target_user_id
  where capability.capability_digest = p_capability_digest
    and capability.capability_purpose = 'replace_password'
    and capability.consumed_at is null and capability.expires_at > now()
    and recovery_case.recovery_kind in ('owner_break_glass', 'provider_admin_recovery')
    and recovery_case.recovery_state = 'pending'
    and details.provider_cleanup_completed_at is not null;
$$;

create or replace function public.claim_owner_break_glass_password(p_capability_digest bytea)
returns table (recovery_case_id uuid, target_user_id uuid, normalized_username text)
language plpgsql security definer set search_path = '' as $$
declare case_id uuid;
begin
  case_id := app_private.consume_recovery_capability(p_capability_digest, 'replace_password');
  if case_id is null then return; end if;
  return query select recovery_case.id, recovery_case.target_user_id, profile.normalized_username
    from public.account_recovery_cases recovery_case
    join public.owner_break_glass_details details on details.recovery_case_id = recovery_case.id
    join public.user_profiles profile on profile.user_id = recovery_case.target_user_id
    where recovery_case.id = case_id
      and recovery_case.recovery_kind in ('owner_break_glass', 'provider_admin_recovery')
      and recovery_case.recovery_state = 'pending'
      and details.provider_cleanup_completed_at is not null;
end;
$$;

create or replace function public.bind_owner_break_glass_sign_in(
  p_target_user_id uuid, p_provider_session_id uuid
) returns table (recovery_case_id uuid)
language plpgsql security definer set search_path = '' as $$
declare case_id uuid; active_state text; cleaned_at timestamptz; password_at timestamptz;
begin
  select recovery_case.id, recovery_case.recovery_state,
    details.provider_cleanup_completed_at, details.password_replaced_at
    into case_id, active_state, cleaned_at, password_at
  from public.account_recovery_cases recovery_case
  join public.owner_break_glass_details details on details.recovery_case_id = recovery_case.id
  where recovery_case.target_user_id = p_target_user_id
    and recovery_case.recovery_kind in ('owner_break_glass', 'provider_admin_recovery')
    and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
  for update of recovery_case;
  if case_id is null then return; end if;
  if active_state <> 'pending' or cleaned_at is null or password_at is null then
    raise exception using errcode = '55000', message = 'PRINTLAB_RECOVERY_UNAVAILABLE';
  end if;
  if not app_private.transition_recovery_case(case_id, 'pending', 'recovery_only', null)
     or not app_private.bind_recovery_session(p_provider_session_id, case_id) then return; end if;
  return query select case_id;
end;
$$;

create or replace function public.owner_break_glass_session_authorized(
  p_target_user_id uuid, p_session_id uuid, p_recovery_case_id uuid
) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    where context.user_id = p_target_user_id and context.session_id = p_session_id
      and context.recovery_case_id = p_recovery_case_id and context.session_purpose = 'recovery_only'
      and recovery_case.recovery_kind in ('owner_break_glass', 'provider_admin_recovery')
      and recovery_case.recovery_state = 'recovery_only'
      and not exists (select 1 from public.session_revocations where session_id = p_session_id)
  );
$$;
