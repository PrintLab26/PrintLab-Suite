-- Never issue a normal login response while an MFA recovery is unfinished but
-- cannot safely bind a recovery-only session (for example provider cleanup).
create or replace function public.bind_mfa_recovery_sign_in(
  p_target_user_id uuid, p_provider_session_id uuid
)
returns table (recovery_case_id uuid, remaining_factor_required boolean)
language plpgsql security definer set search_path = '' as $$
declare active_case_id uuid; requires_remaining boolean; active_state text; revoked_at timestamptz;
begin
  select recovery_case.id, details.remaining_factor_required, recovery_case.recovery_state, details.factor_revoked_at
  into active_case_id, requires_remaining, active_state, revoked_at
  from public.account_recovery_cases recovery_case
  left join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
  where recovery_case.target_user_id = p_target_user_id
    and recovery_case.recovery_kind = 'mfa_recovery'
    and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
  for update of recovery_case;
  if active_case_id is null then return; end if;
  if active_state not in ('pending', 'recovery_only') or revoked_at is null or requires_remaining is null then
    raise exception using errcode = '55000', message = 'PRINTLAB_RECOVERY_UNAVAILABLE';
  end if;
  if not exists (
    select 1 from auth.sessions session
    where session.id = p_provider_session_id and session.user_id = p_target_user_id
      and not exists (select 1 from public.session_revocations r where r.session_id = session.id)
  ) then
    raise exception using errcode = '55000', message = 'PRINTLAB_RECOVERY_UNAVAILABLE';
  end if;
  if active_state = 'pending' and not app_private.transition_recovery_case(active_case_id, 'pending', 'recovery_only', null) then
    raise exception using errcode = '55000', message = 'PRINTLAB_RECOVERY_UNAVAILABLE';
  end if;
  if not app_private.bind_recovery_session(p_provider_session_id, active_case_id) then
    raise exception using errcode = '55000', message = 'PRINTLAB_RECOVERY_UNAVAILABLE';
  end if;
  perform public.append_security_audit_event(
    p_target_user_id, 'named_user', 'mfa_recovery.password_accepted', 'succeeded',
    'recovery_case', active_case_id::text,
    jsonb_build_object('session_purpose', 'recovery_only', 'remaining_factor_required', requires_remaining)
  );
  return query select active_case_id, requires_remaining;
end;
$$;
