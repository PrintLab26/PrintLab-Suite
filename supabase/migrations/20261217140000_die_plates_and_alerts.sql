-- Die slice 4: plates and alerts (architecture §5, §10, §11; D-177–D-179,
-- D-186, D-187, D-192–D-195). Preset assignments, damaged-plate flows,
-- reasoned quantity correction, threshold-driven purchase alerts with
-- acknowledgment and no-longer-needed closure. Orders and receipts follow in
-- slice 5. Label preset rows and calculations are not changed.

insert into public.permission_definitions(code, description, is_protected) values
  ('dies.plates_operate', 'Assign or remove die plates on label presets and record damaged-plate discards.', false),
  ('dies.orders_manage', 'Manage die purchase orders and close die purchase alerts that are no longer needed.', true);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
-- D-177: one active plate per preset and one preset per plate (die type).
create table app_private.die_preset_assignments (
  preset_id uuid primary key references app_private.label_calculator_presets(id),
  die_type_id uuid not null unique references app_private.die_types(id),
  assigned_by uuid not null references public.user_profiles(user_id),
  assigned_at timestamptz not null default now()
);

create table app_private.die_preset_assignment_history (
  id bigint generated always as identity primary key,
  operation_id uuid unique,
  die_type_id uuid not null references app_private.die_types(id),
  preset_id uuid not null references app_private.label_calculator_presets(id),
  action text not null check (action in ('assign', 'remove', 'discard_keep', 'discard_clear', 'switch_out', 'switch_in', 'archive_clear')),
  reason text,
  movement_id bigint references app_private.die_quantity_movements(id),
  actor_user_id uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

-- D-193: one alert per die while it needs ordering, is ordered (slice 5) or is
-- no longer needed and not yet closed (D-180, D-187).
create table app_private.die_purchase_alerts (
  id uuid primary key default gen_random_uuid(),
  die_type_id uuid not null references app_private.die_types(id),
  state text not null check (state in ('needs_ordering', 'ordered', 'no_longer_needed', 'resolved', 'closed')),
  flagged_quantity integer not null check (flagged_quantity >= 0),
  flagged_threshold integer not null check (flagged_threshold >= 0),
  flagged_at timestamptz not null default now(),
  acknowledged_by uuid references public.user_profiles(user_id),
  acknowledged_at timestamptz,
  closed_by uuid references public.user_profiles(user_id),
  closed_at timestamptz,
  close_reason text,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((acknowledged_by is null) = (acknowledged_at is null)),
  check ((state = 'closed') = (closed_at is not null))
);
create unique index die_purchase_alerts_one_open on app_private.die_purchase_alerts(die_type_id)
  where state in ('needs_ordering', 'ordered', 'no_longer_needed');

create table app_private.die_purchase_alert_events (
  id bigint generated always as identity primary key,
  alert_id uuid not null references app_private.die_purchase_alerts(id),
  event text not null check (event in ('opened', 're_flagged', 'reopened', 'no_longer_needed', 'acknowledged', 'closed')),
  quantity integer not null,
  threshold integer not null,
  reason text,
  actor_user_id uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

create trigger die_preset_assignment_history_append_only before update or delete on app_private.die_preset_assignment_history
for each row execute function app_private.reject_evidence_mutation();
create trigger die_purchase_alert_events_append_only before update or delete on app_private.die_purchase_alert_events
for each row execute function app_private.reject_evidence_mutation();
create trigger die_purchase_alerts_no_delete before delete on app_private.die_purchase_alerts
for each row execute function app_private.reject_evidence_mutation();

revoke all on app_private.die_preset_assignments, app_private.die_preset_assignment_history,
  app_private.die_purchase_alerts, app_private.die_purchase_alert_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Alert evaluation (D-193). Runs inside every operation that changes quantity,
-- threshold or archived state, after the die row has been updated.
-- ---------------------------------------------------------------------------
create function app_private.die_evaluate_alert(p_die_id uuid, p_quantity_before integer, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare die app_private.die_types%rowtype; alert app_private.die_purchase_alerts%rowtype; need boolean;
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
      update app_private.die_purchase_alerts set state = 'needs_ordering', flagged_quantity = die.usable_quantity, flagged_threshold = die.low_stock_threshold,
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

create function app_private.die_note(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
declare note text := nullif(pg_catalog.btrim(p_reason), '');
begin
  if note is null or pg_catalog.length(note) > 500 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  return note;
end $$;

-- ---------------------------------------------------------------------------
-- Slice 3 operations extended with alert evaluation and assignment clearing.
-- Signatures and permission rules are unchanged.
-- ---------------------------------------------------------------------------
create or replace function app_private.create_die_type(p_operation_id uuid, p_wink_number text, p_design jsonb, p_press_version uuid, p_finisher_version uuid, p_opening_quantity integer, p_threshold integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.records_manage'); die_id uuid; wink text := pg_catalog.btrim(p_wink_number);
  prior app_private.die_quantity_movements%rowtype; pinned record;
begin
  if p_operation_id is null or wink is null or wink = '' or pg_catalog.length(wink) > 100 or p_opening_quantity is null or p_opening_quantity < 0
    or p_threshold is null or p_threshold < 0 or pg_catalog.jsonb_typeof(p_design->'id') is distinct from 'string' or p_design->>'id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  die_id := (p_design->>'id')::uuid;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_quantity_movements m where m.operation_id = p_operation_id;
  if found then
    if prior.movement_type <> 'opening' or prior.actor_user_id <> actor or prior.die_type_id <> die_id or prior.after_count <> p_opening_quantity then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return die_id;
  end if;
  select * into pinned from app_private.die_pinned_payloads(p_press_version, p_finisher_version);
  if not app_private.die_design_is_valid(p_design, die_id, pinned.press_payload, pinned.finisher_payload) or (p_design->>'archived')::boolean then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  begin
    insert into app_private.die_types(id, name, wink_number, design, press_profile_version_id, finisher_profile_version_id, usable_quantity, low_stock_threshold, created_by, updated_by)
      values (die_id, p_design->>'name', wink, p_design, p_press_version, p_finisher_version, p_opening_quantity, p_threshold, actor, actor);
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_DIE_DUPLICATE';
  end;
  insert into app_private.die_type_history(die_type_id, record_version, action, after_design, press_profile_version_id, finisher_profile_version_id, after_threshold, actor_user_id)
    values (die_id, 1, 'create', p_design, p_press_version, p_finisher_version, p_threshold, actor);
  insert into app_private.die_quantity_movements(operation_id, die_type_id, movement_type, delta, before_count, after_count, reason_code, actor_user_id)
    values (p_operation_id, die_id, 'opening', p_opening_quantity, 0, p_opening_quantity, 'opening_quantity', actor);
  perform app_private.die_evaluate_alert(die_id, null, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.record.create', 'succeeded', 'die_type', die_id::text,
    pg_catalog.jsonb_build_object('opening_quantity', p_opening_quantity, 'threshold', p_threshold));
  return die_id;
end $$;

create or replace function app_private.set_die_archived(p_id uuid, p_expected_version bigint, p_archived boolean, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.designs_edit'); current_row app_private.die_types%rowtype; new_version bigint;
  note text := nullif(pg_catalog.btrim(p_reason), ''); assignment app_private.die_preset_assignments%rowtype;
begin
  if p_id is null or p_expected_version is null or p_archived is null or note is null or pg_catalog.length(note) > 500 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  select * into current_row from app_private.die_types where id = p_id for update;
  if not found or current_row.archived = p_archived then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if current_row.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  -- D-186: archiving clears the active preset assignment in the same operation.
  if p_archived then
    delete from app_private.die_preset_assignments where die_type_id = p_id returning * into assignment;
    if assignment.preset_id is not null then
      insert into app_private.die_preset_assignment_history(die_type_id, preset_id, action, reason, actor_user_id)
        values (p_id, assignment.preset_id, 'archive_clear', note, actor);
    end if;
  end if;
  begin
    update app_private.die_types set archived = p_archived, version = version + 1, updated_by = actor, updated_at = now()
      where id = p_id returning version into new_version;
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_DIE_DUPLICATE';
  end;
  insert into app_private.die_type_history(die_type_id, record_version, action, press_profile_version_id, finisher_profile_version_id, reason, actor_user_id)
    values (p_id, new_version, case when p_archived then 'archive' else 'restore' end, current_row.press_profile_version_id, current_row.finisher_profile_version_id, note, actor);
  perform app_private.die_evaluate_alert(p_id, current_row.usable_quantity, actor);
  perform public.append_security_audit_event(actor, 'named_user', case when p_archived then 'dies.record.archive' else 'dies.record.restore' end, 'succeeded', 'die_type', p_id::text,
    pg_catalog.jsonb_build_object('previous_version', p_expected_version, 'cleared_preset', assignment.preset_id));
  return new_version;
end $$;

create or replace function app_private.set_die_threshold(p_id uuid, p_expected_version bigint, p_threshold integer, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.settings_manage'); current_row app_private.die_types%rowtype; new_version bigint;
  note text := nullif(pg_catalog.btrim(p_reason), '');
begin
  if p_id is null or p_expected_version is null or p_threshold is null or p_threshold < 0 or note is null or pg_catalog.length(note) > 500 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  select * into current_row from app_private.die_types where id = p_id for update;
  if not found or current_row.archived or current_row.low_stock_threshold = p_threshold then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if current_row.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  update app_private.die_types set low_stock_threshold = p_threshold, version = version + 1, updated_by = actor, updated_at = now()
    where id = p_id returning version into new_version;
  insert into app_private.die_type_history(die_type_id, record_version, action, press_profile_version_id, finisher_profile_version_id, before_threshold, after_threshold, reason, actor_user_id)
    values (p_id, new_version, 'threshold', current_row.press_profile_version_id, current_row.finisher_profile_version_id, current_row.low_stock_threshold, p_threshold, note, actor);
  perform app_private.die_evaluate_alert(p_id, current_row.usable_quantity, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.threshold.set', 'succeeded', 'die_type', p_id::text,
    pg_catalog.jsonb_build_object('before', current_row.low_stock_threshold, 'after', p_threshold));
  return new_version;
end $$;

-- ---------------------------------------------------------------------------
-- Plate and quantity operations
-- ---------------------------------------------------------------------------
create function app_private.assign_die_plate(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_preset_id uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.plates_operate'); die app_private.die_types%rowtype;
  prior app_private.die_preset_assignment_history%rowtype; new_version bigint;
begin
  if p_operation_id is null or p_die_id is null or p_expected_version is null or p_preset_id is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_preset_assignment_history where operation_id = p_operation_id;
  if found then
    if prior.action <> 'assign' or prior.die_type_id <> p_die_id or prior.preset_id <> p_preset_id or prior.actor_user_id <> actor then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return (select version from app_private.die_types where id = p_die_id);
  end if;
  select * into die from app_private.die_types where id = p_die_id for update;
  if not found or die.archived or die.usable_quantity < 1 then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if die.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  perform 1 from app_private.label_calculator_presets where id = p_preset_id and active for share;
  if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  begin
    insert into app_private.die_preset_assignments(preset_id, die_type_id, assigned_by) values (p_preset_id, p_die_id, actor);
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_PLATE_ASSIGNED';
  end;
  update app_private.die_types set version = version + 1, updated_by = actor, updated_at = now() where id = p_die_id returning version into new_version;
  insert into app_private.die_preset_assignment_history(operation_id, die_type_id, preset_id, action, actor_user_id)
    values (p_operation_id, p_die_id, p_preset_id, 'assign', actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.plate.assign', 'succeeded', 'die_type', p_die_id::text,
    pg_catalog.jsonb_build_object('preset_id', p_preset_id));
  return new_version;
end $$;

create function app_private.remove_die_plate(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.plates_operate'); die app_private.die_types%rowtype; note text := app_private.die_note(p_reason);
  prior app_private.die_preset_assignment_history%rowtype; assignment app_private.die_preset_assignments%rowtype; new_version bigint;
begin
  if p_operation_id is null or p_die_id is null or p_expected_version is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_preset_assignment_history where operation_id = p_operation_id;
  if found then
    if prior.action <> 'remove' or prior.die_type_id <> p_die_id or prior.actor_user_id <> actor then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return (select version from app_private.die_types where id = p_die_id);
  end if;
  select * into die from app_private.die_types where id = p_die_id for update;
  if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if die.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  delete from app_private.die_preset_assignments where die_type_id = p_die_id returning * into assignment;
  if assignment.preset_id is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  update app_private.die_types set version = version + 1, updated_by = actor, updated_at = now() where id = p_die_id returning version into new_version;
  insert into app_private.die_preset_assignment_history(operation_id, die_type_id, preset_id, action, reason, actor_user_id)
    values (p_operation_id, p_die_id, assignment.preset_id, 'remove', note, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.plate.remove', 'succeeded', 'die_type', p_die_id::text,
    pg_catalog.jsonb_build_object('preset_id', assignment.preset_id));
  return new_version;
end $$;

-- D-178/D-179: one atomic discard (−1) of the active plate with one outcome:
--   same   – a spare of the same type stays active (requires 2+ usable before)
--   none   – no replacement: the preset shows no active plate
--   switch – another available die type becomes the preset's plate
create function app_private.replace_damaged_plate(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_reason text, p_outcome text,
  p_switch_die_id uuid, p_switch_expected_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.plates_operate'); note text := app_private.die_note(p_reason);
  die app_private.die_types%rowtype; other app_private.die_types%rowtype; prior app_private.die_quantity_movements%rowtype;
  assignment app_private.die_preset_assignments%rowtype; movement_id bigint; new_version bigint;
begin
  if p_operation_id is null or p_die_id is null or p_expected_version is null or p_outcome is null or p_outcome not in ('same', 'none', 'switch')
    or (p_outcome = 'switch') <> (p_switch_die_id is not null) or (p_switch_die_id is not null and (p_switch_expected_version is null or p_switch_die_id = p_die_id)) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_quantity_movements where operation_id = p_operation_id;
  if found then
    if prior.movement_type <> 'discard' or prior.die_type_id <> p_die_id or prior.actor_user_id <> actor then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return (select version from app_private.die_types where id = p_die_id);
  end if;
  -- Lock both records in a fixed order so concurrent switches cannot deadlock.
  perform 1 from app_private.die_types where id in (p_die_id, p_switch_die_id) order by id for update;
  select * into die from app_private.die_types where id = p_die_id;
  if not found or die.archived or die.usable_quantity < 1 then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if die.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  select * into assignment from app_private.die_preset_assignments where die_type_id = p_die_id for update;
  if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  -- D-179: the same type may stay active only if a spare is available.
  if p_outcome = 'same' and die.usable_quantity < 2 then raise exception using errcode = '22023', message = 'PRINTLAB_NO_SPARE'; end if;
  if p_outcome = 'switch' then
    select * into other from app_private.die_types where id = p_switch_die_id;
    if not found or other.archived or other.usable_quantity < 1 then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
    if other.version <> p_switch_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  end if;

  insert into app_private.die_quantity_movements(operation_id, die_type_id, movement_type, delta, before_count, after_count, reason_code, reason_note, actor_user_id)
    values (p_operation_id, p_die_id, 'discard', -1, die.usable_quantity, die.usable_quantity - 1, 'damaged_plate', note, actor) returning id into movement_id;
  update app_private.die_types set usable_quantity = usable_quantity - 1, version = version + 1, updated_by = actor, updated_at = now()
    where id = p_die_id returning version into new_version;

  if p_outcome = 'same' then
    insert into app_private.die_preset_assignment_history(die_type_id, preset_id, action, reason, movement_id, actor_user_id)
      values (p_die_id, assignment.preset_id, 'discard_keep', note, movement_id, actor);
  else
    delete from app_private.die_preset_assignments where preset_id = assignment.preset_id;
    insert into app_private.die_preset_assignment_history(die_type_id, preset_id, action, reason, movement_id, actor_user_id)
      values (p_die_id, assignment.preset_id, case when p_outcome = 'none' then 'discard_clear' else 'switch_out' end, note, movement_id, actor);
    if p_outcome = 'switch' then
      begin
        insert into app_private.die_preset_assignments(preset_id, die_type_id, assigned_by) values (assignment.preset_id, p_switch_die_id, actor);
      exception when unique_violation then
        raise exception using errcode = '23505', message = 'PRINTLAB_PLATE_ASSIGNED';
      end;
      update app_private.die_types set version = version + 1, updated_by = actor, updated_at = now() where id = p_switch_die_id;
      insert into app_private.die_preset_assignment_history(die_type_id, preset_id, action, reason, movement_id, actor_user_id)
        values (p_switch_die_id, assignment.preset_id, 'switch_in', note, movement_id, actor);
    end if;
  end if;
  perform app_private.die_evaluate_alert(p_die_id, die.usable_quantity, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.plate.discard', 'succeeded', 'die_type', p_die_id::text,
    pg_catalog.jsonb_build_object('preset_id', assignment.preset_id, 'outcome', p_outcome, 'before', die.usable_quantity, 'after', die.usable_quantity - 1,
      'switch_die_id', p_switch_die_id));
  return new_version;
end $$;

create function app_private.correct_die_quantity(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_new_quantity integer, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.records_manage'); note text := app_private.die_note(p_reason);
  die app_private.die_types%rowtype; prior app_private.die_quantity_movements%rowtype; new_version bigint;
begin
  if p_operation_id is null or p_die_id is null or p_expected_version is null or p_new_quantity is null or p_new_quantity < 0 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_quantity_movements where operation_id = p_operation_id;
  if found then
    if prior.movement_type <> 'correction' or prior.die_type_id <> p_die_id or prior.actor_user_id <> actor or prior.after_count <> p_new_quantity then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return (select version from app_private.die_types where id = p_die_id);
  end if;
  select * into die from app_private.die_types where id = p_die_id for update;
  if not found or die.archived or die.usable_quantity = p_new_quantity then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if die.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  insert into app_private.die_quantity_movements(operation_id, die_type_id, movement_type, delta, before_count, after_count, reason_code, reason_note, actor_user_id)
    values (p_operation_id, p_die_id, 'correction', p_new_quantity - die.usable_quantity, die.usable_quantity, p_new_quantity, 'correction', note, actor);
  update app_private.die_types set usable_quantity = p_new_quantity, version = version + 1, updated_by = actor, updated_at = now()
    where id = p_die_id returning version into new_version;
  perform app_private.die_evaluate_alert(p_die_id, die.usable_quantity, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.quantity.correct', 'succeeded', 'die_type', p_die_id::text,
    pg_catalog.jsonb_build_object('before', die.usable_quantity, 'after', p_new_quantity));
  return new_version;
end $$;

-- ---------------------------------------------------------------------------
-- Alerts
-- ---------------------------------------------------------------------------
create function app_private.acknowledge_die_alert(p_alert_id uuid, p_expected_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_session(); alert app_private.die_purchase_alerts%rowtype; die app_private.die_types%rowtype; new_version bigint;
begin
  if p_alert_id is null or p_expected_version is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  select * into alert from app_private.die_purchase_alerts where id = p_alert_id for update;
  if not found or alert.state not in ('needs_ordering', 'ordered') then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if alert.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  -- D-180: acknowledgment records who and when; it does not resolve the need.
  if alert.acknowledged_at is not null then return alert.version; end if;
  select * into die from app_private.die_types where id = alert.die_type_id;
  update app_private.die_purchase_alerts set acknowledged_by = actor, acknowledged_at = now(), version = version + 1, updated_at = now()
    where id = p_alert_id returning version into new_version;
  insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, actor_user_id)
    values (p_alert_id, 'acknowledged', die.usable_quantity, die.low_stock_threshold, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.alert.acknowledge', 'succeeded', 'die_purchase_alert', p_alert_id::text, '{}'::jsonb);
  return new_version;
end $$;

create function app_private.close_die_alert(p_alert_id uuid, p_expected_version bigint, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.orders_manage'); note text := app_private.die_note(p_reason);
  alert app_private.die_purchase_alerts%rowtype; die app_private.die_types%rowtype; new_version bigint;
begin
  if p_alert_id is null or p_expected_version is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  select * into alert from app_private.die_purchase_alerts where id = p_alert_id for update;
  -- D-187: only an alert whose need has disappeared can be closed.
  if not found or alert.state <> 'no_longer_needed' then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if alert.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  select * into die from app_private.die_types where id = alert.die_type_id;
  update app_private.die_purchase_alerts set state = 'closed', closed_by = actor, closed_at = now(), close_reason = note, version = version + 1, updated_at = now()
    where id = p_alert_id returning version into new_version;
  insert into app_private.die_purchase_alert_events(alert_id, event, quantity, threshold, reason, actor_user_id)
    values (p_alert_id, 'closed', die.usable_quantity, die.low_stock_threshold, note, actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.alert.close', 'succeeded', 'die_purchase_alert', p_alert_id::text, '{}'::jsonb);
  return new_version;
end $$;

create function app_private.list_die_alerts(p_include_closed boolean default false)
returns table(id uuid, die_type_id uuid, die_name text, wink_number text, state text, usable_quantity integer, low_stock_threshold integer,
  flagged_quantity integer, flagged_at timestamptz, acknowledged_by_name text, acknowledged_at timestamptz, closed_by_name text, closed_at timestamptz,
  close_reason text, version bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.die_require_session();
  return query select a.id, a.die_type_id, d.name, d.wink_number, a.state, d.usable_quantity, d.low_stock_threshold, a.flagged_quantity, a.flagged_at,
      ack.display_name, a.acknowledged_at, cls.display_name, a.closed_at, a.close_reason, a.version
    from app_private.die_purchase_alerts a
    join app_private.die_types d on d.id = a.die_type_id
    left join public.user_profiles ack on ack.user_id = a.acknowledged_by
    left join public.user_profiles cls on cls.user_id = a.closed_by
    where p_include_closed or a.state in ('needs_ordering', 'ordered', 'no_longer_needed')
    order by case a.state when 'needs_ordering' then 0 when 'ordered' then 1 when 'no_longer_needed' then 2 else 3 end, a.flagged_at desc, a.id;
end $$;

create function app_private.list_die_preset_assignments()
returns table(preset_id uuid, preset_label text, preset_active boolean, die_type_id uuid, die_name text, wink_number text, usable_quantity integer, assigned_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.die_require_session();
  return query select p.id, p.label, p.active, a.die_type_id, d.name, d.wink_number, d.usable_quantity, a.assigned_at
    from app_private.label_calculator_presets p
    left join app_private.die_preset_assignments a on a.preset_id = p.id
    left join app_private.die_types d on d.id = a.die_type_id
    order by pg_catalog.lower(p.label), p.id;
end $$;

-- Record history now also lists plate events and alert events.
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
    order by 10 desc;
end $$;

-- ---------------------------------------------------------------------------
-- Grants and public wrappers
-- ---------------------------------------------------------------------------
revoke all on function
  app_private.die_evaluate_alert(uuid, integer, uuid), app_private.die_note(text),
  app_private.assign_die_plate(uuid, uuid, bigint, uuid), app_private.remove_die_plate(uuid, uuid, bigint, text),
  app_private.replace_damaged_plate(uuid, uuid, bigint, text, text, uuid, bigint), app_private.correct_die_quantity(uuid, uuid, bigint, integer, text),
  app_private.acknowledge_die_alert(uuid, bigint), app_private.close_die_alert(uuid, bigint, text),
  app_private.list_die_alerts(boolean), app_private.list_die_preset_assignments()
from public, anon, authenticated;
grant execute on function
  app_private.assign_die_plate(uuid, uuid, bigint, uuid), app_private.remove_die_plate(uuid, uuid, bigint, text),
  app_private.replace_damaged_plate(uuid, uuid, bigint, text, text, uuid, bigint), app_private.correct_die_quantity(uuid, uuid, bigint, integer, text),
  app_private.acknowledge_die_alert(uuid, bigint), app_private.close_die_alert(uuid, bigint, text),
  app_private.list_die_alerts(boolean), app_private.list_die_preset_assignments()
to authenticated;

create function public.assign_die_plate(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_preset_id uuid)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.assign_die_plate(p_operation_id, p_die_id, p_expected_version, p_preset_id); $$;
create function public.remove_die_plate(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.remove_die_plate(p_operation_id, p_die_id, p_expected_version, p_reason); $$;
create function public.replace_damaged_plate(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_reason text, p_outcome text, p_switch_die_id uuid, p_switch_expected_version bigint)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.replace_damaged_plate(p_operation_id, p_die_id, p_expected_version, p_reason, p_outcome, p_switch_die_id, p_switch_expected_version); $$;
create function public.correct_die_quantity(p_operation_id uuid, p_die_id uuid, p_expected_version bigint, p_new_quantity integer, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.correct_die_quantity(p_operation_id, p_die_id, p_expected_version, p_new_quantity, p_reason); $$;
create function public.acknowledge_die_alert(p_alert_id uuid, p_expected_version bigint)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.acknowledge_die_alert(p_alert_id, p_expected_version); $$;
create function public.close_die_alert(p_alert_id uuid, p_expected_version bigint, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.close_die_alert(p_alert_id, p_expected_version, p_reason); $$;
create function public.list_die_alerts(p_include_closed boolean default false)
returns table(id uuid, die_type_id uuid, die_name text, wink_number text, state text, usable_quantity integer, low_stock_threshold integer,
  flagged_quantity integer, flagged_at timestamptz, acknowledged_by_name text, acknowledged_at timestamptz, closed_by_name text, closed_at timestamptz,
  close_reason text, version bigint)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_alerts(p_include_closed); $$;
create function public.list_die_preset_assignments()
returns table(preset_id uuid, preset_label text, preset_active boolean, die_type_id uuid, die_name text, wink_number text, usable_quantity integer, assigned_at timestamptz)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_preset_assignments(); $$;

revoke all on function
  public.assign_die_plate(uuid, uuid, bigint, uuid), public.remove_die_plate(uuid, uuid, bigint, text),
  public.replace_damaged_plate(uuid, uuid, bigint, text, text, uuid, bigint), public.correct_die_quantity(uuid, uuid, bigint, integer, text),
  public.acknowledge_die_alert(uuid, bigint), public.close_die_alert(uuid, bigint, text),
  public.list_die_alerts(boolean), public.list_die_preset_assignments()
from public, anon, authenticated;
grant execute on function
  public.assign_die_plate(uuid, uuid, bigint, uuid), public.remove_die_plate(uuid, uuid, bigint, text),
  public.replace_damaged_plate(uuid, uuid, bigint, text, text, uuid, bigint), public.correct_die_quantity(uuid, uuid, bigint, integer, text),
  public.acknowledge_die_alert(uuid, bigint), public.close_die_alert(uuid, bigint, text),
  public.list_die_alerts(boolean), public.list_die_preset_assignments()
to authenticated;
