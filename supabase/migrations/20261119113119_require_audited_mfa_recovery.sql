-- Record provider-verified factor references so completion cannot bypass the
-- trusted audit path. References are non-secret; codes and tokens are excluded.
create table public.mfa_recovery_audit_evidence (
  recovery_case_id uuid not null references public.account_recovery_cases(id) on delete restrict,
  session_id uuid not null,
  factor_id uuid not null,
  event_type text not null check (event_type in ('enrollment', 'verification')),
  recorded_at timestamptz not null default now(),
  primary key (recovery_case_id, session_id, factor_id, event_type)
);
alter table public.mfa_recovery_audit_evidence enable row level security;
alter table public.mfa_recovery_audit_evidence force row level security;
revoke all on public.mfa_recovery_audit_evidence from public, anon, authenticated, service_role;

create or replace function public.record_mfa_recovery_factor_evidence(
  p_user_id uuid, p_session_id uuid, p_case_id uuid, p_factor_id uuid, p_event_type text
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_event_type not in ('enrollment', 'verification') then return false; end if;
  if not exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.user_profiles profile on profile.user_id = context.user_id
    join auth.sessions session on session.id = context.session_id and session.user_id = context.user_id
    join auth.mfa_factors factor on factor.id = p_factor_id and factor.user_id = context.user_id
    where context.session_id = p_session_id and context.user_id = p_user_id
      and context.recovery_case_id = p_case_id and context.session_purpose = 'recovery_only'
      and recovery_case.target_user_id = p_user_id and recovery_case.recovery_kind = 'mfa_recovery'
      and recovery_case.recovery_state = 'recovery_only' and profile.is_active
      and factor.factor_type = 'totp'
      and (p_event_type <> 'verification' or (factor.status = 'verified' and session.factor_id = factor.id and session.aal = 'aal2'))
      and not exists (select 1 from public.session_revocations revocation where revocation.session_id = context.session_id)
  ) then return false; end if;
  insert into public.mfa_recovery_audit_evidence (recovery_case_id, session_id, factor_id, event_type)
  values (p_case_id, p_session_id, p_factor_id, p_event_type) on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.record_mfa_recovery_factor_evidence(uuid,uuid,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.record_mfa_recovery_factor_evidence(uuid,uuid,uuid,uuid,text) to service_role;

create or replace function public.confirm_mfa_remaining_factor(p_target_user_id uuid, p_provider_session_id uuid, p_recovery_case_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
    join auth.sessions session on session.id = context.session_id
    join auth.mfa_factors factor on factor.id = session.factor_id and factor.user_id = context.user_id
    join public.user_profiles profile on profile.user_id = context.user_id and profile.is_active
    join public.mfa_recovery_audit_evidence evidence on evidence.recovery_case_id = recovery_case.id
      and evidence.session_id = session.id and evidence.factor_id = factor.id and evidence.event_type = 'verification'
    where context.session_id = p_provider_session_id and context.user_id = p_target_user_id
      and context.session_purpose = 'recovery_only' and recovery_case.id = p_recovery_case_id
      and recovery_case.target_user_id = p_target_user_id and recovery_case.recovery_state = 'recovery_only'
      and details.remaining_factor_required and session.aal = 'aal2' and factor.status = 'verified'
      and factor.factor_type = 'totp' and factor.id <> details.lost_factor_id and factor.created_at < recovery_case.created_at
      and not exists (select 1 from public.session_revocations revocation where revocation.session_id = context.session_id)
  ) then return false; end if;
  update public.mfa_recovery_details set remaining_factor_confirmed_at = now(), remaining_factor_session_id = p_provider_session_id
  where recovery_case_id = p_recovery_case_id and remaining_factor_required;
  perform public.append_security_audit_event(p_target_user_id, 'named_user', 'mfa_recovery.remaining_factor_verified', 'succeeded', 'recovery_case', p_recovery_case_id::text, '{}'::jsonb);
  return true;
end;
$$;

create or replace function public.complete_mfa_recovery(p_target_user_id uuid, p_provider_session_id uuid, p_recovery_case_id uuid, p_replacement_factor_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  if not exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
    join auth.sessions session on session.id = context.session_id
    join auth.mfa_factors factor on factor.id = session.factor_id and factor.user_id = context.user_id
    join public.user_profiles profile on profile.user_id = context.user_id and profile.is_active
    where context.session_id = p_provider_session_id and context.user_id = p_target_user_id
      and context.session_purpose = 'recovery_only' and recovery_case.id = p_recovery_case_id
      and recovery_case.target_user_id = p_target_user_id and recovery_case.recovery_state = 'recovery_only'
      and factor.id = p_replacement_factor_id and factor.id <> details.lost_factor_id
      and factor.status = 'verified' and factor.factor_type = 'totp' and factor.created_at > recovery_case.created_at
      and session.aal = 'aal2'
      and (not details.remaining_factor_required or (details.remaining_factor_confirmed_at is not null and details.remaining_factor_session_id = p_provider_session_id))
      and not exists (select 1 from public.session_revocations revocation where revocation.session_id = context.session_id)
      and exists (select 1 from public.mfa_recovery_audit_evidence e where e.recovery_case_id = recovery_case.id and e.session_id = session.id and e.factor_id = factor.id and e.event_type = 'enrollment')
      and exists (select 1 from public.mfa_recovery_audit_evidence e where e.recovery_case_id = recovery_case.id and e.session_id = session.id and e.factor_id = factor.id and e.event_type = 'verification')
  ) then return false; end if;
  update public.mfa_recovery_details set replacement_factor_id = p_replacement_factor_id where recovery_case_id = p_recovery_case_id;
  transitioned := app_private.transition_recovery_case(p_recovery_case_id, 'recovery_only', 'completed', 'completed');
  if transitioned then
    insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
    select context.session_id, context.user_id, null, 'mfa_reset' from public.session_access_contexts context
    where context.recovery_case_id = p_recovery_case_id and context.session_purpose = 'recovery_only' on conflict (session_id) do nothing;
    perform public.append_security_audit_event(p_target_user_id, 'named_user', 'mfa_recovery.completed', 'succeeded', 'recovery_case', p_recovery_case_id::text, jsonb_build_object('fresh_sign_in_required', true));
  end if;
  return transitioned;
end;
$$;
