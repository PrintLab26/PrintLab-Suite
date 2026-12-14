-- Execute inside a rollback transaction in the fake-data Development project.
do $$
declare owner_id uuid; old_id uuid; new_id uuid;
  old_digest bytea := extensions.digest('old-fake','sha256');
  new_digest bytea := extensions.digest('new-fake','sha256');
begin
  select owner_user_id into strict owner_id from public.designated_owner_account;
  update public.user_profiles set is_active=true where user_id=owner_id;
  old_id := app_private.begin_provider_admin_recovery(owner_id,old_digest,'TESTREF01');
  perform public.mark_owner_break_glass_provider_cleanup(old_id,false);
  begin
    perform app_private.retry_provider_admin_recovery(owner_id,extensions.gen_random_uuid(),new_digest,'TESTREF02');
    raise exception 'Wrong case accepted';
  exception when insufficient_privilege then null;
  end;
  new_id := app_private.retry_provider_admin_recovery(owner_id,old_id,new_digest,'TESTREF02');
  if not exists(select 1 from public.account_recovery_cases where id=old_id and recovery_state='superseded')
     or not exists(select 1 from public.account_recovery_cases where id=new_id and recovery_state='pending')
     or exists(select 1 from public.inspect_owner_break_glass_password(old_digest))
     or exists(select 1 from public.inspect_owner_break_glass_password(new_digest)) then
    raise exception 'Retry state or cleanup gate incorrect';
  end if;
  if has_function_privilege('service_role','app_private.retry_provider_admin_recovery(uuid,uuid,bytea,text)','EXECUTE') then
    raise exception 'Administrator retry exposed to service role';
  end if;
  begin
    perform app_private.retry_provider_admin_recovery(owner_id,old_id,new_digest,'TESTREF03');
    raise exception 'Retry replay accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
