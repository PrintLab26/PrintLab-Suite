-- Run inside a rollback transaction after installing the migrations in the
-- fake-data Development database. Never run against a real owner.
do $$
declare
  owner_id uuid;
  case_id uuid;
  digest bytea := extensions.digest('fake-capability', 'sha256');
begin
  select owner_user_id into strict owner_id from public.designated_owner_account;
  update public.user_profiles set is_active = true where user_id = owner_id;
  case_id := app_private.begin_provider_admin_recovery(owner_id, digest, 'TESTREF01');
  if not exists (select 1 from public.account_recovery_cases
    where id = case_id and recovery_kind = 'provider_admin_recovery'
      and expires_at = 'infinity'::timestamptz) then
    raise exception 'Administrator recovery case missing or automatically expiring';
  end if;
  if has_function_privilege('service_role', 'app_private.begin_provider_admin_recovery(uuid,bytea,text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'app_private.begin_provider_admin_recovery(uuid,bytea,text)', 'EXECUTE')
     or has_function_privilege('anon', 'app_private.begin_provider_admin_recovery(uuid,bytea,text)', 'EXECUTE') then
    raise exception 'Administrator entry point exposed';
  end if;
  if exists (select 1 from public.inspect_owner_break_glass_password(digest)) then
    raise exception 'Password step is available before provider cleanup';
  end if;
  begin
    perform public.bind_owner_break_glass_sign_in(owner_id, extensions.gen_random_uuid());
    raise exception 'Unready sign-in was accepted';
  exception when sqlstate '55000' then null;
  end;
  begin
    perform app_private.begin_provider_admin_recovery(owner_id, digest, 'TESTREF02');
    raise exception 'Duplicate administrator case was accepted';
  exception when insufficient_privilege then null;
  end;
  if not public.mark_owner_break_glass_provider_cleanup(case_id, true)
     or not exists (select 1 from public.inspect_owner_break_glass_password(digest)) then
    raise exception 'Password step unavailable after provider cleanup';
  end if;
  if not public.mark_owner_break_glass_provider_cleanup(case_id, false) then
    raise exception 'Failed cleanup did not lock the case';
  end if;
  if not exists (select 1 from public.technical_events
      where error_code = 'RECOVERY_PROVIDER_CLEANUP_FAILED' and severity = 'critical'
        and safe_context->>'recovery_case_id' = case_id::text)
     or exists (select 1 from public.inspect_owner_break_glass_password(digest)) then
    raise exception 'Cleanup failure did not record Critical and deny recovery';
  end if;
end $$;
