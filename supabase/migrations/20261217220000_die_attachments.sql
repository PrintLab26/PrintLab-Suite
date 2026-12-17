-- Die slice 6: attachments (architecture §4, §9; D-184, D-199, D-200).
-- A private Storage bucket holds PDF, PNG, JPEG and WebP files up to 20 MB.
-- Signed-in users have no upload, update or delete access to it: the
-- die-attachment-upload Edge Function checks each file and stores it, then
-- registers it here with the caller's own session. Replacing a file adds a new
-- version; files are never deleted while the die record exists. The legacy
-- reference-file text and purchase readiness are unchanged (D-040).

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('die-attachments', 'die-attachments', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table app_private.die_attachments (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique,
  die_type_id uuid not null references app_private.die_types(id),
  logical_name text not null check (pg_catalog.length(logical_name) between 1 and 120 and logical_name = pg_catalog.btrim(logical_name)),
  name_key text not null,
  version_no integer not null check (version_no > 0),
  file_name text not null check (pg_catalog.length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid not null references public.user_profiles(user_id),
  uploaded_at timestamptz not null default now(),
  archived boolean not null default false,
  archived_by uuid references public.user_profiles(user_id),
  archived_at timestamptz,
  version bigint not null default 1,
  unique (die_type_id, name_key, version_no),
  check (name_key = pg_catalog.lower(logical_name)),
  check (archived = (archived_at is not null))
);

create table app_private.die_attachment_events (
  id bigint generated always as identity primary key,
  attachment_id uuid not null references app_private.die_attachments(id),
  action text not null check (action in ('upload', 'archive', 'restore')),
  reason text,
  actor_user_id uuid not null references public.user_profiles(user_id),
  created_at timestamptz not null default now()
);

create trigger die_attachment_events_append_only before update or delete on app_private.die_attachment_events
for each row execute function app_private.reject_evidence_mutation();
create trigger die_attachments_no_delete before delete on app_private.die_attachments
for each row execute function app_private.reject_evidence_mutation();

revoke all on app_private.die_attachments, app_private.die_attachment_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage access: signed-in users with an authorized session may read (and so
-- create short-lived signed links for) die attachments. No insert, update or
-- delete policy exists, so only the upload function's service role can write.
-- ---------------------------------------------------------------------------
create function app_private.die_has_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and app_private.current_session_meets_assurance();
$$;
revoke all on function app_private.die_has_session() from public, anon;
grant execute on function app_private.die_has_session() to authenticated;

create policy die_attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'die-attachments' and app_private.die_has_session());

-- ---------------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------------
-- Called by the upload function with the caller's session after it has checked
-- and stored the file at '<die id>/<operation id>.<extension>'. Idempotent by
-- operation id, so a retried upload registers the same version once.
create function app_private.register_die_attachment(p_operation_id uuid, p_die_id uuid, p_logical_name text, p_file_name text,
  p_storage_path text, p_mime_type text, p_size_bytes bigint, p_sha256 text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.designs_edit');
  name text := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_logical_name, '')), '\s+', ' ', 'g');
  file text := nullif(pg_catalog.btrim(p_file_name), '');
  prior app_private.die_attachments%rowtype; stored jsonb; next_no integer; created uuid;
begin
  if p_operation_id is null or p_die_id is null or name = '' or pg_catalog.length(name) > 120 or file is null or pg_catalog.length(file) > 255
     or p_storage_path is null or p_mime_type is null or p_size_bytes is null or p_sha256 is null then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_FILE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operation_id::text, 0));
  select * into prior from app_private.die_attachments where operation_id = p_operation_id;
  if found then
    if prior.die_type_id <> p_die_id or prior.uploaded_by <> actor or prior.storage_path <> p_storage_path or prior.sha256 <> pg_catalog.lower(p_sha256) or prior.name_key <> pg_catalog.lower(name) then
      raise exception using errcode = '22023', message = 'PRINTLAB_OPERATION_CONFLICT';
    end if;
    return prior.id;
  end if;
  perform 1 from app_private.die_types where id = p_die_id and not archived for update;
  if not found then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_DIE'; end if;
  -- The stored object must exist where the function puts it, match the
  -- declared size and type, and not be registered already.
  if p_storage_path !~ ('^' || p_die_id::text || '/' || p_operation_id::text || '\.(pdf|png|jpg|webp)$') then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_FILE';
  end if;
  select o.metadata into stored from storage.objects o where o.bucket_id = 'die-attachments' and o.name = p_storage_path;
  if not found or (stored->>'size')::bigint is distinct from p_size_bytes or stored->>'mimetype' is distinct from p_mime_type then
    raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_FILE';
  end if;
  select coalesce(max(a.version_no), 0) + 1 into next_no from app_private.die_attachments a
    where a.die_type_id = p_die_id and a.name_key = pg_catalog.lower(name);
  insert into app_private.die_attachments(operation_id, die_type_id, logical_name, name_key, version_no, file_name, storage_path, mime_type, size_bytes, sha256, uploaded_by)
    values (p_operation_id, p_die_id, name, pg_catalog.lower(name), next_no, file, p_storage_path, p_mime_type, p_size_bytes, pg_catalog.lower(p_sha256), actor)
    returning id into created;
  insert into app_private.die_attachment_events(attachment_id, action, actor_user_id) values (created, 'upload', actor);
  perform public.append_security_audit_event(actor, 'named_user', 'dies.file.upload', 'succeeded', 'die_attachment', created::text,
    pg_catalog.jsonb_build_object('die_type_id', p_die_id, 'version_no', next_no, 'mime_type', p_mime_type, 'size_bytes', p_size_bytes));
  return created;
end $$;

create function app_private.set_die_attachment_archived(p_attachment_id uuid, p_expected_version bigint, p_archived boolean, p_reason text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare actor uuid := app_private.die_require_permission('dies.designs_edit'); note text := app_private.die_note(p_reason);
  attachment app_private.die_attachments%rowtype; new_version bigint;
begin
  if p_attachment_id is null or p_expected_version is null or p_archived is null then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_FILE'; end if;
  select * into attachment from app_private.die_attachments where id = p_attachment_id for update;
  if not found or attachment.archived = p_archived then raise exception using errcode = '22023', message = 'PRINTLAB_INVALID_FILE'; end if;
  if attachment.version <> p_expected_version then raise exception using errcode = '40001', message = 'PRINTLAB_STALE_RECORD'; end if;
  update app_private.die_attachments set archived = p_archived, archived_by = case when p_archived then actor end,
    archived_at = case when p_archived then now() end, version = version + 1
    where id = p_attachment_id returning version into new_version;
  insert into app_private.die_attachment_events(attachment_id, action, reason, actor_user_id)
    values (p_attachment_id, case when p_archived then 'archive' else 'restore' end, note, actor);
  perform public.append_security_audit_event(actor, 'named_user', case when p_archived then 'dies.file.archive' else 'dies.file.restore' end,
    'succeeded', 'die_attachment', p_attachment_id::text, pg_catalog.jsonb_build_object('die_type_id', attachment.die_type_id));
  return new_version;
end $$;

create function app_private.list_die_attachments(p_die_id uuid, p_include_archived boolean default false)
returns table(id uuid, die_type_id uuid, logical_name text, version_no integer, latest boolean, file_name text, mime_type text, size_bytes bigint,
  sha256 text, storage_path text, uploaded_by_name text, uploaded_at timestamptz, archived boolean, archived_at timestamptz, version bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.die_require_session();
  return query select a.id, a.die_type_id, a.logical_name, a.version_no,
      a.version_no = max(a.version_no) over (partition by a.die_type_id, a.name_key), a.file_name, a.mime_type, a.size_bytes, a.sha256, a.storage_path,
      u.display_name, a.uploaded_at, a.archived, a.archived_at, a.version
    from app_private.die_attachments a
    join public.user_profiles u on u.user_id = a.uploaded_by
    where a.die_type_id = p_die_id and (p_include_archived or not a.archived)
    order by a.name_key, a.version_no desc;
end $$;

-- Record history also lists file events.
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
    select 'order'::text, oh.action, null::bigint, (oh.before_state->>'ordered_quantity')::integer, (oh.after_state->>'ordered_quantity')::integer,
        null::integer, null::integer,
        nullif(pg_catalog.concat_ws(' · ', oh.after_state->>'reference', oh.after_state->>'expected_date', oh.reason), ''), u.display_name, oh.created_at
      from app_private.die_order_history oh
      join app_private.die_orders o on o.id = oh.order_id
      join public.user_profiles u on u.user_id = oh.actor_user_id
      where o.die_type_id = p_id and oh.action not in ('receipt', 'completed')
    union all
    select 'file'::text, fe.action, null::bigint, null::integer, null::integer, null::integer, null::integer,
        f.logical_name || ' v' || f.version_no::text || coalesce(' · ' || fe.reason, ''), u.display_name, fe.created_at
      from app_private.die_attachment_events fe
      join app_private.die_attachments f on f.id = fe.attachment_id
      join public.user_profiles u on u.user_id = fe.actor_user_id where f.die_type_id = p_id
    order by 10 desc;
end $$;

-- ---------------------------------------------------------------------------
-- Grants and public wrappers
-- ---------------------------------------------------------------------------
revoke all on function
  app_private.register_die_attachment(uuid, uuid, text, text, text, text, bigint, text),
  app_private.set_die_attachment_archived(uuid, bigint, boolean, text), app_private.list_die_attachments(uuid, boolean)
from public, anon, authenticated;
grant execute on function
  app_private.register_die_attachment(uuid, uuid, text, text, text, text, bigint, text),
  app_private.set_die_attachment_archived(uuid, bigint, boolean, text), app_private.list_die_attachments(uuid, boolean)
to authenticated;

create function public.register_die_attachment(p_operation_id uuid, p_die_id uuid, p_logical_name text, p_file_name text,
  p_storage_path text, p_mime_type text, p_size_bytes bigint, p_sha256 text)
returns uuid language sql security invoker set search_path = '' as $$
  select app_private.register_die_attachment(p_operation_id, p_die_id, p_logical_name, p_file_name, p_storage_path, p_mime_type, p_size_bytes, p_sha256); $$;
create function public.set_die_attachment_archived(p_attachment_id uuid, p_expected_version bigint, p_archived boolean, p_reason text)
returns bigint language sql security invoker set search_path = '' as $$ select app_private.set_die_attachment_archived(p_attachment_id, p_expected_version, p_archived, p_reason); $$;
create function public.list_die_attachments(p_die_id uuid, p_include_archived boolean default false)
returns table(id uuid, die_type_id uuid, logical_name text, version_no integer, latest boolean, file_name text, mime_type text, size_bytes bigint,
  sha256 text, storage_path text, uploaded_by_name text, uploaded_at timestamptz, archived boolean, archived_at timestamptz, version bigint)
language sql security invoker set search_path = '' as $$ select * from app_private.list_die_attachments(p_die_id, p_include_archived); $$;

revoke all on function
  public.register_die_attachment(uuid, uuid, text, text, text, text, bigint, text),
  public.set_die_attachment_archived(uuid, bigint, boolean, text), public.list_die_attachments(uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.register_die_attachment(uuid, uuid, text, text, text, text, bigint, text),
  public.set_die_attachment_archived(uuid, bigint, boolean, text), public.list_die_attachments(uuid, boolean)
to authenticated;
