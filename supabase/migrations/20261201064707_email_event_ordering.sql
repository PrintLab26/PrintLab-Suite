-- Brevo timestamps are second-resolution; use a stable tie-breaker for equal timestamps.
create or replace function public.record_email_provider_event(p_message_id text,p_recipient text,p_event text,p_occurred_at timestamptz,p_attempt uuid default null) returns boolean language plpgsql security definer set search_path='' as $$
declare chosen public.email_outbox%rowtype; new_status text; new_rank integer; old_rank integer;
begin
  if p_event is null or p_event not in ('accepted','delivered','delayed','soft_bounce','hard_bounce','blocked','complaint','provider_error') or p_occurred_at is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_EMAIL_EVENT'; end if;
  select * into chosen from public.email_outbox o where o.provider_message_id=p_message_id and cardinality(o.recipient_addresses)=1 and lower(o.recipient_addresses[1])=lower(p_recipient) for update;
  if not found and p_attempt is not null then
    select o.* into chosen from public.email_outbox o where o.provider_message_id is null and o.status in ('processing','needs_review') and cardinality(o.recipient_addresses)=1 and lower(o.recipient_addresses[1])=lower(p_recipient)
      and exists(select 1 from public.email_delivery_attempts a where a.outbox_id=o.id and a.result_code='started' and a.safe_response->>'attempt'=p_attempt::text) for update;
  end if;
  if not found then return false; end if;
  insert into app_private.email_provider_events(outbox_id,event_type,occurred_at) values(chosen.id,p_event,p_occurred_at) on conflict do nothing;
  new_status:=case p_event when 'accepted' then 'accepted' when 'delivered' then 'delivered' when 'delayed' then 'delayed' when 'soft_bounce' then 'delayed' when 'hard_bounce' then 'failed' when 'blocked' then 'blocked' when 'provider_error' then 'needs_review' else 'complaint' end;
  new_rank:=case p_event when 'accepted' then 1 when 'delayed' then 2 when 'soft_bounce' then 2 when 'delivered' then 3 when 'hard_bounce' then 4 when 'provider_error' then 4 when 'blocked' then 5 else 6 end;
  old_rank:=case chosen.final_result_code when 'accepted' then 1 when 'delayed' then 2 when 'soft_bounce' then 2 when 'delivered' then 3 when 'hard_bounce' then 4 when 'provider_error' then 4 when 'blocked' then 5 when 'complaint' then 6 else 0 end;
  if chosen.provider_event_at is null or p_occurred_at>chosen.provider_event_at or (p_occurred_at=chosen.provider_event_at and new_rank>old_rank) then
    update public.email_outbox set status=new_status,provider_message_id=coalesce(provider_message_id,p_message_id),provider_event_at=p_occurred_at,final_result_code=p_event,active_attempt=null where id=chosen.id;
  end if;
  return true;
end $$;
