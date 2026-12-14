-- Development-only retry; production use requires separate release review.
-- Replaces only the specified unfinished administrator case in one transaction;
-- the operator must first ensure the earlier provider operation has stopped.
create or replace function app_private.retry_provider_admin_recovery(
  p_owner_id uuid, p_previous_case_id uuid, p_capability_digest bytea, p_reason_reference text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare new_case uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.recovery.user.' || p_owner_id::text, 0)
  );
  update public.account_recovery_cases
    set recovery_state = 'superseded', completed_at = now(), safe_result_code = 'superseded_by_new_case'
    where id = p_previous_case_id and target_user_id = p_owner_id
      and recovery_kind = 'provider_admin_recovery'
      and recovery_state in ('pending', 'provider_cleanup_required', 'recovery_only');
  if not found then
    raise exception using errcode = '42501', message = 'PRINTLAB_RECOVERY_DENIED';
  end if;
  new_case := app_private.begin_provider_admin_recovery(p_owner_id, p_capability_digest, p_reason_reference);
  perform public.append_security_audit_event(null, 'system', 'provider_admin.recovery_retried',
    'succeeded', 'recovery_case', new_case::text,
    jsonb_build_object('previous_case_id', p_previous_case_id));
  return new_case;
end;
$$;
revoke all on function app_private.retry_provider_admin_recovery(uuid, uuid, bytea, text)
  from public, anon, authenticated, service_role;
