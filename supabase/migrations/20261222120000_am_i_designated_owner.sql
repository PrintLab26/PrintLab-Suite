-- D-209: tells the signed-in user only whether they themselves are the
-- designated owner, so the app can offer the owner recovery pack link to the
-- owner alone. It reveals nothing about any other account and changes nothing.
-- The owner pack function still checks for itself with MFA.
create or replace function public.am_i_designated_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select app_private.current_session_is_authorized())
    and exists (
      select 1
      from public.designated_owner_account owner_account
      where owner_account.owner_user_id = (select auth.uid())
    );
$$;

revoke all on function public.am_i_designated_owner() from public, anon, authenticated;
grant execute on function public.am_i_designated_owner() to authenticated;
