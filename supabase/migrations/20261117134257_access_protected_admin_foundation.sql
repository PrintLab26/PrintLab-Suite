-- PrintLab Suite Slice 3: live-session enforcement and protected access.
-- Decisions: D-010 through D-027, D-071, D-105, D-107, D-108, D-125.
--
-- Supabase access tokens remain valid until their normal expiry. The Suite
-- therefore keeps an explicit revocation registry and checks it in every
-- authenticated Data API policy. This makes revocation immediate for Suite
-- data without modifying Supabase-owned Auth tables.

create table public.session_access_contexts (
  session_id uuid primary key,
  user_id uuid not null references public.user_profiles(user_id) on delete restrict,
  access_mode text not null,
  recorded_at timestamptz not null default now(),
  constraint session_access_context_mode check (
    access_mode in ('named_onsite', 'named_remote')
  )
);

comment on table public.session_access_contexts is
  'Trusted named-session context. Production onsite recognition remains behind the approved eligibility adapter.';

create table public.session_revocations (
  session_id uuid primary key,
  user_id uuid not null references public.user_profiles(user_id) on delete restrict,
  revoked_by uuid references public.user_profiles(user_id) on delete restrict,
  revoked_at timestamptz not null default now(),
  reason_code text not null,
  constraint session_revocation_reason check (
    reason_code in (
      'user_requested', 'owner_requested', 'account_deactivated',
      'password_reset', 'mfa_reset', 'break_glass', 'security_event'
    )
  )
);

comment on table public.session_revocations is
  'Append-only Suite access revocations. It contains session references only, never access or refresh tokens.';

create trigger session_revocations_immutable
before update or delete on public.session_revocations
for each row execute function app_private.reject_evidence_mutation();

alter table public.session_access_contexts enable row level security;
alter table public.session_access_contexts force row level security;
alter table public.session_revocations enable row level security;
alter table public.session_revocations force row level security;

revoke all on table public.session_access_contexts from public, anon, authenticated;
revoke all on table public.session_revocations from public, anon, authenticated;

create or replace function app_private.request_session_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select case
    when nullif((select auth.jwt()) ->> 'session_id', '') is null then null
    else ((select auth.jwt()) ->> 'session_id')::uuid
  end;
$$;

create or replace function app_private.current_session_is_authorized()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles profile
    join auth.sessions auth_session
      on auth_session.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
      and profile.is_active
      and auth_session.id = (select app_private.request_session_id())
      and not exists (
        select 1
        from public.session_revocations revocation
        where revocation.session_id = auth_session.id
      )
  );
$$;

create or replace function app_private.current_session_requires_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1
      from public.session_access_contexts context
      where context.session_id = (select app_private.request_session_id())
        and context.user_id = (select auth.uid())
        and context.access_mode = 'named_remote'
    )
    or exists (
      select 1
      from public.user_permissions permission
      join public.permission_definitions definition
        on definition.code = permission.permission_code
      where permission.user_id = (select auth.uid())
        and definition.is_protected
    );
$$;

create or replace function app_private.current_session_meets_assurance()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select app_private.current_session_is_authorized())
    and (
      not (select app_private.current_session_requires_mfa())
      or coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
    );
$$;

create or replace function app_private.has_permission(requested_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select app_private.current_session_is_authorized())
    and exists (
      select 1
      from public.user_profiles profile
      join public.user_permissions permission
        on permission.user_id = profile.user_id
      join public.permission_definitions definition
        on definition.code = permission.permission_code
      where profile.user_id = (select auth.uid())
        and profile.is_active
        and permission.permission_code = requested_permission
        and (
          not definition.is_protected
          or coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
        )
    );
$$;

create or replace function public.has_current_permission(requested_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.has_permission(requested_permission);
$$;

create or replace function public.get_my_access_context()
returns table (
  username text,
  display_name text,
  assurance_level text,
  requires_mfa boolean,
  session_reference uuid,
  permission_codes text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.username,
    profile.display_name,
    coalesce((select auth.jwt()) ->> 'aal', 'aal1'),
    app_private.current_session_requires_mfa(),
    app_private.request_session_id(),
    coalesce(
      array_agg(permission.permission_code order by permission.permission_code)
        filter (where permission.permission_code is not null),
      '{}'::text[]
    )
  from public.user_profiles profile
  left join public.user_permissions permission on permission.user_id = profile.user_id
  where profile.user_id = (select auth.uid())
    and (select app_private.current_session_is_authorized())
  group by profile.user_id, profile.username, profile.display_name;
$$;

create or replace function public.list_my_sessions()
returns table (
  session_reference uuid,
  created_at timestamptz,
  last_refreshed_at timestamp,
  assurance_level text,
  is_current boolean,
  is_revoked boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth_session.id,
    auth_session.created_at,
    auth_session.refreshed_at,
    auth_session.aal::text,
    auth_session.id = (select app_private.request_session_id()),
    revocation.session_id is not null
  from auth.sessions auth_session
  left join public.session_revocations revocation
    on revocation.session_id = auth_session.id
  where auth_session.user_id = (select auth.uid())
    and (select app_private.current_session_is_authorized())
  order by auth_session.updated_at desc nulls last, auth_session.created_at desc;
$$;

create or replace function public.revoke_my_session(target_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
  inserted_count integer;
begin
  if not (select app_private.current_session_is_authorized()) then
    raise exception using errcode = '42501', message = 'PRINTLAB_SESSION_NOT_AUTHORIZED';
  end if;

  select auth_session.user_id into target_user_id
  from auth.sessions auth_session
  where auth_session.id = target_session_id
    and auth_session.user_id = (select auth.uid());

  if target_user_id is null then
    raise exception using errcode = '42501', message = 'PRINTLAB_SESSION_NOT_OWNED';
  end if;

  insert into public.session_revocations (
    session_id, user_id, revoked_by, reason_code
  ) values (
    target_session_id, target_user_id, (select auth.uid()), 'user_requested'
  ) on conflict (session_id) do nothing;
  get diagnostics inserted_count = row_count;

  if inserted_count > 0 then
    perform public.append_security_audit_event(
      (select auth.uid()), 'named_user', 'session.revoked', 'succeeded',
      'session', target_session_id::text,
      jsonb_build_object('scope', 'own_session')
    );
  end if;
  return true;
end;
$$;

create or replace function public.revoke_user_sessions(
  target_user_id uuid,
  revocation_reason text default 'owner_requested'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  revoked_count integer;
begin
  if not (select app_private.has_permission('users.manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  if revocation_reason not in (
    'owner_requested', 'account_deactivated', 'password_reset',
    'mfa_reset', 'break_glass', 'security_event'
  ) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_REVOCATION_REASON';
  end if;

  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
  select auth_session.id, auth_session.user_id, (select auth.uid()), revocation_reason
  from auth.sessions auth_session
  where auth_session.user_id = target_user_id
  on conflict (session_id) do nothing;
  get diagnostics revoked_count = row_count;

  perform public.append_security_audit_event(
    (select auth.uid()), 'named_user', 'sessions.revoked', 'succeeded',
    'user', target_user_id::text,
    jsonb_build_object('scope', 'all_user_sessions', 'count', revoked_count, 'reason', revocation_reason)
  );
  return revoked_count;
end;
$$;

revoke all on function public.has_current_permission(text) from public, anon, authenticated;
revoke all on function public.get_my_access_context() from public, anon, authenticated;
revoke all on function public.list_my_sessions() from public, anon, authenticated;
revoke all on function public.revoke_my_session(uuid) from public, anon, authenticated;
revoke all on function public.revoke_user_sessions(uuid, text) from public, anon, authenticated;
grant execute on function public.has_current_permission(text) to authenticated;
grant execute on function public.get_my_access_context() to authenticated;
grant execute on function public.list_my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;
grant execute on function public.revoke_user_sessions(uuid, text) to authenticated;

revoke all on function app_private.request_session_id() from public, anon, authenticated;
revoke all on function app_private.current_session_is_authorized() from public, anon, authenticated;
revoke all on function app_private.current_session_requires_mfa() from public, anon, authenticated;
revoke all on function app_private.current_session_meets_assurance() from public, anon, authenticated;
grant execute on function app_private.request_session_id() to authenticated;
grant execute on function app_private.current_session_is_authorized() to authenticated;
grant execute on function app_private.current_session_requires_mfa() to authenticated;
grant execute on function app_private.current_session_meets_assurance() to authenticated;

-- Existing policies define which rows a signed-in user may see. This
-- restrictive policy additionally requires a live, non-revoked session and
-- the approved MFA assurance for remote/protected named sessions.
create policy user_profiles_require_live_session
on public.user_profiles as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy permission_definitions_require_live_session
on public.permission_definitions as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy user_permissions_require_live_session
on public.user_permissions as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy security_audit_require_live_session
on public.security_audit_events as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy technical_catalog_require_live_session
on public.technical_error_catalog as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy technical_events_require_live_session
on public.technical_events as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy technical_cleanup_require_live_session
on public.technical_event_cleanup_runs as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy material_products_require_live_session
on public.material_products as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy substrate_specifications_require_live_session
on public.substrate_specifications as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy coating_specifications_require_live_session
on public.coating_adhesive_specifications as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy substrate_stock_groups_require_live_session
on public.substrate_stock_groups as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy coating_stock_require_live_session
on public.coating_adhesive_stock as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
create policy inventory_movements_require_live_session
on public.inventory_movements as restrictive for select to authenticated
using ((select app_private.current_session_meets_assurance()));
