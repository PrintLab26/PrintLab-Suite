-- SYNTHETIC TEST HARNESS ONLY. A minimal stand-in for the Supabase Storage
-- tables that die slice 6 uses (D-199). Not Supabase Storage and never for
-- hosted use. Safe to run more than once.
do $$ begin
  -- Also allowed in the disposable die race databases (D-202).
  if (current_database() <> 'herma_synthetic' and current_database() !~ '^die_race_[0-9a-f]{12}$') or inet_server_addr() <> '127.0.0.1'::inet
     or inet_server_port() <> 55439 then raise exception 'Wrong test target'; end if;
end $$;

create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;

create table if not exists storage.buckets (
  id text primary key,
  name text not null unique,
  owner uuid,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;

-- As in Supabase, signed-in users hold table privileges and RLS policies decide.
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;
grant all on storage.buckets, storage.objects to service_role;
