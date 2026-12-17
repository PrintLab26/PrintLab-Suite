-- Die slice 3: library foundation (architecture §4–§8, D-182, D-185, D-186,
-- D-188–D-190). Machine-profile versions, die types, design history and
-- quantity movements. Plate assignments, alerts, orders, drafts and files
-- follow in later slices. All tables are private; access is only through the
-- security-definer operations below.

insert into public.permission_definitions(code, description, is_protected) values
  ('dies.designs_edit', 'Save shared die designs and archive or restore die records.', false),
  ('dies.records_manage', 'Create die records with an opening usable quantity.', true),
  ('dies.settings_manage', 'Publish die machine-profile versions and change die low-stock thresholds.', true);

-- ---------------------------------------------------------------------------
-- Structural validation (D-188). These mirror the rejection rules of the
-- legacy normalizer (PrintLab-App 3d4ca9bf repository.ts) and the legacy
-- types; the browser runs the legacy normalizer itself before saving.
-- ---------------------------------------------------------------------------
create function app_private.die_json_number(v jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select case when pg_catalog.jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end;
$$;

create function app_private.die_json_text(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_typeof(v) = 'string' and pg_catalog.btrim(v #>> '{}') <> '', false);
$$;

create function app_private.die_json_optional_text(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select v is null or pg_catalog.jsonb_typeof(v) = 'string';
$$;

create function app_private.die_json_bool(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_typeof(v) = 'boolean', false);
$$;

create function app_private.die_json_positive(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(app_private.die_json_number(v) > 0, false);
$$;

create function app_private.die_json_nonnegative(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(app_private.die_json_number(v) >= 0, false);
$$;

create function app_private.die_json_positive_integer(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(app_private.die_json_number(v) > 0 and app_private.die_json_number(v) = pg_catalog.trunc(app_private.die_json_number(v)), false);
$$;

create function app_private.die_json_verification(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(v #>> '{}' in ('unknown', 'confirmed', 'notRequired') and pg_catalog.jsonb_typeof(v) = 'string', false);
$$;

create function app_private.die_cylinder_is_valid(c jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    pg_catalog.jsonb_typeof(c) = 'object'
    and app_private.die_json_text(c->'id') and app_private.die_json_text(c->'name')
    and app_private.die_json_positive_integer(c->'teeth')
    and app_private.die_json_positive(c->'certifiedCircumferenceMm')
    and app_private.die_json_positive(c->'recommendedMinPlateLengthMm')
    and app_private.die_json_positive(c->'recommendedMaxPlateLengthMm')
    and app_private.die_json_positive(c->'machineSoftwareMaxPlateLengthMm')
    and app_private.die_json_number(c->'recommendedMinPlateLengthMm') <= app_private.die_json_number(c->'recommendedMaxPlateLengthMm')
    and app_private.die_json_number(c->'recommendedMaxPlateLengthMm') <= app_private.die_json_number(c->'certifiedCircumferenceMm')
    and app_private.die_json_number(c->'recommendedMaxPlateLengthMm') <= app_private.die_json_number(c->'machineSoftwareMaxPlateLengthMm')
    and app_private.die_json_bool(c->'certified')
    and app_private.die_json_optional_text(c->'source') and app_private.die_json_optional_text(c->'notes'),
  false);
$$;

create function app_private.die_profile_payload_is_valid(kind text, profile_id uuid, p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare cylinder jsonb; mode jsonb; cylinder_ids text[] := '{}';
begin
  if pg_catalog.jsonb_typeof(p) <> 'object' or p->>'id' is distinct from profile_id::text
    or not app_private.die_json_text(p->'name') or not app_private.die_json_text(p->'manufacturer') or not app_private.die_json_text(p->'model')
    or not app_private.die_json_optional_text(p->'notes') then
    return false;
  end if;
  if kind = 'press' then
    return app_private.die_json_positive(p->'maxPrintableWidthMm') and app_private.die_json_positive(p->'maxPrintRepeatMm') and app_private.die_json_bool(p->'locallyVerified');
  elsif kind <> 'finisher' then
    return false;
  end if;
  if (p ? 'maxWebWidthMm' and not app_private.die_json_positive(p->'maxWebWidthMm'))
    or (p ? 'minWebWidthMm' and not app_private.die_json_positive(p->'minWebWidthMm'))
    or (p ? 'maxSemiRotaryRepeatMm' and not app_private.die_json_positive(p->'maxSemiRotaryRepeatMm'))
    or not app_private.die_json_nonnegative(p->'defaultCuttingMarginMm')
    or not app_private.die_json_positive(p->'defaultDistortionFactor')
    or not app_private.die_json_bool(p->'physicalWebCheckRequiredForOrdering')
    or not app_private.die_json_bool(p->'registrationMarkCheckRequiredForReview')
    or not app_private.die_json_bool(p->'sensorCheckRequiredForReview')
    or not app_private.die_json_bool(p->'tolerancesCheckRequiredForReview')
    or not app_private.die_json_bool(p->'dielineReferenceRequiredForReview')
    or not app_private.die_json_bool(p->'supplierNotesRequiredForReview')
    or not app_private.die_json_bool(p->'operatorReviewRequiredForReview')
    or pg_catalog.jsonb_typeof(p->'supportedModes') is distinct from 'array' or pg_catalog.jsonb_array_length(p->'supportedModes') = 0
    or pg_catalog.jsonb_typeof(p->'cylinders') is distinct from 'array' then
    return false;
  end if;
  for mode in select value from pg_catalog.jsonb_array_elements(p->'supportedModes') loop
    if not coalesce(pg_catalog.jsonb_typeof(mode) = 'string' and mode #>> '{}' in ('none','cylinderOff','fullRotary','semiRotary'), false) then return false; end if;
  end loop;
  for cylinder in select value from pg_catalog.jsonb_array_elements(p->'cylinders') loop
    if not app_private.die_cylinder_is_valid(cylinder) or (cylinder->>'id') = any(cylinder_ids) then return false; end if;
    cylinder_ids := cylinder_ids || (cylinder->>'id');
  end loop;
  return true;
end $$;

create function app_private.die_design_is_valid(design jsonb, die_id uuid, press_payload jsonb, finisher_payload jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare label jsonb := design->'label'; layout jsonb := design->'layout'; field text;
begin
  if pg_catalog.jsonb_typeof(design) <> 'object' or design->>'id' is distinct from die_id::text
    or not app_private.die_json_text(design->'name') or pg_catalog.length(design->>'name') > 200
    or design->>'pressProfileId' is distinct from press_payload->>'id'
    or design->>'finisherProfileId' is distinct from finisher_payload->>'id'
    or not coalesce(design->>'dieCutMode' in ('none','cylinderOff','fullRotary','semiRotary'), false)
    or pg_catalog.jsonb_typeof(label) is distinct from 'object'
    or not coalesce(label->>'shape' in ('rectangle','roundedRectangle','circle','ellipse'), false)
    or not app_private.die_json_positive(label->'widthMm') or not app_private.die_json_positive(label->'lengthMm')
    or not app_private.die_json_nonnegative(label->'cornerRadiusMm')
    or not coalesce(app_private.die_json_number(label->'rotationDegrees') in (0, 90), false)
    or pg_catalog.jsonb_typeof(layout) is distinct from 'object'
    or not app_private.die_json_positive_integer(layout->'labelsAcross') or not app_private.die_json_positive_integer(layout->'labelsAround')
    or not app_private.die_json_nonnegative(layout->'gapAcrossMm') or not app_private.die_json_nonnegative(layout->'gapAroundMm')
    or not app_private.die_json_nonnegative(design->'cuttingMarginMm')
    or pg_catalog.jsonb_typeof(design->'certificate') is distinct from 'object'
    or not app_private.die_json_bool(design->'certificate'->'perforation')
    or not app_private.die_json_bool(design->'archived')
    or not app_private.die_json_text(design->'createdAt') or not app_private.die_json_text(design->'updatedAt')
    or (design ? 'registrationMarkPitchMm' and not app_private.die_json_positive(design->'registrationMarkPitchMm'))
    or (design ? 'webWidthMm' and not app_private.die_json_positive(design->'webWidthMm')) then
    return false;
  end if;
  foreach field in array array['leadingPlateMarginMm','trailingPlateMarginMm','requiredLeftEdgeMarginMm','requiredRightEdgeMarginMm'] loop
    if design ? field and not app_private.die_json_nonnegative(design->field) then return false; end if;
  end loop;
  foreach field in array array['plateMarginsVerification','physicalWebVerification','registrationRequirementsVerification','sensorRequirementsVerification','tolerancesVerification','operatorReviewVerification'] loop
    if not app_private.die_json_verification(design->field) then return false; end if;
  end loop;
  if design ? 'cylinderProfileId' and not exists (
    select 1 from pg_catalog.jsonb_array_elements(finisher_payload->'cylinders') c where c->>'id' = design->>'cylinderProfileId'
  ) then
    return false;
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table app_private.die_machine_profiles (
  id uuid primary key,
  kind text not null check (kind in ('press', 'finisher')),
  created_by uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

create table app_private.die_machine_profile_versions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references app_private.die_machine_profiles(id),
  version_no integer not null check (version_no > 0),
  payload jsonb not null,
  status text not null check (status in ('active', 'superseded')),
  reason text not null check (pg_catalog.length(pg_catalog.btrim(reason)) between 1 and 500),
  created_by uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now(),
  unique (profile_id, version_no)
);
create unique index die_machine_profile_versions_one_active on app_private.die_machine_profile_versions(profile_id) where status = 'active';

create table app_private.die_types (
  id uuid primary key,
  name text not null,
  wink_number text not null check (pg_catalog.length(pg_catalog.btrim(wink_number)) between 1 and 100 and wink_number = pg_catalog.btrim(wink_number)),
  design jsonb not null,
  press_profile_version_id uuid not null references app_private.die_machine_profile_versions(id),
  finisher_profile_version_id uuid not null references app_private.die_machine_profile_versions(id),
  usable_quantity integer not null check (usable_quantity >= 0),
  low_stock_threshold integer not null default 0 check (low_stock_threshold >= 0),
  archived boolean not null default false,
  version bigint not null default 1,
  created_by uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now(),
  updated_by uuid not null references public.user_profiles(user_id),
  updated_at timestamptz not null default now(),
  check (name = design->>'name')
);
-- D-190 / D-189: unique among non-archived records, ignoring case and spaces.
create unique index die_types_active_name on app_private.die_types(pg_catalog.lower(pg_catalog.btrim(name))) where not archived;
create unique index die_types_active_wink on app_private.die_types(pg_catalog.lower(wink_number)) where not archived;

create table app_private.die_type_history (
  id bigint generated always as identity primary key,
  die_type_id uuid not null references app_private.die_types(id),
  record_version bigint not null,
  action text not null check (action in ('create', 'save_design', 'archive', 'restore', 'threshold')),
  before_design jsonb,
  after_design jsonb,
  press_profile_version_id uuid not null references app_private.die_machine_profile_versions(id),
  finisher_profile_version_id uuid not null references app_private.die_machine_profile_versions(id),
  before_threshold integer,
  after_threshold integer,
  reason text,
  actor_user_id uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

create table app_private.die_quantity_movements (
  id bigint generated always as identity primary key,
  operation_id uuid not null unique,
  die_type_id uuid not null references app_private.die_types(id),
  movement_type text not null check (movement_type in ('opening', 'discard', 'receipt', 'correction')),
  delta integer not null,
  before_count integer not null check (before_count >= 0),
  after_count integer not null check (after_count >= 0),
  reason_code text,
  reason_note text,
  actor_user_id uuid not null references public.user_profiles(user_id),
  actor_context text not null default 'named_user',
  created_at timestamptz not null default now(),
  check (after_count = before_count + delta)
);

create trigger die_type_history_append_only before update or delete on app_private.die_type_history
for each row execute function app_private.reject_evidence_mutation();
create trigger die_quantity_movements_append_only before update or delete on app_private.die_quantity_movements
for each row execute function app_private.reject_evidence_mutation();
create trigger die_machine_profile_versions_payload_immutable before delete on app_private.die_machine_profile_versions
for each row execute function app_private.reject_evidence_mutation();

create function app_private.die_profile_version_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Versions are immutable; only the active -> superseded status change is allowed.
  if new.id <> old.id or new.profile_id <> old.profile_id or new.version_no <> old.version_no or new.payload <> old.payload
    or new.reason <> old.reason or new.created_by <> old.created_by or new.created_at <> old.created_at
    or not (old.status = 'active' and new.status = 'superseded') then
    raise exception using errcode = '55000', message = 'PRINTLAB_IMMUTABLE_EVIDENCE';
  end if;
  return new;
end $$;
create trigger die_machine_profile_versions_immutable before update on app_private.die_machine_profile_versions
for each row execute function app_private.die_profile_version_guard();

revoke all on app_private.die_machine_profiles, app_private.die_machine_profile_versions, app_private.die_types,
  app_private.die_type_history, app_private.die_quantity_movements from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------------
create function app_private.die_require_session() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_private.current_session_meets_assurance() then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  return auth.uid();
end $$;

create function app_private.die_require_permission(code text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_private.has_permission(code) then
    raise exception using errcode = '42501', message = 'PRINTLAB_PERMISSION_DENIED';
  end if;
  return auth.uid();
end $$;

create function app_private.list_die_machine_profiles()
returns table(profile_id uuid, kind text, version_id uuid, version_no integer, payload jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.die_require_session();
  return query select p.id, p.kind, v.id, v.version_no, v.payload, v.created_at
    from app_private.die_machine_profiles p
    join app_private.die_machine_profile_versions v on v.profile_id = p.id and v.status = 'active'
    order by p.kind, v.payload->>'name', p.id;
end $$;

create function app_private.publish_die_machine_profile_version(p_profile_id uuid, p_kind text, p_expected_version_no integer, p_payload jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.settings_manage'); existing app_private.die_machine_profiles%rowtype;
  current_version app_private.die_machine_profile_versions%rowtype; new_id uuid; note text := nullif(pg_catalog.btrim(p_reason), '');
begin
  if p_profile_id is null or note is null or pg_catalog.length(note) > 500 or not app_private.die_profile_payload_is_valid(p_kind, p_profile_id, p_payload) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PROFILE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('die-profile:' || p_profile_id::text, 0));
  select * into existing from app_private.die_machine_profiles where id = p_profile_id;
  if not found then
    if p_expected_version_no is not null then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
    insert into app_private.die_machine_profiles(id, kind, created_by) values (p_profile_id, p_kind, actor);
  else
    if existing.kind <> p_kind then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_PROFILE'; end if;
    select * into current_version from app_private.die_machine_profile_versions where profile_id = p_profile_id and status = 'active' for update;
    if p_expected_version_no is null or current_version.version_no is distinct from p_expected_version_no then
      raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD';
    end if;
    update app_private.die_machine_profile_versions set status = 'superseded' where id = current_version.id;
  end if;
  insert into app_private.die_machine_profile_versions(profile_id, version_no, payload, status, reason, created_by)
    values (p_profile_id, coalesce(current_version.version_no, 0) + 1, p_payload, 'active', note, actor) returning id into new_id;
  perform public.append_security_audit_event(actor, 'named_user', 'dies.profile.publish', 'succeeded', 'die_machine_profile', p_profile_id::text,
    pg_catalog.jsonb_build_object('kind', p_kind, 'version_no', coalesce(current_version.version_no, 0) + 1, 'version_id', new_id));
  return new_id;
end $$;

create function app_private.list_die_types(p_include_archived boolean default false)
returns table(id uuid, name text, wink_number text, design jsonb, usable_quantity integer, low_stock_threshold integer, archived boolean, version bigint,
  press_profile_version_id uuid, finisher_profile_version_id uuid, press_payload jsonb, finisher_payload jsonb, newer_profile_available boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.die_require_session();
  return query select d.id, d.name, d.wink_number, d.design, d.usable_quantity, d.low_stock_threshold, d.archived, d.version,
      d.press_profile_version_id, d.finisher_profile_version_id, pv.payload, fv.payload,
      (pv.status <> 'active' or fv.status <> 'active'), d.updated_at
    from app_private.die_types d
    join app_private.die_machine_profile_versions pv on pv.id = d.press_profile_version_id
    join app_private.die_machine_profile_versions fv on fv.id = d.finisher_profile_version_id
    where not d.archived or p_include_archived
    order by pg_catalog.lower(d.name), d.id;
end $$;

create function app_private.die_pinned_payloads(p_press_version uuid, p_finisher_version uuid, out press_payload jsonb, out finisher_payload jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  select v.payload into press_payload from app_private.die_machine_profile_versions v join app_private.die_machine_profiles p on p.id = v.profile_id
    where v.id = p_press_version and p.kind = 'press' and v.status = 'active';
  select v.payload into finisher_payload from app_private.die_machine_profile_versions v join app_private.die_machine_profiles p on p.id = v.profile_id
    where v.id = p_finisher_version and p.kind = 'finisher' and v.status = 'active';
  -- New pins must use the currently active versions (D-185); a superseded version is stale.
  if press_payload is null or finisher_payload is null then
    raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD';
  end if;
end $$;

create function app_private.create_die_type(p_operation_id uuid, p_wink_number text, p_design jsonb, p_press_version uuid, p_finisher_version uuid, p_opening_quantity integer, p_threshold integer)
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
  perform public.append_security_audit_event(actor, 'named_user', 'dies.record.create', 'succeeded', 'die_type', die_id::text,
    pg_catalog.jsonb_build_object('opening_quantity', p_opening_quantity, 'threshold', p_threshold));
  return die_id;
end $$;

create function app_private.save_die_design(p_id uuid, p_expected_version bigint, p_design jsonb, p_press_version uuid, p_finisher_version uuid, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.designs_edit'); current_row app_private.die_types%rowtype; pinned record; new_version bigint;
begin
  if p_id is null or p_expected_version is null or (p_reason is not null and pg_catalog.length(p_reason) > 500) then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  select * into current_row from app_private.die_types where id = p_id for update;
  if not found or current_row.archived then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if current_row.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  select * into pinned from app_private.die_pinned_payloads(p_press_version, p_finisher_version);
  if not app_private.die_design_is_valid(p_design, p_id, pinned.press_payload, pinned.finisher_payload) or (p_design->>'archived')::boolean then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  begin
    update app_private.die_types set name = p_design->>'name', design = p_design, press_profile_version_id = p_press_version,
      finisher_profile_version_id = p_finisher_version, version = version + 1, updated_by = actor, updated_at = now()
      where id = p_id returning version into new_version;
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_DIE_DUPLICATE';
  end;
  insert into app_private.die_type_history(die_type_id, record_version, action, before_design, after_design, press_profile_version_id, finisher_profile_version_id, reason, actor_user_id)
    values (p_id, new_version, 'save_design', current_row.design, p_design, p_press_version, p_finisher_version, nullif(pg_catalog.btrim(p_reason), ''), actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.design.save', 'succeeded', 'die_type', p_id::text,
    pg_catalog.jsonb_build_object('previous_version', p_expected_version,
      'profile_versions_changed', current_row.press_profile_version_id <> p_press_version or current_row.finisher_profile_version_id <> p_finisher_version));
  return new_version;
end $$;

create function app_private.set_die_archived(p_id uuid, p_expected_version bigint, p_archived boolean, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.designs_edit'); current_row app_private.die_types%rowtype; new_version bigint;
  note text := nullif(pg_catalog.btrim(p_reason), '');
begin
  if p_id is null or p_expected_version is null or p_archived is null or note is null or pg_catalog.length(note) > 500 then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE';
  end if;
  select * into current_row from app_private.die_types where id = p_id for update;
  if not found or current_row.archived = p_archived then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  if current_row.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  -- Slice 4 adds clearing an active preset assignment here (D-186); no assignments exist yet.
  begin
    update app_private.die_types set archived = p_archived, version = version + 1, updated_by = actor, updated_at = now()
      where id = p_id returning version into new_version;
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'PRINTLAB_DIE_DUPLICATE';
  end;
  insert into app_private.die_type_history(die_type_id, record_version, action, press_profile_version_id, finisher_profile_version_id, reason, actor_user_id)
    values (p_id, new_version, case when p_archived then 'archive' else 'restore' end, current_row.press_profile_version_id, current_row.finisher_profile_version_id, note, actor);
  perform public.append_security_audit_event(actor, 'named_user', case when p_archived then 'dies.record.archive' else 'dies.record.restore' end, 'succeeded', 'die_type', p_id::text,
    pg_catalog.jsonb_build_object('previous_version', p_expected_version));
  return new_version;
end $$;

create function app_private.set_die_threshold(p_id uuid, p_expected_version bigint, p_threshold integer, p_reason text)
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
  perform public.append_security_audit_event(actor, 'named_user', 'dies.threshold.set', 'succeeded', 'die_type', p_id::text,
    pg_catalog.jsonb_build_object('before', current_row.low_stock_threshold, 'after', p_threshold));
  return new_version;
end $$;

create function app_private.list_die_type_history(p_id uuid)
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
    order by 10 desc;
end $$;

-- ---------------------------------------------------------------------------
-- Grants and public wrappers (security invoker, as elsewhere in Suite)
-- ---------------------------------------------------------------------------
revoke all on function
  app_private.die_json_number(jsonb), app_private.die_json_text(jsonb), app_private.die_json_optional_text(jsonb), app_private.die_json_bool(jsonb),
  app_private.die_json_positive(jsonb), app_private.die_json_nonnegative(jsonb), app_private.die_json_positive_integer(jsonb), app_private.die_json_verification(jsonb),
  app_private.die_cylinder_is_valid(jsonb), app_private.die_profile_payload_is_valid(text, uuid, jsonb), app_private.die_design_is_valid(jsonb, uuid, jsonb, jsonb),
  app_private.die_profile_version_guard(), app_private.die_require_session(), app_private.die_require_permission(text),
  app_private.die_pinned_payloads(uuid, uuid),
  app_private.list_die_machine_profiles(), app_private.publish_die_machine_profile_version(uuid, text, integer, jsonb, text),
  app_private.list_die_types(boolean), app_private.create_die_type(uuid, text, jsonb, uuid, uuid, integer, integer),
  app_private.save_die_design(uuid, bigint, jsonb, uuid, uuid, text), app_private.set_die_archived(uuid, bigint, boolean, text),
  app_private.set_die_threshold(uuid, bigint, integer, text), app_private.list_die_type_history(uuid)
from public, anon, authenticated;
grant execute on function
  app_private.list_die_machine_profiles(), app_private.publish_die_machine_profile_version(uuid, text, integer, jsonb, text),
  app_private.list_die_types(boolean), app_private.create_die_type(uuid, text, jsonb, uuid, uuid, integer, integer),
  app_private.save_die_design(uuid, bigint, jsonb, uuid, uuid, text), app_private.set_die_archived(uuid, bigint, boolean, text),
  app_private.set_die_threshold(uuid, bigint, integer, text), app_private.list_die_type_history(uuid)
to authenticated;

create function public.list_die_machine_profiles()
returns table(profile_id uuid, kind text, version_id uuid, version_no integer, payload jsonb, created_at timestamptz)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_machine_profiles(); $$;
create function public.publish_die_machine_profile_version(p_profile_id uuid, p_kind text, p_expected_version_no integer, p_payload jsonb, p_reason text)
returns uuid language sql security invoker set search_path = '' as $$ select app_private.publish_die_machine_profile_version(p_profile_id, p_kind, p_expected_version_no, p_payload, p_reason); $$;
create function public.list_die_types(p_include_archived boolean default false)
returns table(id uuid, name text, wink_number text, design jsonb, usable_quantity integer, low_stock_threshold integer, archived boolean, version bigint,
  press_profile_version_id uuid, finisher_profile_version_id uuid, press_payload jsonb, finisher_payload jsonb, newer_profile_available boolean, updated_at timestamptz)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_types(p_include_archived); $$;
create function public.create_die_type(p_operation_id uuid, p_wink_number text, p_design jsonb, p_press_version uuid, p_finisher_version uuid, p_opening_quantity integer, p_threshold integer)
returns uuid language sql security invoker set search_path = '' as $$ select app_private.create_die_type(p_operation_id, p_wink_number, p_design, p_press_version, p_finisher_version, p_opening_quantity, p_threshold); $$;
create function public.save_die_design(p_id uuid, p_expected_version bigint, p_design jsonb, p_press_version uuid, p_finisher_version uuid, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.save_die_design(p_id, p_expected_version, p_design, p_press_version, p_finisher_version, p_reason); $$;
create function public.set_die_archived(p_id uuid, p_expected_version bigint, p_archived boolean, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.set_die_archived(p_id, p_expected_version, p_archived, p_reason); $$;
create function public.set_die_threshold(p_id uuid, p_expected_version bigint, p_threshold integer, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.set_die_threshold(p_id, p_expected_version, p_threshold, p_reason); $$;
create function public.list_die_type_history(p_id uuid)
returns table(entry_kind text, action text, record_version bigint, quantity_before integer, quantity_after integer, threshold_before integer, threshold_after integer,
  reason text, actor_name text, created_at timestamptz)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_type_history(p_id); $$;

revoke all on function
  public.list_die_machine_profiles(), public.publish_die_machine_profile_version(uuid, text, integer, jsonb, text),
  public.list_die_types(boolean), public.create_die_type(uuid, text, jsonb, uuid, uuid, integer, integer),
  public.save_die_design(uuid, bigint, jsonb, uuid, uuid, text), public.set_die_archived(uuid, bigint, boolean, text),
  public.set_die_threshold(uuid, bigint, integer, text), public.list_die_type_history(uuid)
from public, anon, authenticated;
grant execute on function
  public.list_die_machine_profiles(), public.publish_die_machine_profile_version(uuid, text, integer, jsonb, text),
  public.list_die_types(boolean), public.create_die_type(uuid, text, jsonb, uuid, uuid, integer, integer),
  public.save_die_design(uuid, bigint, jsonb, uuid, uuid, text), public.set_die_archived(uuid, bigint, boolean, text),
  public.set_die_threshold(uuid, bigint, integer, text), public.list_die_type_history(uuid)
to authenticated;
