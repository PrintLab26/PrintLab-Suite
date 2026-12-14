-- Installed after 20261119170000 in the fake-data development project.
-- This file deliberately contains no readable key, password, MFA material, IP,
-- provider credential, or physical storage location.
begin;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name in ('break_glass_attempt_windows', 'owner_break_glass_details', 'break_glass_packs')
      and column_name in ('recovery_key', 'password', 'totp_secret', 'totp_code', 'ip_address', 'provider_token')
  ) then raise exception 'Break-glass tables expose a prohibited secret-bearing column'; end if;

  if has_table_privilege('anon', 'public.break_glass_attempt_windows', 'select')
     or has_table_privilege('authenticated', 'public.owner_break_glass_details', 'select')
     or has_table_privilege('service_role', 'public.break_glass_packs', 'select') then
    raise exception 'Break-glass state is directly readable';
  end if;

  if not exists (
    select 1 from pg_indexes where schemaname = 'public' and tablename = 'break_glass_packs'
      and indexname = 'break_glass_one_active_per_owner_idx'
  ) then raise exception 'One-active-pack concurrency guard is missing'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'begin_owner_break_glass' and p.prosecdef
  ) then raise exception 'Trusted public break-glass transition is missing'; end if;
end $$;

do $$
declare
  owner_id uuid;
  owner_username text;
  pack_id uuid;
  recovery_id uuid;
begin
  select binding.owner_user_id, profile.normalized_username into owner_id, owner_username
  from public.designated_owner_account binding
  join public.user_profiles profile on profile.user_id = binding.owner_user_id;
  update public.user_profiles set is_active = true where user_id = owner_id;
  pack_id := app_private.stage_break_glass_pack(
    owner_id, 'PLS-SQLFAILURE01', extensions.digest('synthetic-pack-key', 'sha256')
  );
  if not app_private.activate_break_glass_pack(pack_id) then
    raise exception 'Synthetic failure pack did not activate';
  end if;
  select started.recovery_case_id into recovery_id
  from public.begin_owner_break_glass(
    owner_username, 'PLS-SQLFAILURE01', extensions.digest('synthetic-pack-key', 'sha256'),
    extensions.digest('synthetic-source', 'sha256'), extensions.digest('synthetic-capability', 'sha256')
  ) started;
  if recovery_id is null or not public.mark_owner_break_glass_provider_cleanup(recovery_id, false) then
    raise exception 'Provider-failure transition did not lock recovery';
  end if;
  if not exists (
    select 1 from public.account_recovery_cases
    where id = recovery_id and recovery_state = 'provider_cleanup_required'
      and safe_result_code = 'provider_operation_failed'
  ) then raise exception 'Provider failure did not remain access-denied for trusted repair'; end if;
  if exists (
    select 1 from public.break_glass_packs
    where id = pack_id and pack_status <> 'consumed'
  ) then raise exception 'Provider failure restored a consumed pack'; end if;
end $$;

rollback;
