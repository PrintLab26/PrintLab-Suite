-- D-149: the designated owner alone may open the in-memory CSV review.
create function app_private.import_preview_access() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not coalesce(app_private.current_session_is_authorized(), false)
      or not exists(select 1 from public.designated_owner_account where owner_user_id = auth.uid()) then 'denied'
    when coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then 'challenge'
    else 'ready' end;
$$;
create function public.import_preview_access() returns text
language sql stable security invoker set search_path = '' as $$
  select app_private.import_preview_access();
$$;
revoke all on function app_private.import_preview_access(), public.import_preview_access() from public, anon, authenticated;
grant execute on function app_private.import_preview_access(), public.import_preview_access() to authenticated;
