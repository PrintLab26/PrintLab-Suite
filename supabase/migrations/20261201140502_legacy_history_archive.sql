-- D-073/D-092/D-150: owner-supplied legacy CSV archive; never changes stock.
create table app_private.legacy_history_archives (
  id uuid primary key,
  actor_user_id uuid not null references public.user_profiles(user_id),
  session_id uuid not null,
  archived_at timestamptz not null default now(),
  source_date date not null,
  original_filename text not null,
  original_file bytea not null check (octet_length(original_file) between 1 and 5000000)
);
revoke all on app_private.legacy_history_archives from public,anon,authenticated;
create trigger legacy_history_archives_immutable before update or delete on app_private.legacy_history_archives for each row execute function app_private.reject_evidence_mutation();

create function app_private.archive_legacy_history(p_id uuid,p_date date,p_filename text,p_file bytea) returns uuid
language plpgsql security definer set search_path='' as $$
declare prior app_private.legacy_history_archives%rowtype; decoded text;
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if p_id is null or p_date is null or p_file is null or octet_length(p_file) not between 1 and 5000000 or p_filename is null or length(p_filename)>255 or right(lower(p_filename),4)<>'.csv' or p_filename ~ '[/\\]' then raise exception using errcode='22023',message='PRINTLAB_INVALID_ARCHIVE'; end if;
  decoded:=convert_from(p_file,'UTF8');
  if nullif(btrim(decoded),'') is null then raise exception using errcode='22023',message='PRINTLAB_INVALID_ARCHIVE'; end if;
  perform pg_advisory_xact_lock(hashtextextended('legacy-archive:'||p_id::text,0));
  select * into prior from app_private.legacy_history_archives where id=p_id;
  if found then
    if prior.actor_user_id=auth.uid() and prior.source_date=p_date and prior.original_filename=p_filename and prior.original_file=p_file then return p_id; end if;
    raise exception using errcode='22023',message='PRINTLAB_OPERATION_CONFLICT';
  end if;
  insert into app_private.legacy_history_archives(id,actor_user_id,session_id,source_date,original_filename,original_file) values(p_id,auth.uid(),app_private.request_session_id(),p_date,p_filename,p_file);
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.legacy_archive.created','succeeded','legacy_history_archive',p_id::text,jsonb_build_object('source_date',p_date));
  return p_id;
end $$;

create function app_private.list_legacy_history_archives() returns table(id uuid,source_date date,archived_at timestamptz,original_filename text)
language plpgsql security definer set search_path='' as $$
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select a.id,a.source_date,a.archived_at,a.original_filename from app_private.legacy_history_archives a order by a.archived_at desc,a.id;
end $$;
create function app_private.read_legacy_history_archive(p_id uuid) returns table(original_filename text,file_base64 text)
language plpgsql security definer set search_path='' as $$
begin
  if app_private.import_preview_access() <> 'ready' then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if not exists(select 1 from app_private.legacy_history_archives a where a.id=p_id) then return; end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','inventory.legacy_archive.exported','succeeded','legacy_history_archive',p_id::text,'{}'::jsonb);
  return query select a.original_filename,encode(a.original_file,'base64') from app_private.legacy_history_archives a where a.id=p_id;
end $$;
create function public.archive_legacy_history(p_id uuid,p_date date,p_filename text,p_file bytea) returns uuid language sql security invoker set search_path='' as $$ select app_private.archive_legacy_history(p_id,p_date,p_filename,p_file); $$;
create function public.list_legacy_history_archives() returns table(id uuid,source_date date,archived_at timestamptz,original_filename text) language sql security invoker set search_path='' as $$ select * from app_private.list_legacy_history_archives(); $$;
create function public.read_legacy_history_archive(p_id uuid) returns table(original_filename text,file_base64 text) language sql security invoker set search_path='' as $$ select * from app_private.read_legacy_history_archive(p_id); $$;
revoke all on function app_private.archive_legacy_history(uuid,date,text,bytea),app_private.list_legacy_history_archives(),app_private.read_legacy_history_archive(uuid),public.archive_legacy_history(uuid,date,text,bytea),public.list_legacy_history_archives(),public.read_legacy_history_archive(uuid) from public,anon,authenticated;
grant execute on function app_private.archive_legacy_history(uuid,date,text,bytea),app_private.list_legacy_history_archives(),app_private.read_legacy_history_archive(uuid),public.archive_legacy_history(uuid,date,text,bytea),public.list_legacy_history_archives(),public.read_legacy_history_archive(uuid) to authenticated;
