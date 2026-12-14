-- PrintLab Suite Slice 3R-3: owner-bound lost-TOTP recovery.
-- Decisions: D-025, D-027, D-130, D-134, and D-135.
--
-- MFA recovery intentionally has no automatic expiry. It blocks ordinary
-- access until a replacement TOTP factor is verified, superseded by a newer
-- recovery, or ended by another explicit security action.

alter table public.account_recovery_cases
  alter column expires_at drop not null,
  drop constraint account_recovery_expiry_order,
  add constraint account_recovery_expiry_order check (
    (recovery_kind = 'mfa_recovery' and expires_at is null)
    or (recovery_kind <> 'mfa_recovery' and expires_at > created_at)
  );

create table public.designated_owner_account (
  singleton boolean primary key default true check (singleton),
  owner_user_id uuid not null unique references public.user_profiles(user_id) on delete restrict,
  bound_at timestamptz not null default now()
);

comment on table public.designated_owner_account is
  'Fixed initial project-owner binding used by recovery safeguards. Transfer is not available in-app.';

create table public.mfa_recovery_details (
  recovery_case_id uuid primary key references public.account_recovery_cases(id) on delete restrict,
  lost_factor_id uuid not null,
  remaining_factor_required boolean not null,
  remaining_factor_confirmed_at timestamptz,
  remaining_factor_session_id uuid,
  factor_revoked_at timestamptz,
  replacement_factor_id uuid,
  constraint mfa_recovery_remaining_confirmation_check check (
    remaining_factor_required or remaining_factor_confirmed_at is null
  ),
  constraint mfa_recovery_replacement_differs check (
    replacement_factor_id is null or replacement_factor_id <> lost_factor_id
  )
);

comment on table public.mfa_recovery_details is
  'Non-secret provider factor references and branch gates for one lost-TOTP recovery.';

alter table public.designated_owner_account enable row level security;
alter table public.designated_owner_account force row level security;
alter table public.mfa_recovery_details enable row level security;
alter table public.mfa_recovery_details force row level security;

create policy designated_owner_account_deny_direct_access
on public.designated_owner_account as restrictive for all to authenticated
using (false) with check (false);
create policy mfa_recovery_details_deny_direct_access
on public.mfa_recovery_details as restrictive for all to authenticated
using (false) with check (false);

revoke all on table public.designated_owner_account from public, anon, authenticated, service_role;
revoke all on table public.mfa_recovery_details from public, anon, authenticated, service_role;

create or replace function app_private.create_recovery_case(
  p_target_user_id uuid,
  p_recovery_kind text,
  p_expires_at timestamptz,
  p_initiated_by uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare created_case_id uuid;
begin
  if (p_recovery_kind = 'mfa_recovery' and p_expires_at is not null)
     or (p_recovery_kind <> 'mfa_recovery' and (p_expires_at is null or p_expires_at <= now())) then
    raise exception using errcode = '22023', message = 'PRINTLAB_RECOVERY_EXPIRY_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.recovery.user.' || p_target_user_id::text, 0)
  );
  update public.account_recovery_cases
  set recovery_state = 'superseded', completed_at = now(), safe_result_code = 'superseded_by_new_case'
  where target_user_id = p_target_user_id
    and app_private.recovery_state_is_unfinished(recovery_state);
  insert into public.account_recovery_cases (
    target_user_id, recovery_kind, initiated_by, expires_at
  ) values (p_target_user_id, p_recovery_kind, p_initiated_by, p_expires_at)
  returning id into created_case_id;
  return created_case_id;
end;
$$;

create or replace function app_private.transition_recovery_case(
  p_recovery_case_id uuid,
  p_expected_state text,
  p_next_state text,
  p_safe_result_code text default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare current_case public.account_recovery_cases%rowtype;
begin
  select * into current_case from public.account_recovery_cases
  where id = p_recovery_case_id for update;
  if current_case.id is null or current_case.recovery_state <> p_expected_state then return false; end if;
  if app_private.recovery_state_is_unfinished(current_case.recovery_state)
     and current_case.expires_at is not null and current_case.expires_at <= now() then
    update public.account_recovery_cases
    set recovery_state = 'expired', completed_at = now(), safe_result_code = 'expired'
    where id = p_recovery_case_id;
    return false;
  end if;
  if not app_private.recovery_transition_is_allowed(current_case.recovery_state, p_next_state) then
    raise exception using errcode = '22023', message = 'PRINTLAB_RECOVERY_TRANSITION_INVALID';
  end if;
  update public.account_recovery_cases
  set recovery_state = p_next_state,
      completed_at = case when app_private.recovery_state_is_unfinished(p_next_state) then null else now() end,
      safe_result_code = p_safe_result_code
  where id = p_recovery_case_id;
  return true;
end;
$$;

create or replace function app_private.bind_recovery_session(p_session_id uuid, p_recovery_case_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target_user_id uuid;
begin
  select recovery_case.target_user_id into target_user_id
  from public.account_recovery_cases recovery_case
  where recovery_case.id = p_recovery_case_id
    and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
    and (recovery_case.expires_at is null or recovery_case.expires_at > now());
  if target_user_id is null or not exists (
    select 1 from auth.sessions where id = p_session_id and user_id = target_user_id
  ) then return false; end if;
  insert into public.session_access_contexts (
    session_id, user_id, access_mode, session_purpose, recovery_case_id
  ) values (p_session_id, target_user_id, 'named_remote', 'recovery_only', p_recovery_case_id)
  on conflict (session_id) do update set
    user_id = excluded.user_id, access_mode = excluded.access_mode,
    session_purpose = excluded.session_purpose, recovery_case_id = excluded.recovery_case_id,
    recorded_at = now();
  return true;
end;
$$;

create or replace function app_private.current_session_is_recovery_authorized()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.user_profiles profile on profile.user_id = context.user_id
    join auth.sessions auth_session on auth_session.id = context.session_id
    where context.session_id = (select app_private.request_session_id())
      and context.user_id = (select auth.uid())
      and context.session_purpose = 'recovery_only'
      and auth_session.user_id = context.user_id and profile.is_active
      and recovery_case.target_user_id = context.user_id
      and (recovery_case.expires_at is null or recovery_case.expires_at > now())
      and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
      and not exists (select 1 from public.session_revocations where session_id = context.session_id)
  );
$$;

create or replace function public.bind_designated_owner(p_owner_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.user_profiles where user_id = p_owner_user_id and is_active) then
    return false;
  end if;
  insert into public.designated_owner_account (owner_user_id) values (p_owner_user_id)
  on conflict (singleton) do nothing;
  return found or exists (
    select 1 from public.designated_owner_account where owner_user_id = p_owner_user_id
  );
end;
$$;

create or replace function public.manager_session_is_trusted(
  p_actor_user_id uuid, p_actor_session_id uuid
)
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.trusted_manager_session(p_actor_user_id, p_actor_session_id);
$$;

create or replace function public.begin_mfa_recovery(
  p_actor_user_id uuid,
  p_actor_session_id uuid,
  p_target_user_id uuid,
  p_lost_factor_id uuid,
  p_remaining_factor_required boolean,
  p_verification_method text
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
  created_case_id := app_private.create_recovery_case(
    p_target_user_id, 'mfa_recovery', null, p_actor_user_id
  );
  insert into public.mfa_recovery_details (
    recovery_case_id, lost_factor_id, remaining_factor_required
  ) values (created_case_id, p_lost_factor_id, p_remaining_factor_required);
  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
  select id, user_id, p_actor_user_id, 'mfa_reset' from auth.sessions
  where user_id = p_target_user_id on conflict (session_id) do nothing;
  get diagnostics revoked_count = row_count;
  perform public.append_security_audit_event(
    p_actor_user_id, 'named_user', 'mfa_recovery.started', 'succeeded',
    'user', p_target_user_id::text,
    jsonb_build_object('verification_method', p_verification_method,
      'suite_sessions_revoked', revoked_count, 'recovery_case_id', created_case_id,
      'remaining_factor_required', p_remaining_factor_required)
  );
  return query select created_case_id;
end;
$$;

create or replace function public.mark_mfa_factor_revoked(p_recovery_case_id uuid, p_actor_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.mfa_recovery_details details set factor_revoked_at = now()
  from public.account_recovery_cases recovery_case
  where details.recovery_case_id = p_recovery_case_id
    and recovery_case.id = details.recovery_case_id
    and recovery_case.initiated_by = p_actor_user_id
    and recovery_case.recovery_kind = 'mfa_recovery'
    and recovery_case.recovery_state = 'pending'
    and not exists (select 1 from auth.mfa_factors factor where factor.id = details.lost_factor_id);
  if not found then return false; end if;
  perform public.append_security_audit_event(p_actor_user_id, 'named_user',
    'mfa_recovery.factor_revoked', 'succeeded', 'recovery_case', p_recovery_case_id::text, '{}'::jsonb);
  return true;
end;
$$;

create or replace function public.mark_mfa_recovery_provider_cleanup(
  p_recovery_case_id uuid, p_actor_user_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  transitioned := app_private.transition_recovery_case(
    p_recovery_case_id, 'pending', 'provider_cleanup_required', 'provider_operation_failed'
  );
  if transitioned then
    perform public.append_security_audit_event(
      p_actor_user_id, 'named_user', 'mfa_recovery.factor_revocation', 'failed',
      'recovery_case', p_recovery_case_id::text,
      jsonb_build_object('safe_reference', p_recovery_case_id)
    );
  end if;
  return transitioned;
end;
$$;

create or replace function public.bind_mfa_recovery_sign_in(
  p_target_user_id uuid, p_provider_session_id uuid
)
returns table (recovery_case_id uuid, remaining_factor_required boolean)
language plpgsql security definer set search_path = '' as $$
declare active_case_id uuid; requires_remaining boolean;
begin
  select recovery_case.id, details.remaining_factor_required
  into active_case_id, requires_remaining
  from public.account_recovery_cases recovery_case
  join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
  where recovery_case.target_user_id = p_target_user_id
    and recovery_case.recovery_kind = 'mfa_recovery'
    and recovery_case.recovery_state in ('pending', 'recovery_only')
    and details.factor_revoked_at is not null
  for update of recovery_case;
  if active_case_id is null or not exists (
    select 1 from auth.sessions where id = p_provider_session_id and user_id = p_target_user_id
      and not exists (select 1 from public.session_revocations where session_id = p_provider_session_id)
  ) then return; end if;
  if exists (select 1 from public.account_recovery_cases where id = active_case_id and recovery_state = 'pending') then
    if not app_private.transition_recovery_case(active_case_id, 'pending', 'recovery_only', null) then return; end if;
  end if;
  if not app_private.bind_recovery_session(p_provider_session_id, active_case_id) then return; end if;
  perform public.append_security_audit_event(
    p_target_user_id, 'named_user', 'mfa_recovery.password_accepted', 'succeeded',
    'recovery_case', active_case_id::text,
    jsonb_build_object('session_purpose', 'recovery_only', 'remaining_factor_required', requires_remaining)
  );
  return query select active_case_id, requires_remaining;
end;
$$;

create or replace function public.confirm_mfa_remaining_factor(
  p_target_user_id uuid, p_provider_session_id uuid, p_recovery_case_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
    join auth.sessions auth_session on auth_session.id = context.session_id
    join auth.mfa_factors factor on factor.id = auth_session.factor_id and factor.user_id = context.user_id
    join public.user_profiles profile on profile.user_id = context.user_id and profile.is_active
    where context.session_id = p_provider_session_id and context.user_id = p_target_user_id
      and context.session_purpose = 'recovery_only' and context.recovery_case_id = p_recovery_case_id
      and recovery_case.target_user_id = p_target_user_id
      and recovery_case.recovery_state = 'recovery_only'
      and details.remaining_factor_required and auth_session.aal = 'aal2'
      and factor.status = 'verified' and factor.factor_type = 'totp'
      and factor.id <> details.lost_factor_id and factor.created_at < recovery_case.created_at
      and not exists (select 1 from public.session_revocations where session_id = context.session_id)
  ) then return false; end if;
  update public.mfa_recovery_details set remaining_factor_confirmed_at = now(), remaining_factor_session_id = p_provider_session_id
  where recovery_case_id = p_recovery_case_id and remaining_factor_required;
  perform public.append_security_audit_event(
    p_target_user_id, 'named_user', 'mfa_recovery.remaining_factor_verified', 'succeeded',
    'recovery_case', p_recovery_case_id::text, '{}'::jsonb
  );
  return found;
end;
$$;

create or replace function public.complete_mfa_recovery(
  p_target_user_id uuid,
  p_provider_session_id uuid,
  p_recovery_case_id uuid,
  p_replacement_factor_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare transitioned boolean;
begin
  if not exists (
    select 1 from public.session_access_contexts context
    join public.account_recovery_cases recovery_case on recovery_case.id = context.recovery_case_id
    join public.mfa_recovery_details details on details.recovery_case_id = recovery_case.id
    join auth.sessions auth_session on auth_session.id = context.session_id
    join auth.mfa_factors factor on factor.id = auth_session.factor_id and factor.user_id = context.user_id
    join public.user_profiles profile on profile.user_id = context.user_id and profile.is_active
    where context.session_id = p_provider_session_id and context.user_id = p_target_user_id
      and context.session_purpose = 'recovery_only' and context.recovery_case_id = p_recovery_case_id
      and recovery_case.target_user_id = p_target_user_id and recovery_case.recovery_state = 'recovery_only'
      and p_replacement_factor_id <> details.lost_factor_id
      and factor.id = p_replacement_factor_id and factor.status = 'verified' and factor.factor_type = 'totp'
      and factor.created_at > recovery_case.created_at
      and (not details.remaining_factor_required or (details.remaining_factor_confirmed_at is not null
        and details.remaining_factor_session_id = p_provider_session_id))
      and auth_session.aal = 'aal2'
      and not exists (select 1 from public.session_revocations where session_id = context.session_id)
  ) then return false; end if;
  update public.mfa_recovery_details set replacement_factor_id = p_replacement_factor_id
  where recovery_case_id = p_recovery_case_id;
  transitioned := app_private.transition_recovery_case(
    p_recovery_case_id, 'recovery_only', 'completed', 'completed'
  );
  if transitioned then
    insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
    select context.session_id, context.user_id, null, 'mfa_reset'
    from public.session_access_contexts context
    where context.recovery_case_id = p_recovery_case_id and context.session_purpose = 'recovery_only'
    on conflict (session_id) do nothing;
    perform public.append_security_audit_event(
      p_target_user_id, 'named_user', 'mfa_recovery.completed', 'succeeded',
      'recovery_case', p_recovery_case_id::text,
      jsonb_build_object('fresh_sign_in_required', true)
    );
  end if;
  return transitioned;
end;
$$;

revoke all on function public.bind_designated_owner(uuid) from public, anon, authenticated, service_role;
revoke all on function public.mark_mfa_factor_revoked(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.manager_session_is_trusted(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.begin_mfa_recovery(uuid, uuid, uuid, uuid, boolean, text) from public, anon, authenticated, service_role;
revoke all on function public.mark_mfa_recovery_provider_cleanup(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.bind_mfa_recovery_sign_in(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.confirm_mfa_remaining_factor(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.complete_mfa_recovery(uuid, uuid, uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function public.bind_designated_owner(uuid) to service_role;
grant execute on function public.mark_mfa_factor_revoked(uuid, uuid) to service_role;
grant execute on function public.manager_session_is_trusted(uuid, uuid) to service_role;
grant execute on function public.begin_mfa_recovery(uuid, uuid, uuid, uuid, boolean, text) to service_role;
grant execute on function public.mark_mfa_recovery_provider_cleanup(uuid, uuid) to service_role;
grant execute on function public.bind_mfa_recovery_sign_in(uuid, uuid) to service_role;
grant execute on function public.confirm_mfa_remaining_factor(uuid, uuid, uuid) to service_role;
grant execute on function public.complete_mfa_recovery(uuid, uuid, uuid, uuid) to service_role;
