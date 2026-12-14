-- Until a trusted onsite mechanism is approved, every named session requires
-- AAL2. This also covers pre-existing caller-labelled onsite sessions.
create or replace function app_private.current_session_requires_mfa()
returns boolean language sql stable security definer set search_path = '' as $$
  select true;
$$;

create or replace function app_private.has_permission(requested_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select app_private.current_session_meets_assurance())
    and exists (
      select 1 from public.user_permissions permission
      where permission.user_id = (select auth.uid())
        and permission.permission_code = requested_permission
    );
$$;
