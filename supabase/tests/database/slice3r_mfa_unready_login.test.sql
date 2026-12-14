-- A recovery awaiting provider repair must never fall back to ordinary login.
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values ('8a510000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mfa-unready-fixture@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username, display_name)
values ('8a510000-0000-4000-8000-000000000001', 'mfa.unready.fixture', 'mfa.unready.fixture', 'MFA unready fixture');
insert into auth.sessions (id, user_id, created_at, updated_at, aal)
values ('8b510000-0000-4000-8000-000000000001', '8a510000-0000-4000-8000-000000000001', now(), now(), 'aal1');
do $$
declare case_id uuid;
begin
  case_id := app_private.create_recovery_case('8a510000-0000-4000-8000-000000000001', 'mfa_recovery', null, null);
  insert into public.mfa_recovery_details (recovery_case_id, lost_factor_id, remaining_factor_required)
  values (case_id, '8c510000-0000-4000-8000-000000000001', false);
  begin
    perform public.bind_mfa_recovery_sign_in('8a510000-0000-4000-8000-000000000001', '8b510000-0000-4000-8000-000000000001');
    raise exception 'pending provider cleanup incorrectly allowed ordinary fallback';
  exception when object_not_in_prerequisite_state then
    if sqlerrm <> 'PRINTLAB_RECOVERY_UNAVAILABLE' then raise; end if;
  end;
  if not app_private.transition_recovery_case(case_id, 'pending', 'provider_cleanup_required', 'provider_operation_failed') then raise exception 'failed to prepare provider cleanup'; end if;
  begin
    perform public.bind_mfa_recovery_sign_in('8a510000-0000-4000-8000-000000000001', '8b510000-0000-4000-8000-000000000001');
    raise exception 'provider repair state incorrectly allowed ordinary fallback';
  exception when object_not_in_prerequisite_state then
    if sqlerrm <> 'PRINTLAB_RECOVERY_UNAVAILABLE' then raise; end if;
  end;
end;
$$;
rollback;
