-- PrintLab Suite Slice 2: identity and permission storage foundations.
-- Decisions: D-010 through D-027, D-071, D-105, D-107, D-126.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app_private;
comment on schema app_private is
  'Trusted implementation details. Never expose through the Data API.';

revoke all on schema app_private from public, anon, authenticated;

create table public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  username text not null,
  normalized_username text not null unique,
  display_name text,
  contact_email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_username_not_blank check (btrim(username) <> ''),
  constraint user_profiles_normalized_username_format check (
    normalized_username = lower(btrim(username))
    and normalized_username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'
  ),
  constraint user_profiles_contact_email_not_blank check (
    contact_email is null or btrim(contact_email) <> ''
  )
);

comment on table public.user_profiles is
  'Suite-owned profile metadata only. Passwords, password hashes, and MFA material never belong here.';

create table public.permission_definitions (
  code text primary key,
  description text not null,
  is_protected boolean not null default true,
  created_at timestamptz not null default now(),
  constraint permission_definitions_code_format check (code ~ '^[a-z][a-z0-9_.-]{2,79}$'),
  constraint permission_definitions_description_not_blank check (btrim(description) <> '')
);

create table public.user_permissions (
  user_id uuid not null references public.user_profiles(user_id) on delete restrict,
  permission_code text not null references public.permission_definitions(code) on delete restrict,
  granted_by uuid references public.user_profiles(user_id) on delete restrict,
  granted_at timestamptz not null default now(),
  primary key (user_id, permission_code)
);

create index user_permissions_permission_code_idx
  on public.user_permissions (permission_code);
create index user_permissions_granted_by_idx
  on public.user_permissions (granted_by)
  where granted_by is not null;

insert into public.permission_definitions (code, description) values
  ('users.manage', 'Create, deactivate, recover, and assign permissions to Suite users.'),
  ('system.configure', 'Change protected Suite configuration.'),
  ('technical.integrations', 'View sanitized technical events and manage approved integrations.'),
  ('formulas.edit', 'Edit a production formula without activating it.'),
  ('formulas.approve', 'Approve and activate a separately reviewed production formula.'),
  ('audit.view', 'View and export immutable security audit records.'),
  ('inventory.correct', 'Correct stock and run physical stock counts.'),
  ('inventory.history_export', 'Export material movement history.'),
  ('inventory.products_manage', 'Create, edit, archive, and configure material products.'),
  ('inventory.qr_replace', 'Replace active material QR identifiers.'),
  ('inventory.orders_manage', 'Administer material purchase orders and receipt variances.'),
  ('inventory.notifications_manage', 'Configure inventory notification recipients and subscriptions.');

create or replace function app_private.has_permission(requested_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles profile
    join public.user_permissions permission
      on permission.user_id = profile.user_id
    where profile.user_id = (select auth.uid())
      and profile.is_active
      and permission.permission_code = requested_permission
  );
$$;

revoke all on function app_private.has_permission(text) from public, anon, authenticated;

alter table public.user_profiles enable row level security;
alter table public.user_profiles force row level security;
alter table public.permission_definitions enable row level security;
alter table public.permission_definitions force row level security;
alter table public.user_permissions enable row level security;
alter table public.user_permissions force row level security;

create policy user_profiles_select_own
on public.user_profiles for select to authenticated
using (user_id = (select auth.uid()));

create policy permission_definitions_select_authenticated
on public.permission_definitions for select to authenticated
using (true);

create policy user_permissions_select_own
on public.user_permissions for select to authenticated
using (user_id = (select auth.uid()));

revoke all on table public.user_profiles from anon, authenticated;
revoke all on table public.permission_definitions from anon, authenticated;
revoke all on table public.user_permissions from anon, authenticated;
grant select on table public.user_profiles to authenticated;
grant select on table public.permission_definitions to authenticated;
grant select on table public.user_permissions to authenticated;
