-- PrintLab Suite Slice 2: immutable security evidence, technical diagnostics,
-- and provider-neutral email outbox foundations.
-- Decisions: D-015 through D-020, D-050, D-051, D-109, D-120 through D-124.

create table public.security_audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid references public.user_profiles(user_id) on delete restrict,
  actor_context text not null,
  action_code text not null,
  result_code text not null,
  target_type text not null,
  target_reference text,
  safe_metadata jsonb not null default '{}'::jsonb,
  constraint security_audit_actor_context check (
    actor_context in ('named_user', 'shared_workstation', 'system', 'attempted_account')
  ),
  constraint security_audit_result_code check (result_code in ('succeeded', 'failed', 'denied')),
  constraint security_audit_action_not_blank check (btrim(action_code) <> ''),
  constraint security_audit_target_not_blank check (btrim(target_type) <> ''),
  constraint security_audit_metadata_object check (jsonb_typeof(safe_metadata) = 'object')
);

create index security_audit_events_occurred_at_idx
  on public.security_audit_events (occurred_at desc);
create index security_audit_events_actor_user_id_idx
  on public.security_audit_events (actor_user_id, occurred_at desc)
  where actor_user_id is not null;
create index security_audit_events_action_code_idx
  on public.security_audit_events (action_code, occurred_at desc);

create table public.technical_error_catalog (
  code text primary key,
  severity text not null,
  safe_message_en text not null,
  safe_message_da text not null,
  constraint technical_error_code_format check (code ~ '^[A-Z][A-Z0-9_]{2,79}$'),
  constraint technical_error_severity check (severity in ('warning', 'error', 'critical')),
  constraint technical_error_messages_not_blank check (
    btrim(safe_message_en) <> '' and btrim(safe_message_da) <> ''
  )
);

create table public.technical_events (
  id bigint generated always as identity primary key,
  reference_id uuid not null default extensions.gen_random_uuid() unique,
  occurred_at timestamptz not null default now(),
  environment text not null,
  build_version text not null,
  module_name text not null,
  operation_name text not null,
  error_code text not null references public.technical_error_catalog(code) on delete restrict,
  severity text not null,
  result_code text not null,
  actor_user_id uuid references public.user_profiles(user_id) on delete restrict,
  session_reference text,
  device_reference text,
  browser_summary text,
  safe_context jsonb not null default '{}'::jsonb,
  constraint technical_events_environment check (environment in ('development', 'staging', 'production')),
  constraint technical_events_severity check (severity in ('warning', 'error', 'critical')),
  constraint technical_events_context_object check (jsonb_typeof(safe_context) = 'object'),
  constraint technical_events_text_not_blank check (
    btrim(build_version) <> '' and btrim(module_name) <> ''
    and btrim(operation_name) <> '' and btrim(result_code) <> ''
  )
);

create index technical_events_occurred_at_idx
  on public.technical_events (occurred_at desc);
create index technical_events_severity_occurred_idx
  on public.technical_events (severity, occurred_at desc);
create index technical_events_error_code_occurred_idx
  on public.technical_events (error_code, occurred_at desc);

create table public.technical_event_cleanup_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  expired_removed integer not null,
  noncritical_removed integer not null,
  hard_cap_removed integer not null,
  remaining_count integer not null,
  constraint technical_cleanup_counts_nonnegative check (
    expired_removed >= 0 and noncritical_removed >= 0
    and hard_cap_removed >= 0 and remaining_count >= 0
  )
);

create table public.email_outbox (
  id bigint generated always as identity primary key,
  deterministic_key text not null unique,
  event_type text not null,
  recipient_addresses text[] not null,
  template_key text not null,
  safe_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  available_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  provider_message_id text,
  final_result_code text,
  constraint email_outbox_key_not_blank check (btrim(deterministic_key) <> ''),
  constraint email_outbox_event_not_blank check (btrim(event_type) <> ''),
  constraint email_outbox_template_not_blank check (btrim(template_key) <> ''),
  constraint email_outbox_recipients_present check (cardinality(recipient_addresses) > 0),
  constraint email_outbox_payload_object check (jsonb_typeof(safe_payload) = 'object'),
  constraint email_outbox_status check (
    status in ('pending', 'processing', 'accepted', 'delivered', 'delayed', 'failed', 'blocked', 'suppressed', 'complaint')
  )
);

create index email_outbox_pending_idx
  on public.email_outbox (available_at, id)
  where status in ('pending', 'delayed', 'failed');

create table public.email_delivery_attempts (
  id bigint generated always as identity primary key,
  outbox_id bigint not null references public.email_outbox(id) on delete restrict,
  attempted_at timestamptz not null default now(),
  completed_at timestamptz,
  provider_name text not null,
  provider_message_id text,
  result_code text not null,
  safe_response jsonb not null default '{}'::jsonb,
  constraint email_attempt_provider_not_blank check (btrim(provider_name) <> ''),
  constraint email_attempt_result_not_blank check (btrim(result_code) <> ''),
  constraint email_attempt_response_object check (jsonb_typeof(safe_response) = 'object')
);

create index email_delivery_attempts_outbox_id_idx
  on public.email_delivery_attempts (outbox_id, attempted_at desc);

insert into public.technical_error_catalog (code, severity, safe_message_en, safe_message_da) values
  ('UNEXPECTED_OPERATION_FAILURE', 'error', 'The operation could not be completed.', 'Handlingen kunne ikke gennemføres.'),
  ('STOCK_INTEGRITY_RISK', 'critical', 'Stock integrity may be affected. Stop and contact the project owner.', 'Lagerintegriteten kan være påvirket. Stop og kontakt projektejeren.'),
  ('NONESSENTIAL_RETRY_USED', 'warning', 'The operation completed after a safe retry.', 'Handlingen blev gennemført efter et sikkert nyt forsøg.');

alter table public.security_audit_events enable row level security;
alter table public.security_audit_events force row level security;
alter table public.technical_error_catalog enable row level security;
alter table public.technical_error_catalog force row level security;
alter table public.technical_events enable row level security;
alter table public.technical_events force row level security;
alter table public.technical_event_cleanup_runs enable row level security;
alter table public.technical_event_cleanup_runs force row level security;
alter table public.email_outbox enable row level security;
alter table public.email_outbox force row level security;
alter table public.email_delivery_attempts enable row level security;
alter table public.email_delivery_attempts force row level security;

create policy security_audit_select_authorized
on public.security_audit_events for select to authenticated
using ((select app_private.has_permission('audit.view')));

create policy technical_error_catalog_select_authenticated
on public.technical_error_catalog for select to authenticated
using (true);

create policy technical_events_select_authorized
on public.technical_events for select to authenticated
using ((select app_private.has_permission('technical.integrations')));

create policy technical_cleanup_select_authorized
on public.technical_event_cleanup_runs for select to authenticated
using ((select app_private.has_permission('technical.integrations')));

revoke all on table public.security_audit_events from anon, authenticated;
revoke all on table public.technical_error_catalog from anon, authenticated;
revoke all on table public.technical_events from anon, authenticated;
revoke all on table public.technical_event_cleanup_runs from anon, authenticated;
revoke all on table public.email_outbox from anon, authenticated;
revoke all on table public.email_delivery_attempts from anon, authenticated;
grant select on table public.security_audit_events to authenticated;
grant select on table public.technical_error_catalog to authenticated;
grant select on table public.technical_events to authenticated;
grant select on table public.technical_event_cleanup_runs to authenticated;
