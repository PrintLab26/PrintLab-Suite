-- SYNTHETIC TEST HARNESS ONLY. Not Supabase Auth and never for hosted use.
do $$ begin
  if current_database() <> 'herma_synthetic' or inet_server_addr() <> '127.0.0.1'::inet
     or inet_server_port() <> 55439 then raise exception 'Wrong test target'; end if;
  if exists (select 1 from pg_namespace where nspname in ('auth','app_private','extensions'))
     or exists (select 1 from pg_roles where rolname in ('anon','authenticated','service_role'))
  then raise exception 'Target is not an empty synthetic cluster'; end if;
end $$;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
revoke all on schema auth from public;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema extensions to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key, instance_id uuid, aud text, role text, email text,
  encrypted_password text, created_at timestamptz, updated_at timestamptz
);
create table auth.sessions (
  id uuid primary key, user_id uuid references auth.users(id),
  created_at timestamptz, updated_at timestamptz, refreshed_at timestamptz,
  aal text, factor_id uuid
);
create table auth.mfa_factors (
  id uuid primary key, user_id uuid references auth.users(id), factor_type text,
  status text, created_at timestamptz
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt()->>'sub', '')::uuid
$$;
revoke all on all tables in schema auth from public, anon, authenticated;
revoke all on function auth.jwt(), auth.uid() from public;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;
