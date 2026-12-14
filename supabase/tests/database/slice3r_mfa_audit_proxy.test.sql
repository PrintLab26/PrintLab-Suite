-- D-138 audit proxy authorization: synthetic data only, transaction rolls back.
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values ('8a370000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mfa-audit-fixture@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username, display_name)
values ('8a370000-0000-4000-8000-000000000001', 'mfa.audit.fixture', 'mfa.audit.fixture', 'MFA audit fixture');
insert into auth.sessions (id, user_id, created_at, updated_at, aal)
values ('8b370000-0000-4000-8000-000000000001', '8a370000-0000-4000-8000-000000000001', now(), now(), 'aal1');
do $$
declare case_id uuid;
begin
  case_id := app_private.create_recovery_case('8a370000-0000-4000-8000-000000000001', 'mfa_recovery', null, null);
  if not app_private.transition_recovery_case(case_id, 'pending', 'recovery_only', null) then raise exception 'case transition failed'; end if;
  if not app_private.bind_recovery_session('8b370000-0000-4000-8000-000000000001', case_id) then raise exception 'session binding failed'; end if;
  if not public.record_mfa_recovery_attempt('8a370000-0000-4000-8000-000000000001', '8b370000-0000-4000-8000-000000000001', case_id, 'verification', 'failed') then raise exception 'valid recovery audit was rejected'; end if;
  if not exists (select 1 from public.security_audit_events where action_code = 'mfa_recovery.verification' and result_code = 'failed' and target_reference = case_id::text) then raise exception 'failure audit event missing'; end if;
  if public.record_mfa_recovery_attempt('8a370000-0000-4000-8000-000000000001', '8b370000-0000-4000-8000-000000000001', case_id, 'arbitrary', 'succeeded') then raise exception 'unknown audit action accepted'; end if;
  if public.record_mfa_recovery_attempt('8a370000-0000-4000-8000-000000000001', '8b370000-0000-4000-8000-000000000002', case_id, 'enrollment', 'succeeded') then raise exception 'wrong session accepted'; end if;
  insert into public.session_revocations (session_id, user_id, reason_code)
  values ('8b370000-0000-4000-8000-000000000001', '8a370000-0000-4000-8000-000000000001', 'mfa_reset');
  if public.record_mfa_recovery_attempt('8a370000-0000-4000-8000-000000000001', '8b370000-0000-4000-8000-000000000001', case_id, 'enrollment', 'succeeded') then raise exception 'revoked session accepted'; end if;
  if has_function_privilege('anon', 'public.record_mfa_recovery_attempt(uuid,uuid,uuid,text,text)', 'EXECUTE') or has_function_privilege('authenticated', 'public.record_mfa_recovery_attempt(uuid,uuid,uuid,text,text)', 'EXECUTE') then raise exception 'audit helper exposed publicly'; end if;
end;
$$;
rollback;
