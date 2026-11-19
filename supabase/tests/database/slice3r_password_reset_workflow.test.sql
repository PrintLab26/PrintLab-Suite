-- Slice 3R-2 password-reset workflow assertions. All fake rows roll back.
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('4a000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3r2-owner@example.invalid', '', now(), now()),
  ('4a000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3r2-user@example.invalid', '', now(), now());

insert into public.user_profiles (user_id, username, normalized_username, display_name)
values
  ('4a000000-0000-4000-8000-000000000001', 'slice3r2.owner', 'slice3r2.owner', 'Slice 3R2 Owner'),
  ('4a000000-0000-4000-8000-000000000002', 'slice3r2.user', 'slice3r2.user', 'Slice 3R2 User');

insert into public.user_permissions (user_id, permission_code, granted_by)
values ('4a000000-0000-4000-8000-000000000001', 'users.manage', '4a000000-0000-4000-8000-000000000001');

insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values
  ('4b000000-0000-4000-8000-000000000001', '4a000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal2'),
  ('4b000000-0000-4000-8000-000000000002', '4a000000-0000-4000-8000-000000000002', now(), now(), now(), 'aal1'),
  ('4b000000-0000-4000-8000-000000000003', '4a000000-0000-4000-8000-000000000002', now(), now(), now(), 'aal1');

insert into public.session_access_contexts (session_id, user_id, access_mode)
values
  ('4b000000-0000-4000-8000-000000000001', '4a000000-0000-4000-8000-000000000001', 'named_remote'),
  ('4b000000-0000-4000-8000-000000000002', '4a000000-0000-4000-8000-000000000002', 'named_onsite');

do $$
declare
  reset_case uuid;
  reset_expiry timestamptz;
  capability_expiry timestamptz;
  claimed_case uuid;
  claimed_user uuid;
begin
  select started.recovery_case_id, started.expires_at
  into reset_case, reset_expiry
  from public.begin_password_reset(
    '4a000000-0000-4000-8000-000000000001',
    '4b000000-0000-4000-8000-000000000001',
    '4a000000-0000-4000-8000-000000000002',
    'known_phone'
  ) started;

  if reset_case is null or reset_expiry < now() + interval '23 hours 59 minutes' then
    raise exception 'Password reset did not create a 24-hour case';
  end if;
  if not public.password_reset_blocks_ordinary_sign_in('4a000000-0000-4000-8000-000000000002') then
    raise exception 'Pending password reset did not block ordinary sign-in';
  end if;
  if (select count(*) from public.session_revocations
      where user_id = '4a000000-0000-4000-8000-000000000002'
        and reason_code = 'password_reset') <> 2 then
    raise exception 'Password reset did not immediately revoke every existing Suite session';
  end if;

  select redeemed.recovery_case_id, redeemed.capability_expires_at
  into claimed_case, capability_expiry
  from public.redeem_password_reset(
    '4a000000-0000-4000-8000-000000000002',
    '4b000000-0000-4000-8000-000000000003',
    decode(repeat('55', 32), 'hex')
  ) redeemed;
  if claimed_case is distinct from reset_case then
    raise exception 'Temporary-password use did not enter recovery-only state';
  end if;
  if capability_expiry > now() + interval '30 minutes 1 second'
     or capability_expiry < now() + interval '29 minutes 59 seconds' then
    raise exception 'Recovery capability does not use the approved 30-minute window';
  end if;
  if not exists (
    select 1 from public.session_revocations
    where session_id = '4b000000-0000-4000-8000-000000000003'
      and reason_code = 'password_reset'
  ) then raise exception 'Recovery provider session was not denied Suite access'; end if;

  select claim.recovery_case_id, claim.target_user_id
  into claimed_case, claimed_user
  from public.claim_password_replacement(decode(repeat('55', 32), 'hex')) claim;
  if claimed_case is distinct from reset_case
     or claimed_user is distinct from '4a000000-0000-4000-8000-000000000002'::uuid then
    raise exception 'Valid recovery capability was not claimed';
  end if;
  if exists (
    select 1 from public.claim_password_replacement(decode(repeat('55', 32), 'hex'))
  ) then raise exception 'Recovery capability replay succeeded'; end if;

  if not public.complete_password_replacement(reset_case, claimed_user) then
    raise exception 'Password replacement did not complete the recovery case';
  end if;
  if not exists (
    select 1 from public.account_recovery_cases
    where id = reset_case and recovery_state = 'completed'
      and safe_result_code = 'completed' and completed_at is not null
  ) then raise exception 'Completed password recovery state was not recorded'; end if;
  if public.password_reset_blocks_ordinary_sign_in('4a000000-0000-4000-8000-000000000002') then
    raise exception 'Completed password reset did not restore fresh ordinary sign-in eligibility';
  end if;
end;
$$;

rollback;
