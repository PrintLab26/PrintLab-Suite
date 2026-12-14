-- D-140: ordinary named access is AAL1; protected permissions require AAL2.
create or replace function app_private.current_session_requires_mfa()
returns boolean language sql stable security definer set search_path = '' as $$
  select false;
$$;

create or replace function app_private.has_permission(requested_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select app_private.current_session_is_authorized())
    and exists (
      select 1 from public.user_permissions permission
      join public.permission_definitions definition on definition.code = permission.permission_code
      where permission.user_id = (select auth.uid())
        and permission.permission_code = requested_permission
        and (not definition.is_protected or coalesce((select auth.jwt())->>'aal', 'aal1') = 'aal2')
    );
$$;
