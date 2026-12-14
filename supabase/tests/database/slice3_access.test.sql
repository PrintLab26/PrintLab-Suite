-- Slice 3 access-specific assertions. All fake rows roll back.
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('32000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3-owner@example.invalid', '', now(), now()),
  ('32000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3-user@example.invalid', '', now(), now()),
  ('32000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3-regular@example.invalid', '', now(), now()),
  ('32000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3-new@example.invalid', '', now(), now()),
  ('32000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3-duplicate@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username, display_name)
values
  ('32000000-0000-4000-8000-000000000001', 'slice3.owner', 'slice3.owner', 'Slice 3 Owner'),
  ('32000000-0000-4000-8000-000000000002', 'slice3.user', 'slice3.user', 'Slice 3 User'),
  ('32000000-0000-4000-8000-000000000003', 'slice3.regular', 'slice3.regular', 'Slice 3 Regular');
insert into public.user_permissions (user_id, permission_code, granted_by)
values ('32000000-0000-4000-8000-000000000001', 'users.manage', '32000000-0000-4000-8000-000000000001');
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values
  ('33000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal2'),
  ('33000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000002', now(), now(), now(), 'aal1'),
  ('33000000-0000-4000-8000-000000000003', '32000000-0000-4000-8000-000000000003', now(), now(), now(), 'aal2');
insert into public.session_access_contexts (session_id, user_id, access_mode)
values
  ('33000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'named_onsite'),
  ('33000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000002', 'named_remote'),
  ('33000000-0000-4000-8000-000000000003', '32000000-0000-4000-8000-000000000003', 'named_onsite');

set local role authenticated;
set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000002","session_id":"33000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
begin
  if (select count(*) from public.material_products where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')) <> 2 then
    raise exception 'Remote AAL1 ordinary access failed';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000002","session_id":"33000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$
begin
  if (select count(*) from public.material_products where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')) <> 2 then
    raise exception 'Remote AAL2 session failed operational read';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000001","session_id":"33000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare
  revoked integer;
  codes text[];
begin
  if (select count(*) from public.list_managed_users()
      where user_reference in (
        '32000000-0000-4000-8000-000000000001'::uuid,
        '32000000-0000-4000-8000-000000000002'::uuid,
        '32000000-0000-4000-8000-000000000003'::uuid
      )) <> 3 then
    raise exception 'Owner user-list visibility failed';
  end if;
  if (select count(*) from public.list_permission_definitions()) < 1 then
    raise exception 'Owner permission-list visibility failed';
  end if;
  if (select count(*) from public.list_user_sessions('32000000-0000-4000-8000-000000000002')) <> 1 then
    raise exception 'Owner session-list visibility failed';
  end if;

  perform public.complete_managed_user_creation(
    '32000000-0000-4000-8000-000000000004',
    'slice3.new',
    'Slice 3 New User',
    '',
    array['audit.view']
  );
  if not exists (
    select 1 from public.list_managed_users() managed_user
    where managed_user.user_reference = '32000000-0000-4000-8000-000000000004'
      and managed_user.username = 'slice3.new'
  ) then
    raise exception 'Managed-user profile creation failed';
  end if;
  if not exists (
    select 1 from public.list_managed_users() managed_user
    where managed_user.user_reference = '32000000-0000-4000-8000-000000000004'
      and 'audit.view' = any(managed_user.permission_codes)
  ) then
    raise exception 'Initial managed-user permission creation failed';
  end if;

  begin
    perform public.complete_managed_user_creation(
      '32000000-0000-4000-8000-000000000005',
      'SLICE3.NEW',
      'Duplicate User',
      '',
      '{}'::text[]
    );
    raise exception 'Duplicate normalized username was not blocked';
  exception when unique_violation then
    if sqlerrm <> 'PRINTLAB_USERNAME_UNAVAILABLE' then raise; end if;
  end;

  begin
    perform public.set_managed_user_active('32000000-0000-4000-8000-000000000001', false);
    raise exception 'Owner self-deactivation was not blocked';
  exception when sqlstate '42501' then
    if sqlerrm <> 'PRINTLAB_OWNER_SELF_DEACTIVATION_DENIED' then raise; end if;
  end;

  begin
    perform public.replace_managed_user_permissions('32000000-0000-4000-8000-000000000001', '{}'::text[]);
    raise exception 'Last-manager permission removal was not blocked';
  exception when sqlstate '42501' then
    if sqlerrm <> 'PRINTLAB_LAST_MANAGER_PROTECTED' then raise; end if;
  end;

  codes := public.replace_managed_user_permissions(
    '32000000-0000-4000-8000-000000000002',
    array['users.manage', 'audit.view']
  );
  if codes <> array['audit.view', 'users.manage'] then
    raise exception 'Permission replacement was not normalized';
  end if;

  begin
    perform public.replace_managed_user_permissions('32000000-0000-4000-8000-000000000001', '{}'::text[]);
    raise exception 'Owner demotion without verified successor was not blocked';
  exception when sqlstate '42501' then
    if sqlerrm <> 'PRINTLAB_VERIFIED_MANAGER_SUCCESSOR_REQUIRED' then raise; end if;
  end;

  revoked := public.revoke_user_sessions('32000000-0000-4000-8000-000000000003', 'owner_requested');
  if revoked <> 1 then raise exception 'Owner session revocation count mismatch'; end if;
end;
$$;

reset role;
insert into auth.mfa_factors (
  id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret
) values (
  '34000000-0000-4000-8000-000000000002',
  '32000000-0000-4000-8000-000000000002',
  'Slice 3 verified authenticator', 'totp', 'verified', now(), now(), 'TEST-ONLY-NOT-A-REAL-SECRET'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000001","session_id":"33000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare codes text[];
begin
  codes := public.replace_managed_user_permissions(
    '32000000-0000-4000-8000-000000000001', array['audit.view']
  );
  if codes <> array['audit.view'] then
    raise exception 'Owner demotion with verified successor failed';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000002","session_id":"33000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$
begin
  if not public.set_managed_user_active('32000000-0000-4000-8000-000000000003', false) then
    raise exception 'Manager failed to deactivate another user';
  end if;
  if not public.set_managed_user_active('32000000-0000-4000-8000-000000000003', true) then
    raise exception 'Manager failed to reactivate another user';
  end if;
  perform public.replace_managed_user_permissions(
    '32000000-0000-4000-8000-000000000002', array['users.manage']
  );
  if exists (
    select 1 from public.list_managed_users() managed_user
    where managed_user.user_reference = '32000000-0000-4000-8000-000000000002'
      and 'audit.view' = any(managed_user.permission_codes)
  ) then
    raise exception 'Independent permission removal failed';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000003","session_id":"33000000-0000-4000-8000-000000000003","aal":"aal2"}';
do $$
begin
  if (select count(*) from public.material_products) <> 0 then
    raise exception 'Owner-revoked session retained Suite access';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from public.security_audit_events where action_code in (
    'permissions.replaced', 'account.deactivated', 'account.activated', 'account.created'
  )) < 6 then
    raise exception 'Owner lifecycle audit evidence is incomplete';
  end if;
end;
$$;
rollback;
