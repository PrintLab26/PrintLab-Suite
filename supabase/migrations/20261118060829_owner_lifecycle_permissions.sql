-- Slice 3 owner lifecycle and permission safeguards (D-127).
-- These mutations are deliberately exposed only through audited, atomic RPCs.

create or replace function public.list_permission_definitions()
returns table (
  code text,
  description text
)
language sql
stable
security definer
set search_path = ''
as $$
  select definition.code, definition.description
  from public.permission_definitions definition
  where (select app_private.has_permission('users.manage'))
  order by definition.code;
$$;

create or replace function public.set_managed_user_active(
  target_user_id uuid,
  requested_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_user_id uuid := (select auth.uid());
  previous_active boolean;
  target_is_manager boolean;
  active_manager_count integer;
begin
  if not (select app_private.has_permission('users.manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('printlab.users.manage.lifecycle'));

  select profile.is_active
  into previous_active
  from public.user_profiles profile
  where profile.user_id = target_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'PRINTLAB_MANAGED_USER_NOT_FOUND';
  end if;
  if requested_active is null then
    raise exception using errcode = '22004', message = 'PRINTLAB_ACTIVE_STATE_REQUIRED';
  end if;
  if previous_active = requested_active then
    return false;
  end if;

  if not requested_active then
    if target_user_id = actor_user_id then
      raise exception using errcode = '42501', message = 'PRINTLAB_OWNER_SELF_DEACTIVATION_DENIED';
    end if;

    select exists (
      select 1 from public.user_permissions permission
      where permission.user_id = target_user_id
        and permission.permission_code = 'users.manage'
    ) into target_is_manager;

    if target_is_manager then
      select count(*) into active_manager_count
      from public.user_profiles profile
      join public.user_permissions permission on permission.user_id = profile.user_id
      where profile.is_active
        and permission.permission_code = 'users.manage';

      if active_manager_count <= 1 then
        raise exception using errcode = '42501', message = 'PRINTLAB_LAST_MANAGER_PROTECTED';
      end if;
    end if;
  end if;

  update public.user_profiles
  set is_active = requested_active
  where user_id = target_user_id;

  if not requested_active then
    perform public.revoke_user_sessions(target_user_id, 'account_deactivated');
  end if;

  perform public.append_security_audit_event(
    actor_user_id,
    'named_user',
    case when requested_active then 'account.activated' else 'account.deactivated' end,
    'succeeded',
    'user',
    target_user_id::text,
    pg_catalog.jsonb_build_object('previous_active', previous_active, 'new_active', requested_active)
  );

  return true;
end;
$$;

create or replace function public.replace_managed_user_permissions(
  target_user_id uuid,
  requested_permission_codes text[]
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_user_id uuid := (select auth.uid());
  normalized_codes text[];
  previous_codes text[];
  target_active boolean;
  target_was_manager boolean;
  target_remains_manager boolean;
  other_active_manager_count integer;
  other_verified_manager_count integer;
begin
  if not (select app_private.has_permission('users.manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('printlab.users.manage.lifecycle'));

  select profile.is_active
  into target_active
  from public.user_profiles profile
  where profile.user_id = target_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'PRINTLAB_MANAGED_USER_NOT_FOUND';
  end if;

  select coalesce(pg_catalog.array_agg(distinct requested_code order by requested_code), '{}'::text[])
  into normalized_codes
  from pg_catalog.unnest(coalesce(requested_permission_codes, '{}'::text[])) requested_code
  where pg_catalog.btrim(requested_code) <> '';

  if exists (
    select 1
    from pg_catalog.unnest(normalized_codes) requested_code
    left join public.permission_definitions definition
      on definition.code = requested_code
    where definition.code is null
  ) then
    raise exception using errcode = '22023', message = 'PRINTLAB_UNKNOWN_PERMISSION';
  end if;

  select coalesce(pg_catalog.array_agg(permission.permission_code order by permission.permission_code), '{}'::text[])
  into previous_codes
  from public.user_permissions permission
  where permission.user_id = target_user_id;

  target_was_manager := 'users.manage' = any(previous_codes);
  target_remains_manager := 'users.manage' = any(normalized_codes);

  if target_was_manager and not target_remains_manager then
    select count(*) into other_active_manager_count
    from public.user_profiles profile
    join public.user_permissions permission on permission.user_id = profile.user_id
    where profile.is_active
      and profile.user_id <> target_user_id
      and permission.permission_code = 'users.manage';

    if other_active_manager_count = 0 then
      raise exception using errcode = '42501', message = 'PRINTLAB_LAST_MANAGER_PROTECTED';
    end if;

    if target_user_id = actor_user_id then
      select count(distinct profile.user_id) into other_verified_manager_count
      from public.user_profiles profile
      join public.user_permissions permission on permission.user_id = profile.user_id
      join auth.mfa_factors factor on factor.user_id = profile.user_id
      where profile.is_active
        and profile.user_id <> target_user_id
        and permission.permission_code = 'users.manage'
        and factor.factor_type = 'totp'
        and factor.status = 'verified';

      if other_verified_manager_count = 0 then
        raise exception using errcode = '42501', message = 'PRINTLAB_VERIFIED_MANAGER_SUCCESSOR_REQUIRED';
      end if;
    end if;
  end if;

  delete from public.user_permissions permission
  where permission.user_id = target_user_id
    and not (permission.permission_code = any(normalized_codes));

  insert into public.user_permissions (user_id, permission_code, granted_by)
  select target_user_id, requested_code, actor_user_id
  from pg_catalog.unnest(normalized_codes) requested_code
  on conflict (user_id, permission_code) do nothing;

  perform public.append_security_audit_event(
    actor_user_id,
    'named_user',
    'permissions.replaced',
    'succeeded',
    'user',
    target_user_id::text,
    pg_catalog.jsonb_build_object('previous', previous_codes, 'new', normalized_codes)
  );

  return normalized_codes;
end;
$$;

revoke all on function public.list_permission_definitions() from public, anon, authenticated;
revoke all on function public.set_managed_user_active(uuid, boolean) from public, anon, authenticated;
revoke all on function public.replace_managed_user_permissions(uuid, text[]) from public, anon, authenticated;
grant execute on function public.list_permission_definitions() to authenticated;
grant execute on function public.set_managed_user_active(uuid, boolean) to authenticated;
grant execute on function public.replace_managed_user_permissions(uuid, text[]) to authenticated;
