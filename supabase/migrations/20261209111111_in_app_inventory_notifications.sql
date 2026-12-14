-- D-166: preserve existing outbox records and stop new inventory emails.
create or replace function app_private.queue_low_stock_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  return new;
end $$;

create or replace function app_private.queue_receipt_variance_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  return new;
end $$;

create or replace function public.queue_inventory_delivery_emails(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path='' as $$
begin
  return 0;
end $$;

-- Reject direct insertions of the known inventory event types as a backstop.
create function app_private.prevent_inventory_email_enqueue() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.event_type in ('low_stock','receipt_variance','delivery_reminder','overdue_digest') then
    raise exception using errcode='42501',message='PRINTLAB_INVENTORY_EMAIL_DISABLED';
  end if;
  return new;
end $$;
create trigger prevent_inventory_email_enqueue before insert on public.email_outbox
for each row execute function app_private.prevent_inventory_email_enqueue();
revoke all on function app_private.prevent_inventory_email_enqueue() from public,anon,authenticated;
