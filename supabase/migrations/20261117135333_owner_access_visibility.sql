-- Slice 3 read-only owner administration surfaces.
-- Mutation rules that could deactivate or lock out the owner remain gated.

create or replace function public.list_managed_users()
returns table (
  user_reference uuid,
  username text,
  display_name text,
  contact_email text,
  is_active boolean,
  permission_codes text[],
  active_session_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.user_id,
    profile.username,
    profile.display_name,
    profile.contact_email,
    profile.is_active,
    coalesce(
      array_agg(distinct permission.permission_code order by permission.permission_code)
        filter (where permission.permission_code is not null),
      '{}'::text[]
    ),
    count(distinct auth_session.id) filter (where revocation.session_id is null)
  from public.user_profiles profile
  left join public.user_permissions permission on permission.user_id = profile.user_id
  left join auth.sessions auth_session on auth_session.user_id = profile.user_id
  left join public.session_revocations revocation on revocation.session_id = auth_session.id
  where (select app_private.has_permission('users.manage'))
  group by profile.user_id, profile.username, profile.display_name, profile.contact_email, profile.is_active
  order by profile.normalized_username;
$$;

create or replace function public.list_user_sessions(target_user_id uuid)
returns table (
  session_reference uuid,
  created_at timestamptz,
  last_refreshed_at timestamp,
  assurance_level text,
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
    revocation.session_id is not null
  from auth.sessions auth_session
  left join public.session_revocations revocation on revocation.session_id = auth_session.id
  where auth_session.user_id = target_user_id
    and (select app_private.has_permission('users.manage'))
  order by auth_session.updated_at desc nulls last, auth_session.created_at desc;
$$;

revoke all on function public.list_managed_users() from public, anon, authenticated;
revoke all on function public.list_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.list_managed_users() to authenticated;
grant execute on function public.list_user_sessions(uuid) to authenticated;
