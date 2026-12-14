-- Correct Slice 3R-4's failed-attempt path for the empty search_path.
-- The constant global-counter digest is non-secret; source identities remain
-- represented only by the Edge Function's keyed HMAC digest.

create or replace function public.begin_owner_break_glass(
  p_normalized_username text,
  p_pack_identifier text,
  p_verifier_digest bytea,
  p_source_digest bytea,
  p_capability_digest bytea
) returns table (recovery_case_id uuid, target_user_id uuid, capability_expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid; consumed_owner uuid; created_case uuid; capability_expiry timestamptz := now() + interval '30 minutes';
  source_bucket timestamptz := date_trunc('minute', now()) - make_interval(mins => extract(minute from now())::int % 15);
  global_bucket timestamptz := date_trunc('hour', now()); source_count integer; global_count integer;
begin
  delete from public.break_glass_attempt_windows where expires_at <= now();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('printlab.break-glass.public', 0));
  select coalesce(max(failed_attempts), 0) into source_count from public.break_glass_attempt_windows
    where source_digest = p_source_digest and window_kind = 'source_15m' and expires_at > now();
  select coalesce(max(failed_attempts), 0) into global_count from public.break_glass_attempt_windows
    where window_kind = 'global_1h' and expires_at > now();
  if source_count >= 10 or global_count >= 60 then return; end if;

  select binding.owner_user_id into owner_id from public.designated_owner_account binding
  join public.user_profiles profile on profile.user_id = binding.owner_user_id
  where profile.normalized_username = p_normalized_username and profile.is_active;
  if owner_id is not null then
    consumed_owner := app_private.consume_break_glass_pack(p_pack_identifier, p_verifier_digest);
  end if;
  if consumed_owner is null or consumed_owner <> owner_id then
    insert into public.break_glass_attempt_windows values
      (p_source_digest, 'source_15m', source_bucket, 1, source_bucket + interval '15 minutes')
      on conflict (source_digest, window_kind, window_started_at) do update
        set failed_attempts = public.break_glass_attempt_windows.failed_attempts + 1;
    insert into public.break_glass_attempt_windows values
      (extensions.digest('global', 'sha256'), 'global_1h', global_bucket, 1, global_bucket + interval '1 hour')
      on conflict (source_digest, window_kind, window_started_at) do update
        set failed_attempts = public.break_glass_attempt_windows.failed_attempts + 1;
    perform public.append_security_audit_event(null, 'attempted_account', 'break_glass.use', 'failed',
      'username', p_normalized_username, jsonb_build_object('reason', 'generic_failure'));
    return;
  end if;

  created_case := app_private.create_recovery_case(owner_id, 'owner_break_glass', capability_expiry, null);
  insert into public.owner_break_glass_details (recovery_case_id) values (created_case);
  insert into public.session_revocations (session_id, user_id, revoked_by, reason_code)
    select id, user_id, null, 'break_glass' from auth.sessions where user_id = owner_id
    on conflict (session_id) do nothing;
  perform app_private.create_recovery_capability(created_case, p_capability_digest,
    'replace_password', capability_expiry);
  perform public.append_security_audit_event(null, 'system', 'break_glass.use', 'succeeded',
    'recovery_case', created_case::text, jsonb_build_object('pack_identifier', p_pack_identifier));
  return query select created_case, owner_id, capability_expiry;
end;
$$;

revoke all on function public.begin_owner_break_glass(text, text, bytea, bytea, bytea)
  from public, anon, authenticated, service_role;
grant execute on function public.begin_owner_break_glass(text, text, bytea, bytea, bytea)
  to service_role;
