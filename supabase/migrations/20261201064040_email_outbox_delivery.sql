-- D-109/D-147: a lost response or abandoned claim is never automatically resent.
create or replace function public.enqueue_email(
  deterministic_key text,event_type text,recipient_addresses text[],template_key text,safe_payload jsonb default '{}'::jsonb,available_at timestamptz default now()
) returns bigint language plpgsql security definer set search_path='' as $$
declare existing public.email_outbox%rowtype; created bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(deterministic_key,0));
  select * into existing from public.email_outbox o where o.deterministic_key=enqueue_email.deterministic_key;
  if found then
    if existing.event_type is distinct from event_type or existing.recipient_addresses is distinct from recipient_addresses or existing.template_key is distinct from template_key or existing.safe_payload is distinct from coalesce(safe_payload,'{}'::jsonb) then raise exception using errcode='22023',message='PRINTLAB_EMAIL_KEY_CONFLICT'; end if;
    return existing.id;
  end if;
  insert into public.email_outbox(deterministic_key,event_type,recipient_addresses,template_key,safe_payload,available_at) values(deterministic_key,event_type,recipient_addresses,template_key,coalesce(safe_payload,'{}'::jsonb),available_at) returning id into created;
  return created;
end $$;

alter table public.email_outbox drop constraint email_outbox_status;
alter table public.email_outbox add constraint email_outbox_status check (status in ('pending','processing','accepted','delivered','delayed','failed','blocked','suppressed','complaint','needs_review')),
  add column active_attempt uuid, add column attempt_started_at timestamptz, add column provider_event_at timestamptz;

create table app_private.email_provider_events (
  outbox_id bigint not null references public.email_outbox(id),
  event_type text not null,
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  primary key(outbox_id,event_type,occurred_at)
);
revoke all on app_private.email_provider_events from public,anon,authenticated;

create function public.record_email_provider_event(p_message_id text,p_recipient text,p_event text,p_occurred_at timestamptz,p_attempt uuid default null) returns boolean language plpgsql security definer set search_path='' as $$
declare chosen public.email_outbox%rowtype; new_status text;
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
  if chosen.provider_event_at is null or p_occurred_at>chosen.provider_event_at then
    update public.email_outbox set status=new_status,provider_message_id=coalesce(provider_message_id,p_message_id),provider_event_at=p_occurred_at,final_result_code=p_event,active_attempt=null where id=chosen.id;
  end if;
  return true;
end $$;
revoke all on function public.record_email_provider_event(text,text,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.record_email_provider_event(text,text,text,timestamptz,uuid) to service_role;

create function public.claim_email_outbox(p_attempt uuid) returns setof public.email_outbox
language plpgsql security definer set search_path='' as $$
declare chosen public.email_outbox%rowtype;
begin
  if p_attempt is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_EMAIL_ATTEMPT'; end if;
  update public.email_outbox set status='needs_review',final_result_code='worker_interrupted',active_attempt=null where status='processing' and attempt_started_at < now()-interval '10 minutes';
  select * into chosen from public.email_outbox where status='pending' and available_at<=now() order by available_at,id for update skip locked limit 1;
  if not found then return; end if;
  if cardinality(chosen.recipient_addresses)<>1 then
    update public.email_outbox set status='needs_review',final_result_code='recipient_count' where id=chosen.id;
    return;
  end if;
  update public.email_outbox set status='processing',active_attempt=p_attempt,attempt_started_at=now() where id=chosen.id returning * into chosen;
  insert into public.email_delivery_attempts(outbox_id,provider_name,result_code,safe_response) values(chosen.id,'transactional','started',pg_catalog.jsonb_build_object('attempt',p_attempt));
  return next chosen;
end $$;

create function public.finish_email_outbox(p_id bigint,p_attempt uuid,p_result text,p_provider text,p_message_id text default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare chosen public.email_outbox%rowtype;
begin
  if p_result is null or p_result not in ('accepted','confirmed_failure','uncertain') or p_provider is null or pg_catalog.btrim(p_provider)='' or (p_result='accepted' and nullif(pg_catalog.btrim(p_message_id),'') is null) then raise exception using errcode='22023',message='PRINTLAB_INVALID_EMAIL_RESULT'; end if;
  select * into chosen from public.email_outbox where id=p_id for update;
  if not found or chosen.status<>'processing' or chosen.active_attempt is distinct from p_attempt then return false; end if;
  insert into public.email_delivery_attempts(outbox_id,completed_at,provider_name,provider_message_id,result_code,safe_response)
    values(p_id,now(),p_provider,case when p_result='accepted' then p_message_id end,p_result,pg_catalog.jsonb_build_object('attempt',p_attempt));
  update public.email_outbox set status=case p_result when 'accepted' then 'accepted' when 'confirmed_failure' then 'failed' else 'needs_review' end,
    provider_message_id=case when p_result='accepted' then p_message_id else null end,final_result_code=p_result,completed_at=now(),active_attempt=null where id=p_id;
  return true;
end $$;

create function public.retry_confirmed_email_failure(p_id bigint) returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.email_outbox set status='pending',available_at=now(),completed_at=null where id=p_id and status='failed' and final_result_code='confirmed_failure';
  return found;
end $$;

create function app_private.review_uncertain_email(p_id bigint,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if nullif(pg_catalog.btrim(p_reason),'') is null then raise exception using errcode='22023',message='PRINTLAB_REASON_REQUIRED'; end if;
  update public.email_outbox set status='pending',available_at=now(),completed_at=null,final_result_code='reviewer_approved_resend' where id=p_id and status='needs_review';
  if not found then return false; end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','email.resend_approved','succeeded','email_outbox',p_id::text,pg_catalog.jsonb_build_object('reason',pg_catalog.btrim(p_reason)));
  return true;
end $$;
create function public.review_uncertain_email(p_id bigint,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select app_private.review_uncertain_email(p_id,p_reason); $$;
revoke all on function app_private.review_uncertain_email(bigint,text),public.review_uncertain_email(bigint,text) from public,anon,authenticated;
grant execute on function app_private.review_uncertain_email(bigint,text),public.review_uncertain_email(bigint,text) to authenticated;

create function app_private.list_email_review() returns table(id bigint,event_type text,recipient_addresses text[],created_at timestamptz,final_result_code text) language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select e.id,e.event_type,e.recipient_addresses,e.created_at,e.final_result_code from public.email_outbox e where e.status='needs_review' order by e.created_at,e.id;
end $$;
create function public.list_email_review() returns table(id bigint,event_type text,recipient_addresses text[],created_at timestamptz,final_result_code text) language sql security invoker set search_path='' as $$ select * from app_private.list_email_review(); $$;
revoke all on function app_private.list_email_review(),public.list_email_review() from public,anon,authenticated;
grant execute on function app_private.list_email_review(),public.list_email_review() to authenticated;

-- Inventory notifications are enqueued in the same transaction as their triggering evidence.
create function app_private.queue_low_stock_email() returns trigger language plpgsql security definer set search_path='' as $$
declare product public.material_products%rowtype; total integer; recipient record;
begin
  if new.item_count_delta>=0 then return new; end if;
  select * into product from public.material_products where id=new.product_id;
  if not found or product.is_archived then return new; end if;
  if product.product_kind='substrate' then select coalesce(sum(full_roll_count),0)::integer into total from public.substrate_stock_groups where product_id=product.id;
  else select full_container_count into total from public.coating_adhesive_stock where product_id=product.id; end if;
  if total is null or total>product.low_stock_count or total-new.item_count_delta<=product.low_stock_count then return new; end if;
  for recipient in select id,email from app_private.inventory_notification_recipients where enabled and not removed and low_stock loop
    if exists(select 1 from public.inventory_orders o where o.product_id=product.id and not o.is_closed and o.received_count<o.ordered_count)
      and exists(select 1 from public.email_outbox e where e.event_type='low_stock' and e.safe_payload->>'productId'=product.id::text and e.deterministic_key like 'low-stock:%:'||recipient.id::text) then continue; end if;
    perform public.enqueue_email('low-stock:'||new.id::text||':'||recipient.id::text,'low_stock',array[recipient.email],'low_stock',pg_catalog.jsonb_build_object('productId',product.id,'subject','Low stock','text',product.display_name||': '||total::text||' full items remain.'));
  end loop;
  return new;
end $$;
create trigger inventory_low_stock_email after insert on public.inventory_movements for each row execute function app_private.queue_low_stock_email();

create function app_private.queue_receipt_variance_email() returns trigger language plpgsql security definer set search_path='' as $$
declare movement public.inventory_movements%rowtype; product public.material_products%rowtype; recipient record;
begin
  if new.order_id is null then return new; end if;
  select * into movement from public.inventory_movements where id=new.movement_id;
  if movement.item_count_delta=new.remaining_before and movement.metres_per_roll is not distinct from new.ordered_metres_per_roll then return new; end if;
  select * into product from public.material_products where id=movement.product_id;
  for recipient in select id,email from app_private.inventory_notification_recipients where enabled and not removed and receipt_variance loop
    perform public.enqueue_email('receipt-variance:'||new.movement_id::text||':'||recipient.id::text,'receipt_variance',array[recipient.email],'receipt_variance',pg_catalog.jsonb_build_object('subject','Receipt variance','text',product.display_name||': received '||movement.item_count_delta::text||' items; '||new.remaining_before::text||' were outstanding.'||case when new.ordered_metres_per_roll is not null then ' Ordered length: '||new.ordered_metres_per_roll::text||' m; received length: '||coalesce(movement.metres_per_roll::text,'—')||' m.' else '' end));
  end loop;
  return new;
end $$;
create trigger inventory_receipt_variance_email after insert on public.inventory_receipts for each row execute function app_private.queue_receipt_variance_email();

-- Called by a trusted scheduler; the supplied instant is used only for deterministic tests.
create function public.queue_inventory_delivery_emails(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path='' as $$
declare today date := (p_now at time zone 'Europe/Copenhagen')::date; recipient record; ordered record; digest text; generated integer := 0;
begin
  for recipient in select id,email,delivery_reminder,overdue_digest from app_private.inventory_notification_recipients where enabled and not removed and (delivery_reminder or overdue_digest) loop
    if recipient.delivery_reminder then
      for ordered in select o.id,p.display_name from public.inventory_orders o join public.material_products p on p.id=o.product_id where not o.is_closed and o.received_count<o.ordered_count and o.expected_delivery_date=today loop
        if not exists(select 1 from public.email_outbox e where e.deterministic_key='delivery-due:'||ordered.id::text||':'||today::text||':'||recipient.id::text) then
          perform public.enqueue_email('delivery-due:'||ordered.id::text||':'||today::text||':'||recipient.id::text,'delivery_reminder',array[recipient.email],'delivery_reminder',pg_catalog.jsonb_build_object('subject','Delivery due today','text',ordered.display_name||' is expected today.'));
          generated:=generated+1;
        end if;
      end loop;
    end if;
    if recipient.overdue_digest then
      select pg_catalog.string_agg(p.display_name||' ('||o.expected_delivery_date::text||')',E'\n' order by o.expected_delivery_date,o.id) into digest from public.inventory_orders o join public.material_products p on p.id=o.product_id where not o.is_closed and o.received_count<o.ordered_count and o.expected_delivery_date<today;
      if digest is not null and not exists(select 1 from public.email_outbox e where e.deterministic_key='overdue:'||today::text||':'||recipient.id::text) then
        perform public.enqueue_email('overdue:'||today::text||':'||recipient.id::text,'overdue_digest',array[recipient.email],'overdue_digest',pg_catalog.jsonb_build_object('subject','Overdue deliveries','text',digest));
        generated:=generated+1;
      end if;
    end if;
  end loop;
  return generated;
end $$;
revoke all on function public.queue_inventory_delivery_emails(timestamptz) from public,anon,authenticated;
grant execute on function public.queue_inventory_delivery_emails(timestamptz) to service_role;

revoke all on function public.claim_email_outbox(uuid),public.finish_email_outbox(bigint,uuid,text,text,text),public.retry_confirmed_email_failure(bigint) from public,anon,authenticated;
grant execute on function public.claim_email_outbox(uuid),public.finish_email_outbox(bigint,uuid,text,text,text),public.retry_confirmed_email_failure(bigint) to service_role;
