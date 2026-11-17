-- Make deliberate no-browser-access boundaries explicit to policy tooling.
create policy email_outbox_deny_direct_access
on public.email_outbox for all to anon, authenticated
using (false) with check (false);

create policy email_delivery_attempts_deny_direct_access
on public.email_delivery_attempts for all to anon, authenticated
using (false) with check (false);

-- PostgreSQL does not create indexes automatically for foreign keys.
create index technical_events_actor_user_id_idx
  on public.technical_events (actor_user_id)
  where actor_user_id is not null;

create index inventory_movements_actor_user_id_idx
  on public.inventory_movements (actor_user_id)
  where actor_user_id is not null;
