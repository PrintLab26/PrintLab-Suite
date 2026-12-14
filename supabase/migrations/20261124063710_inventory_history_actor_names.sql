-- Return only display names attached to requested inventory movements.
create function app_private.inventory_history_actor_names(movement_ids bigint[])
returns table (movement_id bigint, display_name text)
language sql stable security definer set search_path = ''
as $$
  select movement.id, profile.display_name
  from public.inventory_movements movement
  join public.user_profiles profile on profile.user_id = movement.actor_user_id
  where auth.uid() is not null
    and app_private.current_session_meets_assurance()
    and cardinality(movement_ids) <= 20
    and movement.id = any(movement_ids);
$$;
revoke all on function app_private.inventory_history_actor_names(bigint[]) from public, anon, authenticated;
grant execute on function app_private.inventory_history_actor_names(bigint[]) to authenticated;

create function public.inventory_history_actor_names(movement_ids bigint[])
returns table (movement_id bigint, display_name text)
language sql stable security invoker set search_path = ''
as $$
  select * from app_private.inventory_history_actor_names(movement_ids);
$$;
revoke all on function public.inventory_history_actor_names(bigint[]) from public, anon, authenticated;
grant execute on function public.inventory_history_actor_names(bigint[]) to authenticated;
