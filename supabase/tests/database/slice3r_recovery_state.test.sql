-- Slice 3R-1 recovery-state assertions. All fake rows roll back.
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('3a000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3r-owner@example.invalid', '', now(), now()),
  ('3a000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'slice3r-user@example.invalid', '', now(), now());

insert into public.user_profiles (user_id, username, normalized_username, display_name)
values
  ('3a000000-0000-4000-8000-000000000001', 'slice3r.owner', 'slice3r.owner', 'Slice 3R Owner'),
  ('3a000000-0000-4000-8000-000000000002', 'slice3r.user', 'slice3r.user', 'Slice 3R User');

insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values
  ('3b000000-0000-4000-8000-000000000001', '3a000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal2'),
  ('3b000000-0000-4000-8000-000000000002', '3a000000-0000-4000-8000-000000000002', now(), now(), now(), 'aal2');

insert into public.session_access_contexts (session_id, user_id, access_mode)
values
  ('3b000000-0000-4000-8000-000000000001', '3a000000-0000-4000-8000-000000000001', 'named_onsite'),
  ('3b000000-0000-4000-8000-000000000002', '3a000000-0000-4000-8000-000000000002', 'named_remote');

do $$
declare
  first_case uuid;
  active_case uuid;
  expired_case uuid;
  consumed_case uuid;
  first_pack uuid;
  second_pack uuid;
  consumed_owner uuid;
begin
  first_case := app_private.create_recovery_case(
    '3a000000-0000-4000-8000-000000000002', 'password_reset', now() + interval '24 hours',
    '3a000000-0000-4000-8000-000000000001'
  );
  active_case := app_private.create_recovery_case(
    '3a000000-0000-4000-8000-000000000002', 'mfa_recovery', now() + interval '2 hours',
    '3a000000-0000-4000-8000-000000000001'
  );

  if not exists (
    select 1 from public.account_recovery_cases
    where id = first_case and recovery_state = 'superseded'
      and safe_result_code = 'superseded_by_new_case' and completed_at is not null
  ) then raise exception 'A newer recovery case did not supersede the prior unfinished case'; end if;

  begin
    insert into public.account_recovery_cases (
      target_user_id, recovery_kind, expires_at
    ) values (
      '3a000000-0000-4000-8000-000000000002', 'password_reset', now() + interval '1 hour'
    );
    raise exception 'Concurrent-case invariant accepted a second unfinished case';
  exception when unique_violation then null;
  end;

  perform app_private.create_recovery_capability(
    active_case, decode(repeat('11', 32), 'hex'), 'replace_totp', now() + interval '30 minutes'
  );
  consumed_case := app_private.consume_recovery_capability(
    decode(repeat('11', 32), 'hex'), 'replace_totp'
  );
  if consumed_case is distinct from active_case then
    raise exception 'Valid recovery capability was not consumed';
  end if;
  if app_private.consume_recovery_capability(
    decode(repeat('11', 32), 'hex'), 'replace_totp'
  ) is not null then raise exception 'Recovery capability replay succeeded'; end if;

  expired_case := app_private.create_recovery_case(
    '3a000000-0000-4000-8000-000000000001', 'password_reset', now() + interval '1 hour', null
  );
  insert into public.recovery_capabilities (
    recovery_case_id, capability_digest, capability_purpose, created_at, expires_at
  ) values (
    expired_case, decode(repeat('22', 32), 'hex'), 'replace_password',
    now() - interval '2 hours', now() - interval '1 hour'
  );
  if app_private.consume_recovery_capability(
    decode(repeat('22', 32), 'hex'), 'replace_password'
  ) is not null then raise exception 'Expired recovery capability was consumed'; end if;

  if not app_private.bind_recovery_session(
    '3b000000-0000-4000-8000-000000000002', active_case
  ) then raise exception 'Recovery session binding failed'; end if;

  first_pack := app_private.stage_break_glass_pack(
    '3a000000-0000-4000-8000-000000000001', 'PLS-3R1PACK01', decode(repeat('33', 32), 'hex')
  );
  if not app_private.activate_break_glass_pack(first_pack) then
    raise exception 'First break-glass pack activation failed';
  end if;
  second_pack := app_private.stage_break_glass_pack(
    '3a000000-0000-4000-8000-000000000001', 'PLS-3R1PACK02', decode(repeat('44', 32), 'hex')
  );
  if (select count(*) from public.break_glass_packs where pack_status = 'active') <> 1 then
    raise exception 'Staging a replacement invalidated the confirmed active pack';
  end if;
  if not app_private.activate_break_glass_pack(second_pack) then
    raise exception 'Replacement break-glass pack activation failed';
  end if;
  if not exists (
    select 1 from public.break_glass_packs where id = first_pack and pack_status = 'invalidated'
  ) then raise exception 'Replacement activation did not invalidate the prior active pack'; end if;

  consumed_owner := app_private.consume_break_glass_pack(
    'PLS-3R1PACK02', decode(repeat('44', 32), 'hex')
  );
  if consumed_owner is distinct from '3a000000-0000-4000-8000-000000000001'::uuid then
    raise exception 'Valid break-glass pack was not consumed';
  end if;
  if app_private.consume_break_glass_pack(
    'PLS-3R1PACK02', decode(repeat('44', 32), 'hex')
  ) is not null then raise exception 'Break-glass pack replay succeeded'; end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name in ('account_recovery_cases', 'recovery_capabilities', 'break_glass_packs')
      and (
        column_name ~ '(password|token|secret|recovery_key|raw_ip|physical_location)'
        or data_type in ('json', 'jsonb')
      )
  ) then raise exception 'Recovery storage exposes a prohibited secret-bearing field'; end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"3a000000-0000-4000-8000-000000000002","session_id":"3b000000-0000-4000-8000-000000000002","aal":"aal2"}';

do $$
begin
  if (select count(*) from public.material_products) <> 0 then
    raise exception 'Recovery-only session unexpectedly read operational data';
  end if;
  if (select count(*) from public.get_my_access_context()) <> 0 then
    raise exception 'Recovery-only session unexpectedly received ordinary access context';
  end if;
  begin
    perform count(*) from public.account_recovery_cases;
    raise exception 'Authenticated user unexpectedly read recovery cases directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform app_private.create_recovery_case(
      '3a000000-0000-4000-8000-000000000002', 'password_reset', now() + interval '1 hour', null
    );
    raise exception 'Authenticated user unexpectedly invoked a trusted recovery transition';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
do $$
begin
  if not app_private.current_session_is_recovery_authorized() then
    raise exception 'Bound recovery-only session did not pass the dedicated recovery gate';
  end if;
end;
$$;
rollback;
