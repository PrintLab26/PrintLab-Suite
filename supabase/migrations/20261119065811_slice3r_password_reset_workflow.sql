-- PrintLab Suite Slice 3R-2: owner-managed password-reset workflow.
-- Decisions: D-128, D-129, D-135 and the approved 30-minute recovery window.
--
-- Readable temporary passwords and recovery capabilities exist only in Edge
-- Function memory and their one-time HTTP responses. PostgreSQL stores only
-- the recovery case and SHA-256 capability digest.

create or replace function app_private.trusted_manager_session(
  p_actor_user_id uuid,
  p_actor_session_id uuid
)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_profiles profile
    join auth.sessions auth_session on auth_session.user_id = profile.user_id
    join public.session_access_contexts context
      on context.session_id = auth_session.id and context.user_id = profile.user_id
    join public.user_permissions permission on permission.user_id = profile.user_id
    where profile.user_id = p_actor_user_id
      and profile.is_active
      and auth_session.id = p_actor_session_id
      and auth_session.aal = 'aal2'
      and context.session_purpose = 'ordinary'
      and permission.permission_code = 'users.manage'
      and not exists (
        select 1 from public.session_revocations revocation
        where revocation.session_id = auth_session.id
      )
  );
$$;

create or replace function public.begin_password_reset(
  p_actor_user_id uuid,
  p_actor_session_id uuid,
  p_target_user_id uuid,
  p_verification_method text
)
returns table (recovery_case_id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  created_case_id uuid;
  reset_expires_at timestamptz := now() + interval '24 hours';
  revoked_count integer;
begin
  if not app_private.trusted_manager_session(p_actor_user_id, p_actor_session_id) then
    raise exception using errcode = '42501', message = 'PRINTLAB_RECOVERY_NOT_AUTHORIZED';
  end if;
  if p_verification_method not in ('in_person', 'known_phone') then
    raise exception using errcode = '22023', message = 'PRINTLAB_VERIFICATION_METHOD_INVALID';
  end if;
  if not exists (
    select 1 from public.user_profiles profile
    where profile.user_id = p_target_user_id and profile.is_active
  ) then
    raise exception using errcode = '22023', message = 'PRINTLAB_RECOVERY_TARGET_INVALID';
  end if;

  created_case_id := app_private.create_recovery_case(
    p_target_user_id, 'password_reset', reset_expires_at, p_actor_user_id
  );

  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
  select auth_session.id, auth_session.user_id, p_actor_user_id, 'password_reset'
  from auth.sessions auth_session
  where auth_session.user_id = p_target_user_id
  on conflict (session_id) do nothing;
  get diagnostics revoked_count = row_count;

  perform public.append_security_audit_event(
    p_actor_user_id, 'named_user', 'password_reset.started', 'succeeded',
    'user', p_target_user_id::text,
    jsonb_build_object(
      'verification_method', p_verification_method,
      'suite_sessions_revoked', revoked_count,
      'recovery_case_id', created_case_id
    )
  );
  return query select created_case_id, reset_expires_at;
end;
$$;

create or replace function public.mark_password_reset_provider_cleanup(
  p_recovery_case_id uuid,
  p_actor_user_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  transitioned := app_private.transition_recovery_case(
    p_recovery_case_id, 'pending', 'provider_cleanup_required', 'provider_operation_failed'
  );
  if transitioned then
    perform public.append_security_audit_event(
      p_actor_user_id, 'named_user', 'password_reset.provider_update', 'failed',
      'recovery_case', p_recovery_case_id::text,
      jsonb_build_object('safe_reference', p_recovery_case_id)
    );
  end if;
  return transitioned;
end;
$$;

create or replace function public.redeem_password_reset(
  p_target_user_id uuid,
  p_provider_session_id uuid,
  p_capability_digest bytea
)
returns table (recovery_case_id uuid, capability_expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  active_case public.account_recovery_cases%rowtype;
  recovery_expires_at timestamptz;
begin
  select recovery_case.* into active_case
  from public.account_recovery_cases recovery_case
  where recovery_case.target_user_id = p_target_user_id
    and recovery_case.recovery_kind = 'password_reset'
    and recovery_case.recovery_state = 'pending'
  for update;

  if active_case.id is null or active_case.expires_at <= now() then
    if active_case.id is not null then
      perform app_private.transition_recovery_case(
        active_case.id, 'pending', 'expired', 'expired'
      );
    end if;
    return;
  end if;
  if not exists (
    select 1 from auth.sessions auth_session
    where auth_session.id = p_provider_session_id
      and auth_session.user_id = p_target_user_id
  ) then
    return;
  end if;
  if not app_private.transition_recovery_case(
    active_case.id, 'pending', 'recovery_only', null
  ) then
    return;
  end if;

  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
  values (p_provider_session_id, p_target_user_id, active_case.initiated_by, 'password_reset')
  on conflict (session_id) do nothing;

  recovery_expires_at := least(active_case.expires_at, now() + interval '30 minutes');
  perform app_private.create_recovery_capability(
    active_case.id, p_capability_digest, 'replace_password', recovery_expires_at
  );
  perform public.append_security_audit_event(
    p_target_user_id, 'named_user', 'password_reset.temporary_password_used', 'succeeded',
    'recovery_case', active_case.id::text,
    jsonb_build_object('session_purpose', 'recovery_only', 'capability_minutes', 30)
  );
  return query select active_case.id, recovery_expires_at;
end;
$$;

create or replace function public.get_password_recovery_context(p_capability_digest bytea)
returns table (
  recovery_case_id uuid,
  target_user_id uuid,
  username text,
  display_name text,
  contact_email text
)
language sql stable security definer set search_path = '' as $$
  select recovery_case.id, profile.user_id, profile.username,
         profile.display_name, profile.contact_email
  from public.recovery_capabilities capability
  join public.account_recovery_cases recovery_case
    on recovery_case.id = capability.recovery_case_id
  join public.user_profiles profile on profile.user_id = recovery_case.target_user_id
  where capability.capability_digest = p_capability_digest
    and capability.capability_purpose = 'replace_password'
    and capability.consumed_at is null
    and capability.expires_at > now()
    and recovery_case.recovery_kind = 'password_reset'
    and recovery_case.recovery_state = 'recovery_only'
    and recovery_case.expires_at > now()
    and profile.is_active;
$$;

create or replace function public.password_reset_blocks_ordinary_sign_in(p_target_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select recovery_case.recovery_state <> 'completed'
    from public.account_recovery_cases recovery_case
    where recovery_case.target_user_id = p_target_user_id
      and recovery_case.recovery_kind = 'password_reset'
    order by recovery_case.created_at desc, recovery_case.id desc
    limit 1
  ), false);
$$;

create or replace function public.claim_password_replacement(p_capability_digest bytea)
returns table (recovery_case_id uuid, target_user_id uuid)
language plpgsql security definer set search_path = '' as $$
declare claimed_case_id uuid;
begin
  claimed_case_id := app_private.consume_recovery_capability(
    p_capability_digest, 'replace_password'
  );
  if claimed_case_id is null then return; end if;
  return query
  select recovery_case.id, recovery_case.target_user_id
  from public.account_recovery_cases recovery_case
  where recovery_case.id = claimed_case_id
    and recovery_case.recovery_kind = 'password_reset'
    and recovery_case.recovery_state = 'recovery_only';
end;
$$;

create or replace function public.complete_password_replacement(
  p_recovery_case_id uuid,
  p_target_user_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  if not exists (
    select 1 from public.account_recovery_cases recovery_case
    where recovery_case.id = p_recovery_case_id
      and recovery_case.target_user_id = p_target_user_id
      and recovery_case.recovery_kind = 'password_reset'
  ) then return false; end if;
  transitioned := app_private.transition_recovery_case(
    p_recovery_case_id, 'recovery_only', 'completed', 'completed'
  );
  if transitioned then
    perform public.append_security_audit_event(
      p_target_user_id, 'named_user', 'password_reset.completed', 'succeeded',
      'recovery_case', p_recovery_case_id::text,
      jsonb_build_object('session_purpose', 'recovery_only', 'fresh_sign_in_required', true)
    );
  end if;
  return transitioned;
end;
$$;

create or replace function public.fail_password_replacement(
  p_recovery_case_id uuid,
  p_target_user_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  if not exists (
    select 1 from public.account_recovery_cases recovery_case
    where recovery_case.id = p_recovery_case_id
      and recovery_case.target_user_id = p_target_user_id
      and recovery_case.recovery_kind = 'password_reset'
  ) then return false; end if;
  transitioned := app_private.transition_recovery_case(
    p_recovery_case_id, 'recovery_only', 'provider_cleanup_required', 'provider_operation_failed'
  );
  if transitioned then
    perform public.append_security_audit_event(
      p_target_user_id, 'named_user', 'password_reset.replacement_update', 'failed',
      'recovery_case', p_recovery_case_id::text,
      jsonb_build_object('session_purpose', 'recovery_only', 'safe_reference', p_recovery_case_id)
    );
  end if;
  return transitioned;
end;
$$;

revoke all on function app_private.trusted_manager_session(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.begin_password_reset(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.mark_password_reset_provider_cleanup(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.redeem_password_reset(uuid, uuid, bytea) from public, anon, authenticated, service_role;
revoke all on function public.get_password_recovery_context(bytea) from public, anon, authenticated, service_role;
revoke all on function public.password_reset_blocks_ordinary_sign_in(uuid) from public, anon, authenticated, service_role;
revoke all on function public.claim_password_replacement(bytea) from public, anon, authenticated, service_role;
revoke all on function public.complete_password_replacement(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.fail_password_replacement(uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function public.begin_password_reset(uuid, uuid, uuid, text) to service_role;
grant execute on function public.mark_password_reset_provider_cleanup(uuid, uuid) to service_role;
grant execute on function public.redeem_password_reset(uuid, uuid, bytea) to service_role;
grant execute on function public.get_password_recovery_context(bytea) to service_role;
grant execute on function public.password_reset_blocks_ordinary_sign_in(uuid) to service_role;
grant execute on function public.claim_password_replacement(bytea) to service_role;
grant execute on function public.complete_password_replacement(uuid, uuid) to service_role;
grant execute on function public.fail_password_replacement(uuid, uuid) to service_role;
