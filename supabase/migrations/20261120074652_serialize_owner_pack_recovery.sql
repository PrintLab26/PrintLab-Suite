-- Serialize pack replacement with recovery starts for the designated owner.
create or replace function public.stage_owner_break_glass_pack(
  p_owner_user_id uuid, p_owner_session_id uuid, p_pack_identifier text, p_verifier_digest bytea
) returns uuid language plpgsql security definer set search_path = '' as $$
declare staged_id uuid; invalidated record;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.recovery.user.' || p_owner_user_id::text, 0)
  );
  if not app_private.trusted_manager_session(p_owner_user_id, p_owner_session_id)
     or not exists (select 1 from public.designated_owner_account where owner_user_id = p_owner_user_id)
     or exists (select 1 from public.account_recovery_cases
       where target_user_id = p_owner_user_id and app_private.recovery_state_is_unfinished(recovery_state)) then
    raise exception using errcode = '42501', message = 'PRINTLAB_BREAK_GLASS_DENIED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('printlab.break-glass.owner.' || p_owner_user_id::text, 0)
  );
  for invalidated in
    update public.break_glass_packs set pack_status = 'invalidated', invalidated_at = now()
    where owner_user_id = p_owner_user_id and pack_status in ('active', 'pending_confirmation')
    returning id, pack_identifier
  loop
    perform public.append_security_audit_event(p_owner_user_id, 'named_user',
      'break_glass.pack_invalidated', 'succeeded', 'break_glass_pack',
      invalidated.pack_identifier, jsonb_build_object('pack_id', invalidated.id));
  end loop;
  staged_id := app_private.stage_break_glass_pack(p_owner_user_id, p_pack_identifier, p_verifier_digest);
  perform public.append_security_audit_event(p_owner_user_id, 'named_user',
    'break_glass.pack_generated', 'succeeded', 'break_glass_pack', p_pack_identifier,
    jsonb_build_object('pack_id', staged_id));
  return staged_id;
end;
$$;
