-- PrintLab Suite Slice 3R-1: provider-neutral recovery state and database gates.
-- Decisions: D-129 through D-135.
--
-- This migration stores only non-secret references and digests. Readable
-- temporary passwords, capabilities, break-glass keys, MFA material, provider
-- tokens, and physical storage locations remain outside the database.

create table public.account_recovery_cases (
  id uuid primary key default extensions.gen_random_uuid(),
  target_user_id uuid not null references public.user_profiles(user_id) on delete restrict,
  recovery_kind text not null,
  recovery_state text not null default 'pending',
  initiated_by uuid references public.user_profiles(user_id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz,
  safe_result_code text,
  constraint account_recovery_kind_check check (
    recovery_kind in ('password_reset', 'mfa_recovery', 'owner_break_glass', 'provider_admin_recovery')
  ),
  constraint account_recovery_state_check check (
    recovery_state in (
      'pending', 'recovery_only', 'provider_cleanup_required',
      'completed', 'expired', 'superseded', 'failed'
    )
  ),
  constraint account_recovery_expiry_order check (expires_at > created_at),
  constraint account_recovery_completion_check check (
    (recovery_state in ('completed', 'expired', 'superseded', 'failed') and completed_at is not null)
    or
    (recovery_state in ('pending', 'recovery_only', 'provider_cleanup_required') and completed_at is null)
  ),
  constraint account_recovery_safe_result_check check (
    safe_result_code is null or safe_result_code in (
      'completed', 'expired', 'superseded_by_new_case', 'provider_cleanup_required',
      'provider_operation_failed', 'recovery_failed', 'cancelled_by_trusted_repair'
    )
  )
);

comment on table public.account_recovery_cases is
  'Provider-neutral recovery state. Contains non-secret references and fixed safe result codes only.';

create unique index account_recovery_one_unfinished_per_user_idx
on public.account_recovery_cases (target_user_id)
where recovery_state in ('pending', 'recovery_only', 'provider_cleanup_required');

create index account_recovery_cases_initiated_by_idx
on public.account_recovery_cases (initiated_by)
where initiated_by is not null;

create index account_recovery_cases_expires_at_idx
on public.account_recovery_cases (expires_at)
where recovery_state in ('pending', 'recovery_only', 'provider_cleanup_required');

create table public.recovery_capabilities (
  id uuid primary key default extensions.gen_random_uuid(),
  recovery_case_id uuid not null references public.account_recovery_cases(id) on delete restrict,
  capability_digest bytea not null unique,
  capability_purpose text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  constraint recovery_capability_digest_length check (octet_length(capability_digest) between 32 and 64),
  constraint recovery_capability_purpose_check check (
    capability_purpose in ('replace_password', 'replace_totp', 'confirm_replacement_pack')
  ),
  constraint recovery_capability_expiry_order check (expires_at > created_at),
  constraint recovery_capability_consumption_order check (
    consumed_at is null or consumed_at >= created_at
  )
);

comment on table public.recovery_capabilities is
  'One-time recovery capability digests. Readable capabilities are never stored.';

create index recovery_capabilities_case_id_idx
on public.recovery_capabilities (recovery_case_id);

create index recovery_capabilities_unconsumed_expiry_idx
on public.recovery_capabilities (expires_at)
where consumed_at is null;

create table public.break_glass_packs (
  id uuid primary key default extensions.gen_random_uuid(),
  pack_identifier text not null unique,
  owner_user_id uuid not null references public.user_profiles(user_id) on delete restrict,
  verifier_digest bytea not null unique,
  pack_status text not null default 'pending_confirmation',
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  invalidated_at timestamptz,
  consumed_at timestamptz,
  constraint break_glass_pack_identifier_format check (pack_identifier ~ '^PLS-[A-Z0-9]{8,32}$'),
  constraint break_glass_verifier_length check (octet_length(verifier_digest) between 32 and 64),
  constraint break_glass_pack_status_check check (
    pack_status in ('pending_confirmation', 'active', 'invalidated', 'consumed')
  ),
  constraint break_glass_pack_lifecycle_check check (
    (pack_status = 'pending_confirmation' and activated_at is null and invalidated_at is null and consumed_at is null)
    or (pack_status = 'active' and activated_at is not null and invalidated_at is null and consumed_at is null)
    or (pack_status = 'invalidated' and invalidated_at is not null and consumed_at is null)
    or (pack_status = 'consumed' and activated_at is not null and invalidated_at is null and consumed_at is not null)
  )
);

comment on table public.break_glass_packs is
  'Non-secret break-glass pack lifecycle and verifier digests. Readable recovery keys are never stored.';

create unique index break_glass_one_active_per_owner_idx
on public.break_glass_packs (owner_user_id)
where pack_status = 'active';

create index break_glass_packs_owner_user_id_idx
on public.break_glass_packs (owner_user_id);

alter table public.session_access_contexts
  add column session_purpose text not null default 'ordinary',
  add column recovery_case_id uuid references public.account_recovery_cases(id) on delete restrict,
  add constraint session_access_context_purpose_check check (
    session_purpose in ('ordinary', 'recovery_only')
  ),
  add constraint session_access_context_recovery_binding_check check (
    (session_purpose = 'ordinary' and recovery_case_id is null)
    or (session_purpose = 'recovery_only' and recovery_case_id is not null)
  );

create index session_access_contexts_recovery_case_id_idx
on public.session_access_contexts (recovery_case_id)
where recovery_case_id is not null;

alter table public.account_recovery_cases enable row level security;
alter table public.account_recovery_cases force row level security;
alter table public.recovery_capabilities enable row level security;
alter table public.recovery_capabilities force row level security;
alter table public.break_glass_packs enable row level security;
alter table public.break_glass_packs force row level security;

create policy account_recovery_cases_deny_direct_access
on public.account_recovery_cases as restrictive for all to authenticated
using (false) with check (false);
create policy recovery_capabilities_deny_direct_access
on public.recovery_capabilities as restrictive for all to authenticated
using (false) with check (false);
create policy break_glass_packs_deny_direct_access
on public.break_glass_packs as restrictive for all to authenticated
using (false) with check (false);

revoke all on table public.account_recovery_cases from public, anon, authenticated, service_role;
revoke all on table public.recovery_capabilities from public, anon, authenticated, service_role;
revoke all on table public.break_glass_packs from public, anon, authenticated, service_role;

create or replace function app_private.recovery_state_is_unfinished(recovery_state text)
returns boolean language sql immutable set search_path = '' as $$
  select recovery_state in ('pending', 'recovery_only', 'provider_cleanup_required');
$$;

create or replace function app_private.recovery_transition_is_allowed(
  current_state text,
  next_state text
)
returns boolean language sql immutable set search_path = '' as $$
  select case current_state
    when 'pending' then next_state in (
      'recovery_only', 'provider_cleanup_required', 'completed',
      'expired', 'superseded', 'failed'
    )
    when 'provider_cleanup_required' then next_state in ('recovery_only', 'failed')
    when 'recovery_only' then next_state in (
      'provider_cleanup_required', 'completed', 'expired', 'superseded', 'failed'
    )
    else false
  end;
$$;

create or replace function app_private.create_recovery_case(
  p_target_user_id uuid,
  p_recovery_kind text,
  p_expires_at timestamptz,
  p_initiated_by uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  created_case_id uuid;
begin
  if p_expires_at <= now() then
    raise exception using errcode = '22023', message = 'PRINTLAB_RECOVERY_EXPIRY_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.recovery.user.' || p_target_user_id::text, 0)
  );

  update public.account_recovery_cases
  set recovery_state = 'superseded',
      completed_at = now(),
      safe_result_code = 'superseded_by_new_case'
  where account_recovery_cases.target_user_id = p_target_user_id
    and app_private.recovery_state_is_unfinished(account_recovery_cases.recovery_state);

  insert into public.account_recovery_cases (
    target_user_id, recovery_kind, initiated_by, expires_at
  ) values (
    p_target_user_id, p_recovery_kind, p_initiated_by, p_expires_at
  ) returning id into created_case_id;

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
declare
  current_case public.account_recovery_cases%rowtype;
begin
  select * into current_case
  from public.account_recovery_cases
  where id = p_recovery_case_id
  for update;

  if current_case.id is null or current_case.recovery_state <> p_expected_state then
    return false;
  end if;

  if app_private.recovery_state_is_unfinished(current_case.recovery_state)
     and current_case.expires_at <= now() then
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
      completed_at = case
        when app_private.recovery_state_is_unfinished(p_next_state) then null
        else now()
      end,
      safe_result_code = p_safe_result_code
  where id = p_recovery_case_id;
  return true;
end;
$$;

create or replace function app_private.create_recovery_capability(
  p_recovery_case_id uuid,
  p_capability_digest bytea,
  p_capability_purpose text,
  p_expires_at timestamptz
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare created_capability_id uuid;
begin
  if p_expires_at <= now() or not exists (
    select 1 from public.account_recovery_cases recovery_case
    where recovery_case.id = p_recovery_case_id
      and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
      and recovery_case.expires_at > now()
  ) then
    raise exception using errcode = '22023', message = 'PRINTLAB_RECOVERY_CAPABILITY_INVALID';
  end if;

  insert into public.recovery_capabilities (
    recovery_case_id, capability_digest, capability_purpose, expires_at
  ) values (
    p_recovery_case_id, p_capability_digest, p_capability_purpose, p_expires_at
  ) returning id into created_capability_id;
  return created_capability_id;
end;
$$;

create or replace function app_private.consume_recovery_capability(
  p_capability_digest bytea,
  p_capability_purpose text
)
returns uuid language sql security definer set search_path = '' as $$
  with consumed as (
    update public.recovery_capabilities capability
    set consumed_at = now()
    from public.account_recovery_cases recovery_case
    where capability.capability_digest = p_capability_digest
      and capability.capability_purpose = p_capability_purpose
      and capability.consumed_at is null
      and capability.expires_at > now()
      and recovery_case.id = capability.recovery_case_id
      and recovery_case.expires_at > now()
      and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
    returning capability.recovery_case_id
  )
  select recovery_case_id from consumed;
$$;

create or replace function app_private.stage_break_glass_pack(
  p_owner_user_id uuid,
  p_pack_identifier text,
  p_verifier_digest bytea
)
returns uuid language sql security definer set search_path = '' as $$
  insert into public.break_glass_packs (
    owner_user_id, pack_identifier, verifier_digest
  ) values (
    p_owner_user_id, p_pack_identifier, p_verifier_digest
  ) returning id;
$$;

create or replace function app_private.activate_break_glass_pack(p_pack_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target_owner_id uuid;
begin
  select owner_user_id into target_owner_id
  from public.break_glass_packs
  where id = p_pack_id and pack_status = 'pending_confirmation'
  for update;
  if target_owner_id is null then return false; end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.break-glass.owner.' || target_owner_id::text, 0)
  );
  update public.break_glass_packs
  set pack_status = 'invalidated', invalidated_at = now()
  where owner_user_id = target_owner_id and pack_status = 'active';
  update public.break_glass_packs
  set pack_status = 'active', activated_at = now()
  where id = p_pack_id and pack_status = 'pending_confirmation';
  return found;
end;
$$;

create or replace function app_private.consume_break_glass_pack(
  p_pack_identifier text,
  p_verifier_digest bytea
)
returns uuid language sql security definer set search_path = '' as $$
  with consumed as (
    update public.break_glass_packs pack
    set pack_status = 'consumed', consumed_at = now()
    where pack.pack_identifier = p_pack_identifier
      and pack.verifier_digest = p_verifier_digest
      and pack.pack_status = 'active'
    returning pack.owner_user_id
  )
  select owner_user_id from consumed;
$$;

create or replace function app_private.bind_recovery_session(
  p_session_id uuid,
  p_recovery_case_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target_user_id uuid;
begin
  select recovery_case.target_user_id into target_user_id
  from public.account_recovery_cases recovery_case
  where recovery_case.id = p_recovery_case_id
    and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
    and recovery_case.expires_at > now();
  if target_user_id is null or not exists (
    select 1 from auth.sessions auth_session
    where auth_session.id = p_session_id and auth_session.user_id = target_user_id
  ) then return false; end if;

  insert into public.session_access_contexts (
    session_id, user_id, access_mode, session_purpose, recovery_case_id
  ) values (
    p_session_id, target_user_id, 'named_remote', 'recovery_only', p_recovery_case_id
  )
  on conflict (session_id) do update
    set user_id = excluded.user_id,
        access_mode = excluded.access_mode,
        session_purpose = excluded.session_purpose,
        recovery_case_id = excluded.recovery_case_id,
        recorded_at = now();
  return true;
end;
$$;

create or replace function app_private.current_session_is_recovery_authorized()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.session_access_contexts context
    join public.account_recovery_cases recovery_case
      on recovery_case.id = context.recovery_case_id
    join public.user_profiles profile on profile.user_id = context.user_id
    join auth.sessions auth_session on auth_session.id = context.session_id
    where context.session_id = (select app_private.request_session_id())
      and context.user_id = (select auth.uid())
      and context.session_purpose = 'recovery_only'
      and auth_session.user_id = context.user_id
      and profile.is_active
      and recovery_case.target_user_id = context.user_id
      and recovery_case.expires_at > now()
      and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
      and not exists (
        select 1 from public.session_revocations revocation
        where revocation.session_id = context.session_id
      )
  );
$$;

-- Ordinary access now requires an ordinary-purpose context and no unfinished
-- recovery case. Recovery-specific operations use the helper above instead.
create or replace function app_private.current_session_is_authorized()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_profiles profile
    join auth.sessions auth_session on auth_session.user_id = profile.user_id
    join public.session_access_contexts context
      on context.session_id = auth_session.id and context.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
      and profile.is_active
      and auth_session.id = (select app_private.request_session_id())
      and context.session_purpose = 'ordinary'
      and not exists (
        select 1 from public.session_revocations revocation
        where revocation.session_id = auth_session.id
      )
      and not exists (
        select 1 from public.account_recovery_cases recovery_case
        where recovery_case.target_user_id = profile.user_id
          and app_private.recovery_state_is_unfinished(recovery_case.recovery_state)
      )
  );
$$;

revoke all on function app_private.recovery_state_is_unfinished(text) from public, anon, authenticated, service_role;
revoke all on function app_private.recovery_transition_is_allowed(text, text) from public, anon, authenticated, service_role;
revoke all on function app_private.create_recovery_case(uuid, text, timestamptz, uuid) from public, anon, authenticated, service_role;
revoke all on function app_private.transition_recovery_case(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function app_private.create_recovery_capability(uuid, bytea, text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function app_private.consume_recovery_capability(bytea, text) from public, anon, authenticated, service_role;
revoke all on function app_private.stage_break_glass_pack(uuid, text, bytea) from public, anon, authenticated, service_role;
revoke all on function app_private.activate_break_glass_pack(uuid) from public, anon, authenticated, service_role;
revoke all on function app_private.consume_break_glass_pack(text, bytea) from public, anon, authenticated, service_role;
revoke all on function app_private.bind_recovery_session(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function app_private.current_session_is_recovery_authorized() from public, anon, authenticated, service_role;
