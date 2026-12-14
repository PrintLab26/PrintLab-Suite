-- Slice 3R-4: fixed-owner break-glass pack and access-deny-first recovery.
-- D-131 through D-136. Only digests and non-secret references are durable.

create table public.break_glass_attempt_windows (
  source_digest bytea not null,
  window_kind text not null check (window_kind in ('source_15m', 'global_1h')),
  window_started_at timestamptz not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  expires_at timestamptz not null,
  primary key (source_digest, window_kind, window_started_at),
  check (octet_length(source_digest) between 32 and 64),
  check (expires_at > window_started_at)
);

comment on table public.break_glass_attempt_windows is
  'Expiring keyed source/global failure counters. Never contains IP addresses, usernames, keys, or fingerprints.';

create table public.owner_break_glass_details (
  recovery_case_id uuid primary key references public.account_recovery_cases(id) on delete restrict,
  password_replaced_at timestamptz,
  replacement_factor_id uuid,
  replacement_pack_id uuid references public.break_glass_packs(id) on delete restrict,
  provider_cleanup_completed_at timestamptz
);

create index owner_break_glass_details_replacement_pack_idx
  on public.owner_break_glass_details (replacement_pack_id);

alter table public.break_glass_attempt_windows enable row level security;
alter table public.break_glass_attempt_windows force row level security;
alter table public.owner_break_glass_details enable row level security;
alter table public.owner_break_glass_details force row level security;
create policy break_glass_attempt_windows_deny_all on public.break_glass_attempt_windows
  as restrictive for all to authenticated using (false) with check (false);
create policy owner_break_glass_details_deny_all on public.owner_break_glass_details
  as restrictive for all to authenticated using (false) with check (false);
revoke all on public.break_glass_attempt_windows, public.owner_break_glass_details
  from public, anon, authenticated, service_role;

create or replace function public.stage_owner_break_glass_pack(
  p_owner_user_id uuid, p_owner_session_id uuid, p_pack_identifier text, p_verifier_digest bytea
) returns uuid language plpgsql security definer set search_path = '' as $$
declare staged_id uuid;
begin
  if not app_private.trusted_manager_session(p_owner_user_id, p_owner_session_id)
     or not exists (select 1 from public.designated_owner_account where owner_user_id = p_owner_user_id) then
    raise exception using errcode = '42501', message = 'PRINTLAB_BREAK_GLASS_DENIED';
  end if;
  staged_id := app_private.stage_break_glass_pack(p_owner_user_id, p_pack_identifier, p_verifier_digest);
  perform public.append_security_audit_event(p_owner_user_id, 'named_user',
    'break_glass.pack_generated', 'succeeded', 'break_glass_pack', p_pack_identifier,
    jsonb_build_object('pack_id', staged_id));
  return staged_id;
end;
$$;

create or replace function public.confirm_owner_break_glass_pack(
  p_owner_user_id uuid, p_owner_session_id uuid, p_pack_id uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
declare activated boolean; identifier text;
begin
  if not app_private.trusted_manager_session(p_owner_user_id, p_owner_session_id)
     or not exists (select 1 from public.designated_owner_account where owner_user_id = p_owner_user_id) then
    return false;
  end if;
  select pack_identifier into identifier from public.break_glass_packs
    where id = p_pack_id and owner_user_id = p_owner_user_id and pack_status = 'pending_confirmation';
  if identifier is null then return false; end if;
  activated := app_private.activate_break_glass_pack(p_pack_id);
  if activated then
    perform public.append_security_audit_event(p_owner_user_id, 'named_user',
      'break_glass.pack_activated', 'succeeded', 'break_glass_pack', identifier, '{}'::jsonb);
  end if;
  return activated;
end;
$$;

create or replace function public.get_owner_break_glass_status(
  p_owner_user_id uuid, p_owner_session_id uuid
) returns table (pack_identifier text, pack_status text)
language sql security definer set search_path = '' as $$
  select pack.pack_identifier, pack.pack_status
  from public.break_glass_packs pack
  where pack.owner_user_id = p_owner_user_id and pack.pack_status = 'active'
    and app_private.trusted_manager_session(p_owner_user_id, p_owner_session_id)
    and exists (select 1 from public.designated_owner_account where owner_user_id = p_owner_user_id);
$$;

create or replace function public.begin_owner_break_glass(
  p_normalized_username text,
  p_pack_identifier text,
  p_verifier_digest bytea,
  p_source_digest bytea,
  p_capability_digest bytea
) returns table (recovery_case_id uuid, target_user_id uuid, capability_expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid; consumed_owner uuid; created_case uuid; capability_expiry timestamptz := now() + interval '30 minutes';
  source_bucket timestamptz := date_trunc('minute', now()) - make_interval(mins => extract(minute from now())::int % 15);
  global_bucket timestamptz := date_trunc('hour', now()); source_count integer; global_count integer;
begin
  delete from public.break_glass_attempt_windows where expires_at <= now();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('printlab.break-glass.public', 0));
  select coalesce(max(failed_attempts), 0) into source_count from public.break_glass_attempt_windows
    where source_digest = p_source_digest and window_kind = 'source_15m' and expires_at > now();
  select coalesce(max(failed_attempts), 0) into global_count from public.break_glass_attempt_windows
    where window_kind = 'global_1h' and expires_at > now();
  if source_count >= 10 or global_count >= 60 then return; end if;

  select binding.owner_user_id into owner_id from public.designated_owner_account binding
  join public.user_profiles profile on profile.user_id = binding.owner_user_id
  where profile.normalized_username = p_normalized_username and profile.is_active;
  if owner_id is not null then
    consumed_owner := app_private.consume_break_glass_pack(p_pack_identifier, p_verifier_digest);
  end if;
  if consumed_owner is null or consumed_owner <> owner_id then
    insert into public.break_glass_attempt_windows values
      (p_source_digest, 'source_15m', source_bucket, 1, source_bucket + interval '15 minutes')
      on conflict (source_digest, window_kind, window_started_at) do update
        set failed_attempts = public.break_glass_attempt_windows.failed_attempts + 1;
    insert into public.break_glass_attempt_windows values
      (extensions.digest('global', 'sha256'), 'global_1h', global_bucket, 1, global_bucket + interval '1 hour')
      on conflict (source_digest, window_kind, window_started_at) do update
        set failed_attempts = public.break_glass_attempt_windows.failed_attempts + 1;
    perform public.append_security_audit_event(null, 'attempted_account', 'break_glass.use', 'failed',
      'username', p_normalized_username, jsonb_build_object('reason', 'generic_failure'));
    return;
  end if;

  created_case := app_private.create_recovery_case(owner_id, 'owner_break_glass', capability_expiry, null);
  insert into public.owner_break_glass_details (recovery_case_id) values (created_case);
  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
    select id, user_id, null, 'break_glass' from auth.sessions where user_id = owner_id
    on conflict (session_id) do nothing;
  perform app_private.create_recovery_capability(created_case, p_capability_digest,
    'replace_password', capability_expiry);
  perform public.append_security_audit_event(null, 'system', 'break_glass.use', 'succeeded',
    'recovery_case', created_case::text, jsonb_build_object('pack_identifier', p_pack_identifier));
  return query select created_case, owner_id, capability_expiry;
end;
$$;

create or replace function public.mark_owner_break_glass_provider_cleanup(
  p_recovery_case_id uuid, p_succeeded boolean
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_succeeded then
    update public.owner_break_glass_details set provider_cleanup_completed_at = now()
      where recovery_case_id = p_recovery_case_id;
    return found;
  end if;
  return app_private.transition_recovery_case(p_recovery_case_id, 'pending',
    'provider_cleanup_required', 'provider_operation_failed');
end;
$$;

create or replace function public.claim_owner_break_glass_password(
  p_capability_digest bytea
) returns table (recovery_case_id uuid, target_user_id uuid, normalized_username text)
language plpgsql security definer set search_path = '' as $$
declare case_id uuid;
begin
  case_id := app_private.consume_recovery_capability(p_capability_digest, 'replace_password');
  if case_id is null then return; end if;
  return query
    select recovery_case.id, recovery_case.target_user_id, profile.normalized_username
    from public.account_recovery_cases recovery_case
    join public.owner_break_glass_details details on details.recovery_case_id = recovery_case.id
    join public.user_profiles profile on profile.user_id = recovery_case.target_user_id
    where recovery_case.id = case_id and recovery_case.recovery_kind = 'owner_break_glass'
      and recovery_case.recovery_state = 'pending'
      and details.provider_cleanup_completed_at is not null;
end;
$$;

create or replace function public.inspect_owner_break_glass_password(
  p_capability_digest bytea
) returns table (normalized_username text)
language sql security definer set search_path = '' as $$
  select profile.normalized_username
  from public.recovery_capabilities capability
  join public.account_recovery_cases recovery_case on recovery_case.id = capability.recovery_case_id
  join public.owner_break_glass_details details on details.recovery_case_id = recovery_case.id
  join public.user_profiles profile on profile.user_id = recovery_case.target_user_id
  where capability.capability_digest = p_capability_digest
    and capability.capability_purpose = 'replace_password'
    and capability.consumed_at is null and capability.expires_at > now()
    and recovery_case.recovery_kind = 'owner_break_glass' and recovery_case.recovery_state = 'pending'
    and details.provider_cleanup_completed_at is not null;
$$;

create or replace function public.mark_owner_break_glass_password_replaced(
  p_recovery_case_id uuid, p_target_user_id uuid, p_succeeded boolean
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not p_succeeded then
    return app_private.transition_recovery_case(p_recovery_case_id, 'pending',
      'provider_cleanup_required', 'provider_operation_failed');
  end if;
  update public.owner_break_glass_details set password_replaced_at = now()
    where recovery_case_id = p_recovery_case_id;
  if not found then return false; end if;
  perform public.append_security_audit_event(p_target_user_id, 'named_user',
    'break_glass.password_replaced', 'succeeded', 'recovery_case', p_recovery_case_id::text, '{}'::jsonb);
  return true;
end;
$$;

create or replace function public.bind_owner_break_glass_sign_in(
  p_target_user_id uuid, p_provider_session_id uuid
) returns table (recovery_case_id uuid)
language plpgsql security definer set search_path = '' as $$
declare case_id uuid;
begin
  select recovery_case.id into case_id
  from public.account_recovery_cases recovery_case
  join public.owner_break_glass_details details on details.recovery_case_id = recovery_case.id
  where recovery_case.target_user_id = p_target_user_id
    and recovery_case.recovery_kind = 'owner_break_glass'
    and recovery_case.recovery_state = 'pending'
    and details.password_replaced_at is not null
    and details.provider_cleanup_completed_at is not null
  for update of recovery_case;
  if case_id is null then return; end if;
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
      and recovery_case.recovery_kind = 'owner_break_glass'
      and recovery_case.recovery_state = 'recovery_only'
      and not exists (select 1 from public.session_revocations where session_id = p_session_id)
  );
$$;

create or replace function public.complete_owner_break_glass(
  p_target_user_id uuid, p_session_id uuid, p_recovery_case_id uuid,
  p_replacement_factor_id uuid, p_replacement_pack_id uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  if not public.owner_break_glass_session_authorized(p_target_user_id, p_session_id, p_recovery_case_id)
     or not exists (
       select 1 from auth.sessions session join auth.mfa_factors factor on factor.id = session.factor_id
       join public.account_recovery_cases recovery_case on recovery_case.id = p_recovery_case_id
       where session.id = p_session_id and session.user_id = p_target_user_id and session.aal = 'aal2'
         and factor.id = p_replacement_factor_id and factor.user_id = p_target_user_id
         and factor.factor_type = 'totp' and factor.status = 'verified'
         and factor.created_at > recovery_case.created_at
     ) or not exists (
       select 1 from public.break_glass_packs pack where pack.id = p_replacement_pack_id
         and pack.owner_user_id = p_target_user_id and pack.pack_status = 'active'
     ) then return false; end if;
  update public.owner_break_glass_details set replacement_factor_id = p_replacement_factor_id,
    replacement_pack_id = p_replacement_pack_id where recovery_case_id = p_recovery_case_id;
  transitioned := app_private.transition_recovery_case(p_recovery_case_id, 'recovery_only', 'completed', 'completed');
  if transitioned then
    insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
      values (p_session_id, p_target_user_id, null, 'break_glass') on conflict do nothing;
    perform public.append_security_audit_event(p_target_user_id, 'named_user',
      'break_glass.completed', 'succeeded', 'recovery_case', p_recovery_case_id::text,
      jsonb_build_object('fresh_sign_in_required', true));
  end if;
  return transitioned;
end;
$$;

create or replace function public.stage_owner_replacement_pack(
  p_target_user_id uuid, p_session_id uuid, p_recovery_case_id uuid,
  p_pack_identifier text, p_verifier_digest bytea
) returns uuid language plpgsql security definer set search_path = '' as $$
declare pack_id uuid;
begin
  if not public.owner_break_glass_session_authorized(p_target_user_id, p_session_id, p_recovery_case_id) then
    raise exception using errcode = '42501', message = 'PRINTLAB_BREAK_GLASS_DENIED';
  end if;
  pack_id := app_private.stage_break_glass_pack(p_target_user_id, p_pack_identifier, p_verifier_digest);
  update public.owner_break_glass_details set replacement_pack_id = pack_id where recovery_case_id = p_recovery_case_id;
  perform public.append_security_audit_event(p_target_user_id, 'named_user',
    'break_glass.replacement_generated', 'succeeded', 'break_glass_pack', p_pack_identifier,
    jsonb_build_object('recovery_case_id', p_recovery_case_id));
  return pack_id;
end;
$$;

create or replace function public.confirm_owner_replacement_pack(
  p_target_user_id uuid, p_session_id uuid, p_recovery_case_id uuid,
  p_pack_id uuid, p_replacement_factor_id uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
declare completed boolean;
begin
  if not public.owner_break_glass_session_authorized(p_target_user_id, p_session_id, p_recovery_case_id)
     or not exists (select 1 from public.owner_break_glass_details
       where recovery_case_id = p_recovery_case_id and replacement_pack_id = p_pack_id)
     or not app_private.activate_break_glass_pack(p_pack_id) then return false; end if;
  completed := public.complete_owner_break_glass(p_target_user_id, p_session_id,
    p_recovery_case_id, p_replacement_factor_id, p_pack_id);
  if not completed then
    raise exception using errcode = '42501', message = 'PRINTLAB_BREAK_GLASS_COMPLETION_DENIED';
  end if;
  return true;
end;
$$;

revoke all on function public.stage_owner_break_glass_pack(uuid, uuid, text, bytea) from public, anon, authenticated, service_role;
revoke all on function public.confirm_owner_break_glass_pack(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.get_owner_break_glass_status(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.begin_owner_break_glass(text, text, bytea, bytea, bytea) from public, anon, authenticated, service_role;
revoke all on function public.mark_owner_break_glass_provider_cleanup(uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.claim_owner_break_glass_password(bytea) from public, anon, authenticated, service_role;
revoke all on function public.inspect_owner_break_glass_password(bytea) from public, anon, authenticated, service_role;
revoke all on function public.mark_owner_break_glass_password_replaced(uuid, uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.bind_owner_break_glass_sign_in(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.owner_break_glass_session_authorized(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.complete_owner_break_glass(uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.stage_owner_replacement_pack(uuid, uuid, uuid, text, bytea) from public, anon, authenticated, service_role;
revoke all on function public.confirm_owner_replacement_pack(uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function public.stage_owner_break_glass_pack(uuid, uuid, text, bytea) to service_role;
grant execute on function public.confirm_owner_break_glass_pack(uuid, uuid, uuid) to service_role;
grant execute on function public.get_owner_break_glass_status(uuid, uuid) to service_role;
grant execute on function public.begin_owner_break_glass(text, text, bytea, bytea, bytea) to service_role;
grant execute on function public.mark_owner_break_glass_provider_cleanup(uuid, boolean) to service_role;
grant execute on function public.claim_owner_break_glass_password(bytea) to service_role;
grant execute on function public.inspect_owner_break_glass_password(bytea) to service_role;
grant execute on function public.mark_owner_break_glass_password_replaced(uuid, uuid, boolean) to service_role;
grant execute on function public.bind_owner_break_glass_sign_in(uuid, uuid) to service_role;
grant execute on function public.owner_break_glass_session_authorized(uuid, uuid, uuid) to service_role;
grant execute on function public.complete_owner_break_glass(uuid, uuid, uuid, uuid, uuid) to service_role;
grant execute on function public.stage_owner_replacement_pack(uuid, uuid, uuid, text, bytea) to service_role;
grant execute on function public.confirm_owner_replacement_pack(uuid, uuid, uuid, uuid, uuid) to service_role;
