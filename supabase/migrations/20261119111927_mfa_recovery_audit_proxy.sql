-- D-138: only the trusted provider adapter may record sanitized MFA recovery events.
create or replace function public.record_mfa_recovery_attempt(
  p_user_id uuid, p_session_id uuid, p_case_id uuid, p_action text, p_result text
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_action not in ('authorization', 'enrollment', 'verification') or p_result not in ('succeeded', 'failed', 'denied') then
    return false;
  end if;
  if not exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.user_profiles profile on profile.user_id = context.user_id
    join auth.sessions session on session.id = context.session_id and session.user_id = context.user_id
    where context.session_id = p_session_id and context.user_id = p_user_id
      and context.recovery_case_id = p_case_id and context.session_purpose = 'recovery_only'
      and recovery_case.target_user_id = p_user_id and recovery_case.recovery_kind = 'mfa_recovery'
      and recovery_case.recovery_state = 'recovery_only' and profile.is_active
      and not exists (select 1 from public.session_revocations r where r.session_id = context.session_id)
  ) then return false; end if;
  perform public.append_security_audit_event(
    p_user_id, 'named_user', 'mfa_recovery.' || p_action, p_result,
    'recovery_case', p_case_id::text, jsonb_build_object('session_purpose', 'recovery_only')
  );
  return true;
end;
$$;
revoke all on function public.record_mfa_recovery_attempt(uuid, uuid, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.record_mfa_recovery_attempt(uuid, uuid, uuid, text, text) to service_role;
