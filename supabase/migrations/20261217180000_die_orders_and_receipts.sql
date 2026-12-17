-- Die slice 5: orders and receipts (architecture §4, §5, §12; D-166, D-180,
-- D-181, D-182, D-193, D-196–D-198). Purchasers record externally placed
-- supplier orders against an open purchase alert, one open order per die;
-- receivers confirm actual receipts against an open order. Nothing is sent to
-- suppliers and no email is sent.

insert into public.permission_definitions(code, description, is_protected) values
  ('dies.receive', 'Confirm actual receipts of ordered die plates.', false);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table app_private.die_orders (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique,
  alert_id uuid not null references app_private.die_purchase_alerts(id),
  die_type_id uuid not null references app_private.die_types(id),
  ordered_quantity integer not null check (ordered_quantity > 0),
  received_quantity integer not null default 0 check (received_quantity >= 0),
  expected_date date not null,
  reference text check (reference is null or (pg_catalog.length(reference) between 1 and 120)),
  status text not null default 'open' check (status in ('open', 'received', 'cancelled', 'remainder_closed')),
  close_reason text,
  created_by uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now(),
  updated_by uuid not null references public.user_profiles(user_id),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  -- D-181: the ordered total never drops below what was received.
  check (received_quantity <= ordered_quantity),
  check (status <> 'received' or received_quantity = ordered_quantity),
  check (status <> 'cancelled' or received_quantity = 0),
  check (status <> 'remainder_closed' or received_quantity between 1 and ordered_quantity - 1),
  check ((status in ('cancelled', 'remainder_closed')) = (close_reason is not null))
);
-- D-196: at most one open order per die.
create unique index die_orders_one_open on app_private.die_orders(die_type_id) where status = 'open';

create table app_private.die_receipts (
  id bigint generated always as identity primary key,
  operation_id uuid not null unique,
  order_id uuid not null references app_private.die_orders(id),
  die_type_id uuid not null references app_private.die_types(id),
  outstanding_quantity integer not null check (outstanding_quantity > 0),
  actual_quantity integer not null check (actual_quantity > 0 and actual_quantity <= outstanding_quantity),
  note text,
  movement_id bigint not null references app_private.die_quantity_movements(id),
  actor_user_id uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

create table app_private.die_order_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references app_private.die_orders(id),
  action text not null check (action in ('record', 'edit', 'receipt', 'completed', 'cancel', 'close_remainder')),
  before_state jsonb,
  after_state jsonb not null,
  reason text,
  receipt_id bigint references app_private.die_receipts(id),
  actor_user_id uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

create trigger die_receipts_append_only before update or delete on app_private.die_receipts
for each row execute function app_private.reject_evidence_mutation();
create trigger die_order_history_append_only before update or delete on app_private.die_order_history
for each row execute function app_private.reject_evidence_mutation();
create trigger die_orders_no_delete before delete on app_private.die_orders
for each row execute function app_private.reject_evidence_mutation();

revoke all on app_private.die_orders, app_private.die_receipts, app_private.die_order_history from public, anon, authenticated;

-- Alert events gain the order lifecycle.
alter table app_private.die_purchase_alert_events drop constraint die_purchase_alert_events_event_check;
alter table app_private.die_purchase_alert_events add constraint die_purchase_alert_events_event_check check (event in (
  'opened', 're_flagged', 'reopened', 'no_longer_needed', 'acknowledged', 'closed',
  'ordered', 'order_completed', 'order_cancelled', 'remainder_closed', 'resolved'));

-- An open order keeps its die and its alert open: the die cannot be archived
-- and the alert cannot be closed until the order is cancelled, its remainder
-- closed or it is fully received.
create function app_private.die_guard_archive_open_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archived and not old.archived and exists (select 1 from app_private.die_orders o where o.die_type_id = new.id and o.status = 'open') then
    raise exception using errcode = '22023', message = 'PRINTLAB_ORDER_OPEN';
  end if;
  return new;
end $$;
create function app_private.die_guard_close_open_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.state = 'closed' and old.state <> 'closed' and exists (select 1 from app_private.die_orders o where o.alert_id = new.id and o.status = 'open') then
    raise exception using errcode = '22023', message = 'PRINTLAB_ORDER_OPEN';
  end if;
  return new;
end $$;
create trigger die_types_open_order_guard before update of archived on app_private.die_types
for each row execute function app_private.die_guard_archive_open_order();
create trigger die_purchase_alerts_open_order_guard before update of state on app_private.die_purchase_alerts
for each row execute function app_private.die_guard_close_open_order();

-- ---------------------------------------------------------------------------
-- Alert evaluation (D-193), now aware of open orders: a returning need puts
-- the alert back to Ordered while its order is still open.
-- ---------------------------------------------------------------------------
create or replace function app_private.die_evaluate_alert(p_die_id uuid, p_quantity_before integer, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare die app_private.die_types%rowtype; alert app_private.die_purchase_alerts%rowtype; need boolean; reopened text;
begin
  select * into die from app_private.die_types where id = p_die_id;
  need := not die.archived and die.usable_quantity <= die.low_stock_threshold;
  select * into alert from app_private.die_purchase_alerts
    where die_type_id = p_die_id and state in ('needs_ordering', 'ordered', 'no_longer_needed') for update;
  if need then
    if alert.id is null then
      insert into app_private.die_purchase_alerts(die_type_id, state, flagged_quantity, flagged_threshold)
        values (p_die_id, 'needs_ordering', die.usable_quantity, die.low_stock_threshold) returning * into alert;
      insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, actor_user_id)
        values (alert.id, 'opened', die.usable_quantity, die.low_stock_threshold, p_actor);
    elsif alert.state = 'no_longer_needed' then
      reopened := case when exists (select 1 from app_private.die_orders o where o.alert_id = alert.id and o.status = 'open') then 'ordered' else 'needs_ordering' end;
      update app_private.die_purchase_alerts set state = reopened, flagged_quantity = die.usable_quantity, flagged_threshold = die.low_stock_threshold,
        flagged_at = now(), acknowledged_by = null, acknowledged_at = null, version = version + 1, updated_at = now() where id = alert.id;
      insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, actor_user_id)
        values (alert.id, 'reopened', die.usable_quantity, die.low_stock_threshold, p_actor);
    elsif p_quantity_before is not null and die.usable_quantity < p_quantity_before then
      -- D-187: a further drop while open re-flags and clears the acknowledgment.
      update app_private.die_purchase_alerts set flagged_quantity = die.usable_quantity, flagged_threshold = die.low_stock_threshold,
        flagged_at = now(), acknowledged_by = null, acknowledged_at = null, version = version + 1, updated_at = now() where id = alert.id;
      insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, actor_user_id)
        values (alert.id, 're_flagged', die.usable_quantity, die.low_stock_threshold, p_actor);
    end if;
  elsif alert.id is not null and alert.state in ('needs_ordering', 'ordered') then
    update app_private.die_purchase_alerts set state = 'no_longer_needed', version = version + 1, updated_at = now() where id = alert.id;
    insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, actor_user_id)
      values (alert.id, 'no_longer_needed', die.usable_quantity, die.low_stock_threshold, p_actor);
  end if;
end $$;

-- After an order stops being open: D-181 (cancel / remainder) and D-197
-- (fully received) put the alert back to Needs ordering while the need
-- remains; a full receipt that removes the need resolves it (D-180).
create function app_private.die_alert_after_order(p_order app_private.die_orders, p_event text, p_actor uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare die app_private.die_types%rowtype; alert app_private.die_purchase_alerts%rowtype; need boolean;
begin
  select * into die from app_private.die_types where id = p_order.die_type_id;
  select * into alert from app_private.die_purchase_alerts where id = p_order.alert_id for update;
  need := not die.archived and die.usable_quantity <= die.low_stock_threshold;
  if need then
    update app_private.die_purchase_alerts set state = 'needs_ordering', flagged_quantity = die.usable_quantity, flagged_threshold = die.low_stock_threshold,
      flagged_at = now(), acknowledged_by = null, acknowledged_at = null, version = version + 1, updated_at = now() where id = alert.id;
  elsif p_event = 'order_completed' then
    update app_private.die_purchase_alerts set state = 'resolved', version = version + 1, updated_at = now() where id = alert.id;
  end if;
  insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, reason, actor_user_id)
    values (alert.id, case when not need and p_event = 'order_completed' then 'resolved' else p_event end, die.usable_quantity, die.low_stock_threshold, p_reason, p_actor);
end $$;

create function app_private.die_order_snapshot(p_order app_private.die_orders) returns jsonb
language sql immutable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('ordered_quantity', p_order.ordered_quantity, 'received_quantity', p_order.received_quantity,
    'expected_date', p_order.expected_date, 'reference', p_order.reference, 'status', p_order.status);
$$;

create function app_private.die_reference(p_reference text) returns text
language plpgsql immutable set search_path = '' as $$
declare value text := nullif(pg_catalog.btrim(p_reference), '');
begin
  if value is not null and pg_catalog.length(value) > 120 then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  return value;
end $$;

-- ---------------------------------------------------------------------------
-- Orders (dies.orders_manage + MFA, D-182)
-- ---------------------------------------------------------------------------
create function app_private.record_die_order(p_operation_id uuid, p_alert_id uuid, p_alert_expected_version bigint, p_quantity integer,
  p_expected_date date, p_reference text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.orders_manage'); ref text := app_private.die_reference(p_reference);
  alert app_private.die_purchase_alerts%rowtype; prior app_private.die_orders%rowtype; created app_private.die_orders%rowtype; die_id uuid; recorded jsonb;
begin
  if p_operation_id is null or p_alert_id is null or p_alert_expected_version is null or p_quantity is null or p_quantity < 1 or p_expected_date is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_orders where operation_id = p_operation_id;
  if found then
    -- Compare with the order as first recorded; later edits do not matter.
    select h.after_state into recorded from app_private.die_order_history h where h.order_id = prior.id and h.action = 'record';
    if prior.alert_id <> p_alert_id or prior.created_by <> actor or (recorded->>'ordered_quantity')::integer <> p_quantity
       or (recorded->>'expected_date')::date <> p_expected_date or (recorded->>'reference') is distinct from ref then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return prior.id;
  end if;
  select a.die_type_id into die_id from app_private.die_purchase_alerts a where a.id = p_alert_id;
  if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  perform 1 from app_private.die_types where id = die_id for update;
  select * into alert from app_private.die_purchase_alerts where id = p_alert_id for update;
  if alert.version <> p_alert_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  -- D-196: an order is recorded only against an alert in Needs ordering.
  if alert.state <> 'needs_ordering' then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  begin
    insert into app_private.die_orders(operation_id, alert_id, die_type_id, ordered_quantity, expected_date, reference, created_by, updated_by)
      values (p_operation_id, p_alert_id, die_id, p_quantity, p_expected_date, ref, actor, actor) returning * into created;
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_ORDER_OPEN';
  end;
  insert into app_private.die_order_history(order_id, action, after_state, actor_user_id)
    values (created.id, 'record', app_private.die_order_snapshot(created), actor);
  update app_private.die_purchase_alerts set state = 'ordered', version = version + 1, updated_at = now() where id = p_alert_id;
  insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, reason, actor_user_id)
    select p_alert_id, 'ordered', d.usable_quantity, d.low_stock_threshold, ref, actor from app_private.die_types d where d.id = die_id;
  perform public.append_security_audit_event(actor, 'named_user', 'dies.order.record', 'succeeded', 'die_order', created.id::text,
    pg_catalog.jsonb_build_object('die_type_id', die_id, 'ordered_quantity', p_quantity, 'expected_date', p_expected_date));
  return created.id;
end $$;

-- Locks the order's die and then the order, in the same order as every other
-- die operation (die → order → alert).
create function app_private.die_lock_order(p_order_id uuid, p_expected_version bigint) returns app_private.die_orders
language plpgsql security definer set search_path = '' as $$
declare die_id uuid; locked app_private.die_orders%rowtype;
begin
  if p_order_id is null or p_expected_version is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  select o.die_type_id into die_id from app_private.die_orders o where o.id = p_order_id;
  if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  perform 1 from app_private.die_types where id = die_id for update;
  select * into locked from app_private.die_orders where id = p_order_id for update;
  if locked.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  if locked.status <> 'open' then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  return locked;
end $$;

create function app_private.edit_die_order(p_order_id uuid, p_expected_version bigint, p_quantity integer, p_expected_date date, p_reference text, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.orders_manage'); ref text := app_private.die_reference(p_reference);
  note text := nullif(pg_catalog.btrim(p_reason), ''); before app_private.die_orders%rowtype; after app_private.die_orders%rowtype;
begin
  if p_quantity is null or p_quantity < 1 or p_expected_date is null or pg_catalog.length(note) > 500 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  before := app_private.die_lock_order(p_order_id, p_expected_version);
  -- D-181: never below what was received. Equal would complete the order
  -- silently; the remainder is closed explicitly with a reason instead.
  if p_quantity <= before.received_quantity then raise exception using errcode = '22023', message = 'PRINTLAB_BELOW_RECEIVED'; end if;
  if p_quantity = before.ordered_quantity and p_expected_date = before.expected_date and ref is not distinct from before.reference then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  update app_private.die_orders set ordered_quantity = p_quantity, expected_date = p_expected_date, reference = ref,
    updated_by = actor, updated_at = now(), version = version + 1 where id = p_order_id returning * into after;
  insert into app_private.die_order_history(order_id, action, before_state, after_state, reason, actor_user_id)
    values (p_order_id, 'edit', app_private.die_order_snapshot(before), app_private.die_order_snapshot(after), note, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.order.edit', 'succeeded', 'die_order', p_order_id::text,
    pg_catalog.jsonb_build_object('before', app_private.die_order_snapshot(before), 'after', app_private.die_order_snapshot(after)));
  return after.version;
end $$;

-- p_mode: 'cancel' (nothing received) or 'close_remainder' (partly received).
create function app_private.die_stop_order(p_order_id uuid, p_expected_version bigint, p_reason text, p_mode text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.orders_manage'); note text := app_private.die_note(p_reason);
  before app_private.die_orders%rowtype; after app_private.die_orders%rowtype;
begin
  before := app_private.die_lock_order(p_order_id, p_expected_version);
  if (p_mode = 'cancel' and before.received_quantity <> 0) or (p_mode = 'close_remainder' and before.received_quantity = 0) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  update app_private.die_orders set status = case when p_mode = 'cancel' then 'cancelled' else 'remainder_closed' end, close_reason = note,
    updated_by = actor, updated_at = now(), version = version + 1 where id = p_order_id returning * into after;
  insert into app_private.die_order_history(order_id, action, before_state, after_state, reason, actor_user_id)
    values (p_order_id, p_mode, app_private.die_order_snapshot(before), app_private.die_order_snapshot(after), note, actor);
  perform app_private.die_alert_after_order(after, case when p_mode = 'cancel' then 'order_cancelled' else 'remainder_closed' end, actor, note);
  perform public.append_security_audit_event(actor, 'named_user', case when p_mode = 'cancel' then 'dies.order.cancel' else 'dies.order.close_remainder' end,
    'succeeded', 'die_order', p_order_id::text, pg_catalog.jsonb_build_object('received_quantity', before.received_quantity));
  return after.version;
end $$;

create function app_private.cancel_die_order(p_order_id uuid, p_expected_version bigint, p_reason text)
returns bigint language sql security definer set search_path = '' as $$ select app_private.die_stop_order(p_order_id, p_expected_version, p_reason, 'cancel'); $$;
create function app_private.close_die_order_remainder(p_order_id uuid, p_expected_version bigint, p_reason text)
returns bigint language sql security definer set search_path = '' as $$ select app_private.die_stop_order(p_order_id, p_expected_version, p_reason, 'close_remainder'); $$;

-- ---------------------------------------------------------------------------
-- Receipts (dies.receive, no MFA, D-182, D-198)
-- ---------------------------------------------------------------------------
create function app_private.confirm_die_receipt(p_operation_id uuid, p_order_id uuid, p_expected_version bigint, p_quantity integer, p_note text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.receive'); note text := nullif(pg_catalog.btrim(p_note), '');
  prior app_private.die_receipts%rowtype; before app_private.die_orders%rowtype; after app_private.die_orders%rowtype;
  die app_private.die_types%rowtype; movement_id bigint; receipt_id bigint; outstanding integer;
begin
  if p_operation_id is null or p_quantity is null or p_quantity < 1 or pg_catalog.length(note) > 500 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  -- D-180: an uncertain retry never adds plates twice.
  select * into prior from app_private.die_receipts where operation_id = p_operation_id;
  if found then
    if prior.order_id <> p_order_id or prior.actor_user_id <> actor or prior.actual_quantity <> p_quantity then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return (select version from app_private.die_orders where id = p_order_id);
  end if;
  before := app_private.die_lock_order(p_order_id, p_expected_version);
  outstanding := before.ordered_quantity - before.received_quantity;
  if p_quantity > outstanding then raise exception using errcode = '22023', message = 'PRINTLAB_EXCEEDS_OUTSTANDING'; end if;
  select * into die from app_private.die_types where id = before.die_type_id;
  if die.archived then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  insert into app_private.die_quantity_movements(operation_id, die_type_id, movement_type, delta, before_count, after_count, reason_code, reason_note, actor_user_id)
    values (p_operation_id, die.id, 'receipt', p_quantity, die.usable_quantity, die.usable_quantity + p_quantity, 'order_receipt',
      coalesce(before.reference || coalesce(' · ' || note, ''), note), actor)
    returning id into movement_id;
  update app_private.die_types set usable_quantity = usable_quantity + p_quantity, version = version + 1, updated_by = actor, updated_at = now() where id = die.id;
  insert into app_private.die_receipts(operation_id, order_id, die_type_id, outstanding_quantity, actual_quantity, note, movement_id, actor_user_id)
    values (p_operation_id, p_order_id, die.id, outstanding, p_quantity, note, movement_id, actor) returning id into receipt_id;
  update app_private.die_orders set received_quantity = received_quantity + p_quantity,
    status = case when received_quantity + p_quantity = ordered_quantity then 'received' else 'open' end,
    updated_by = actor, updated_at = now(), version = version + 1 where id = p_order_id returning * into after;
  insert into app_private.die_order_history(order_id, action, before_state, after_state, reason, receipt_id, actor_user_id)
    values (p_order_id, case when after.status = 'received' then 'completed' else 'receipt' end,
      app_private.die_order_snapshot(before), app_private.die_order_snapshot(after), note, receipt_id, actor);
  if after.status = 'received' then
    perform app_private.die_alert_after_order(after, 'order_completed', actor, null);
  else
    -- A partial receipt follows the threshold rule (D-193); the balance stays visible.
    perform app_private.die_evaluate_alert(die.id, die.usable_quantity, actor);
  end if;
  perform public.append_security_audit_event(actor, 'named_user', 'dies.order.receive', 'succeeded', 'die_order', p_order_id::text,
    pg_catalog.jsonb_build_object('die_type_id', die.id, 'outstanding', outstanding, 'actual', p_quantity, 'completed', after.status = 'received'));
  return after.version;
end $$;

-- ---------------------------------------------------------------------------
-- Reads (any signed-in user, D-182)
-- ---------------------------------------------------------------------------
create function app_private.list_die_orders(p_include_closed boolean default false)
returns table(id uuid, alert_id uuid, die_type_id uuid, die_name text, wink_number text, ordered_quantity integer, received_quantity integer,
  outstanding_quantity integer, expected_date date, overdue boolean, reference text, status text, close_reason text, created_by_name text,
  created_at timestamptz, updated_at timestamptz, version bigint)
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/Copenhagen')::date;
begin
  perform app_private.die_require_session();
  return query select o.id, o.alert_id, o.die_type_id, d.name, d.wink_number, o.ordered_quantity, o.received_quantity,
      o.ordered_quantity - o.received_quantity, o.expected_date, o.status = 'open' and o.expected_date < today, o.reference, o.status, o.close_reason,
      u.display_name, o.created_at, o.updated_at, o.version
    from app_private.die_orders o
    join app_private.die_types d on d.id = o.die_type_id
    join public.user_profiles u on u.user_id = o.created_by
    where p_include_closed or o.status = 'open'
    order by case when o.status = 'open' then 0 else 1 end, o.expected_date, o.created_at, o.id;
end $$;

-- Record history also lists order events.
create or replace function app_private.list_die_type_history(p_id uuid)
returns table(entry_kind text, action text, record_version bigint, quantity_before integer, quantity_after integer, threshold_before integer, threshold_after integer,
  reason text, actor_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.die_require_session();
  return query
    select 'record'::text, h.action, h.record_version, null::integer, null::integer, h.before_threshold, h.after_threshold, h.reason, u.display_name, h.created_at
      from app_private.die_type_history h join public.user_profiles u on u.user_id = h.actor_user_id where h.die_type_id = p_id
    union all
    select 'quantity'::text, m.movement_type, null::bigint, m.before_count, m.after_count, null::integer, null::integer, m.reason_note, u.display_name, m.created_at
      from app_private.die_quantity_movements m join public.user_profiles u on u.user_id = m.actor_user_id where m.die_type_id = p_id
    union all
    select 'plate'::text, ph.action, null::bigint, null::integer, null::integer, null::integer, null::integer,
        pr.label || coalesce(' · ' || ph.reason, ''), u.display_name, ph.created_at
      from app_private.die_preset_assignment_history ph
      join app_private.label_calculator_presets pr on pr.id = ph.preset_id
      join public.user_profiles u on u.user_id = ph.actor_user_id where ph.die_type_id = p_id
    union all
    select 'alert'::text, e.event, null::bigint, e.quantity, e.quantity, e.threshold, e.threshold, e.reason, u.display_name, e.created_at
      from app_private.die_purchase_alert_events e
      join app_private.die_purchase_alerts a on a.id = e.alert_id
      join public.user_profiles u on u.user_id = e.actor_user_id where a.die_type_id = p_id
    union all
    -- Order events: quantity columns carry the ordered quantity before/after.
    select 'order'::text, oh.action, null::bigint, (oh.before_state->>'ordered_quantity')::integer, (oh.after_state->>'ordered_quantity')::integer,
        null::integer, null::integer,
        nullif(pg_catalog.concat_ws(' · ', oh.after_state->>'reference', oh.after_state->>'expected_date', oh.reason), ''), u.display_name, oh.created_at
      from app_private.die_order_history oh
      join app_private.die_orders o on o.id = oh.order_id
      join public.user_profiles u on u.user_id = oh.actor_user_id
      where o.die_type_id = p_id and oh.action not in ('receipt', 'completed')
    order by 10 desc;
end $$;

-- ---------------------------------------------------------------------------
-- Grants and public wrappers
-- ---------------------------------------------------------------------------
revoke all on function
  app_private.die_guard_archive_open_order(), app_private.die_guard_close_open_order(), app_private.die_alert_after_order(app_private.die_orders, text, uuid, text),
  app_private.die_order_snapshot(app_private.die_orders), app_private.die_reference(text),
  app_private.die_lock_order(uuid, bigint), app_private.die_stop_order(uuid, bigint, text, text),
  app_private.record_die_order(uuid, uuid, bigint, integer, date, text), app_private.edit_die_order(uuid, bigint, integer, date, text, text),
  app_private.cancel_die_order(uuid, bigint, text), app_private.close_die_order_remainder(uuid, bigint, text),
  app_private.confirm_die_receipt(uuid, uuid, bigint, integer, text), app_private.list_die_orders(boolean)
from public, anon, authenticated;
grant execute on function
  app_private.record_die_order(uuid, uuid, bigint, integer, date, text), app_private.edit_die_order(uuid, bigint, integer, date, text, text),
  app_private.cancel_die_order(uuid, bigint, text), app_private.close_die_order_remainder(uuid, bigint, text),
  app_private.confirm_die_receipt(uuid, uuid, bigint, integer, text), app_private.list_die_orders(boolean)
to authenticated;

create function public.record_die_order(p_operation_id uuid, p_alert_id uuid, p_alert_expected_version bigint, p_quantity integer, p_expected_date date, p_reference text)
returns uuid language sql security invoker set search_path = '' as $$ select app_private.record_die_order(p_operation_id, p_alert_id, p_alert_expected_version, p_quantity, p_expected_date, p_reference); $$;
create function public.edit_die_order(p_order_id uuid, p_expected_version bigint, p_quantity integer, p_expected_date date, p_reference text, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.edit_die_order(p_order_id, p_expected_version, p_quantity, p_expected_date, p_reference, p_reason); $$;
create function public.cancel_die_order(p_order_id uuid, p_expected_version bigint, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.cancel_die_order(p_order_id, p_expected_version, p_reason); $$;
create function public.close_die_order_remainder(p_order_id uuid, p_expected_version bigint, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.close_die_order_remainder(p_order_id, p_expected_version, p_reason); $$;
create function public.confirm_die_receipt(p_operation_id uuid, p_order_id uuid, p_expected_version bigint, p_quantity integer, p_note text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.confirm_die_receipt(p_operation_id, p_order_id, p_expected_version, p_quantity, p_note); $$;
create function public.list_die_orders(p_include_closed boolean default false)
returns table(id uuid, alert_id uuid, die_type_id uuid, die_name text, wink_number text, ordered_quantity integer, received_quantity integer,
  outstanding_quantity integer, expected_date date, overdue boolean, reference text, status text, close_reason text, created_by_name text,
  created_at timestamptz, updated_at timestamptz, version bigint)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_orders(p_include_closed); $$;

revoke all on function
  public.record_die_order(uuid, uuid, bigint, integer, date, text), public.edit_die_order(uuid, bigint, integer, date, text, text),
  public.cancel_die_order(uuid, bigint, text), public.close_die_order_remainder(uuid, bigint, text),
  public.confirm_die_receipt(uuid, uuid, bigint, integer, text), public.list_die_orders(boolean)
from public, anon, authenticated;
grant execute on function
  public.record_die_order(uuid, uuid, bigint, integer, date, text), public.edit_die_order(uuid, bigint, integer, date, text, text),
  public.cancel_die_order(uuid, bigint, text), public.close_die_order_remainder(uuid, bigint, text),
  public.confirm_die_receipt(uuid, uuid, bigint, integer, text), public.list_die_orders(boolean)
to authenticated;
