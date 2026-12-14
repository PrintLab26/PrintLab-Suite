-- D-137: serialize the database decision across provider factor removal.
create or replace function public.begin_mfa_recovery(
  p_actor_user_id uuid, p_actor_session_id uuid, p_target_user_id uuid,
  p_lost_factor_id uuid, p_remaining_factor_required boolean, p_verification_method text
)
returns table (recovery_case_id uuid)
language plpgsql security definer set search_path = '' as $$
declare created_case_id uuid; revoked_count integer;
begin
  if not app_private.trusted_manager_session(p_actor_user_id, p_actor_session_id) then
    raise exception using errcode = '42501', message = 'PRINTLAB_RECOVERY_NOT_AUTHORIZED';
  end if;
  if p_verification_method not in ('in_person', 'known_phone') then
    raise exception using errcode = '22023', message = 'PRINTLAB_VERIFICATION_METHOD_INVALID';
  end if;
  if not exists (select 1 from public.user_profiles where user_id = p_target_user_id and is_active) then
    raise exception using errcode = '22023', message = 'PRINTLAB_RECOVERY_TARGET_INVALID';
  end if;
  if not exists (select 1 from public.designated_owner_account) then
    raise exception using errcode = '42501', message = 'PRINTLAB_OWNER_BINDING_REQUIRED';
  end if;
  if not p_remaining_factor_required and exists (
    select 1 from public.designated_owner_account where owner_user_id = p_target_user_id
  ) then
    raise exception using errcode = '42501', message = 'PRINTLAB_OWNER_BREAK_GLASS_REQUIRED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.recovery.user.' || p_target_user_id::text, 0)
  );
  if exists (
    select 1 from public.account_recovery_cases recovery_case
    join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
    where recovery_case.target_user_id = p_target_user_id
      and recovery_case.recovery_kind = 'mfa_recovery'
      and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
      and (details.factor_revoked_at is null or details.lost_factor_id = p_lost_factor_id
        or recovery_case.recovery_state = 'provider_cleanup_required')
  ) then
    raise exception using errcode = '55000', message = 'PRINTLAB_MFA_RECOVERY_IN_PROGRESS';
  end if;
  created_case_id := app_private.create_recovery_case(p_target_user_id, 'mfa_recovery', null, p_actor_user_id);
  insert into public.mfa_recovery_details (recovery_case_id, lost_factor_id, remaining_factor_required)
  values (created_case_id, p_lost_factor_id, p_remaining_factor_required);
  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
  select id, user_id, p_actor_user_id, 'mfa_reset' from auth.sessions
  where user_id = p_target_user_id on conflict (session_id) do nothing;
  get diagnostics revoked_count = row_count;
  perform public.append_security_audit_event(
    p_actor_user_id, 'named_user', 'mfa_recovery.started', 'succeeded', 'user', p_target_user_id::text,
    jsonb_build_object('verification_method', p_verification_method, 'suite_sessions_revoked', revoked_count,
      'recovery_case_id', created_case_id, 'remaining_factor_required', p_remaining_factor_required)
  );
  return query select created_case_id;
end;
$$;
