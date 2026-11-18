-- Slice 3 owner-controlled account creation (D-128).
-- Supabase Auth identity creation remains in the trusted Edge Function. This
-- RPC atomically creates Suite-owned profile/permission data and audit evidence
-- under the authenticated owner's AAL2 users.manage session.

create or replace function public.complete_managed_user_creation(
  target_user_id uuid,
  requested_username text,
  requested_display_name text,
  requested_contact_email text,
  requested_permission_codes text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_user_id uuid := (select auth.uid());
  normalized_username text := pg_catalog.lower(pg_catalog.btrim(requested_username));
  normalized_display_name text := pg_catalog.btrim(requested_display_name);
  normalized_contact_email text := nullif(pg_catalog.btrim(requested_contact_email), '');
  normalized_codes text[];
begin
  if not (select app_private.has_permission('users.manage')) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;

  if normalized_username is null
    or normalized_username !~ '^[a-z0-9][a-z0-9._-]{2,63}$'
    or normalized_display_name is null
    or normalized_display_name = ''
  then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_USER_DETAILS';
  end if;

  if not exists (select 1 from auth.users auth_user where auth_user.id = target_user_id) then
    raise exception using errcode = 'P0002', message = 'PRINTLAB_AUTH_USER_NOT_FOUND';
  end if;

  select coalesce(pg_catalog.array_agg(distinct requested_code order by requested_code), '{}'::text[])
  into normalized_codes
  from pg_catalog.unnest(coalesce(requested_permission_codes, '{}'::text[])) requested_code
  where pg_catalog.btrim(requested_code) <> '';

  if exists (
    select 1
    from pg_catalog.unnest(normalized_codes) requested_code
    left join public.permission_definitions definition on definition.code = requested_code
    where definition.code is null
  ) then
    raise exception using errcode = '22023', message = 'PRINTLAB_UNKNOWN_PERMISSION';
  end if;

  insert into public.user_profiles (
    user_id, username, normalized_username, display_name, contact_email
  ) values (
    target_user_id,
    pg_catalog.btrim(requested_username),
    normalized_username,
    normalized_display_name,
    normalized_contact_email
  );

  insert into public.user_permissions (user_id, permission_code, granted_by)
  select target_user_id, requested_code, actor_user_id
  from pg_catalog.unnest(normalized_codes) requested_code;

  perform public.append_security_audit_event(
    actor_user_id,
    'named_user',
    'account.created',
    'succeeded',
    'user',
    target_user_id::text,
    pg_catalog.jsonb_build_object(
      'username', normalized_username,
      'permission_codes', normalized_codes,
      'contact_email_present', normalized_contact_email is not null
    )
  );

  return target_user_id;
exception
  when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_USERNAME_UNAVAILABLE';
end;
$$;

revoke all on function public.complete_managed_user_creation(uuid, text, text, text, text[])
  from public, anon, authenticated;
grant execute on function public.complete_managed_user_creation(uuid, text, text, text, text[])
  to authenticated;
