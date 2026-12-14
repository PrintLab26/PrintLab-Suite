# Proposed restore rehearsal and cleanup of the reserved project

**For owner review only. No restoration, reset, deletion, deployment or release
is authorized by this document.** The current D-126 production boundary remains
in force until the owner explicitly approves a reviewed exception and the exact
operations. Do not use real operational data during rehearsal.

**Rehearsal in progress:** D-155 authorized a synthetic restore, which has now
been performed. The target contains fake data and is quarantined. No cleanup or
release has been approved. Database and Storage were separate snapshots; usable
application recovery and complete restore acceptance remain unverified.

On 2026-12-03 the database transaction committed after excluding two confirmed
empty provider-managed vector Storage COPY blocks, following Supabase's documented
exclusion approach. Two earlier attempts rolled back on permission errors. USB
snapshot counts matched the target for Auth users (98), products (14), stock
movements (74), profiles (98) and audit events (819). One separate labelled
synthetic Storage file was restored and its downloaded bytes matched the USB.
No target cleanup or application deployment was performed.

Further rehearsal on 2026-12-03: with explicit owner approval, public signup
was disabled and only `username-login` was deployed using the API, without
Docker. A labelled synthetic account signed in through the local headless app
and displayed a restored synthetic substrate product; a successful sign-in
audit was present. The synthetic account remains active and the function remains
deployed in the quarantined target, as requested. This is a limited app check:
the database and Storage were separate snapshots, other functions, protected
actions, integrations and complete restore acceptance remain unverified. No
cleanup or production release was performed.

**Restore security defect and rehearsal-target repair:** Four synthetic database regressions ran
in rolled-back transactions on the restored target. Protected user/product
mutation denial passed. Technical-event, email-outbox and notification-recipient
tests failed their direct-access checks. Read-only comparison of 132 matching
public functions and relations found expanded anonymous effective access on all
132 and expanded authenticated access on 55 relative to current Development.
For example, target `claim_email_outbox` is executable by `anon` and
`authenticated`, unlike Development; `technical_events` also has broader direct
table grants, although RLS remains enabled. This is not a full exposure audit.
All seven test Auth users checked were absent after rollback. Keep the target
quarantined without real data. The owner then authorized a narrowly scoped ACL
repair on the target. In a single transaction, 721 extra direct grants were
revoked only after comparing the source and target; all four tests passed
inside that transaction before commit, and passed again afterward. Independent
post-commit comparison found 1,057 matching object grants on each project in
`public` and `app_private`, with no differences, and no explicit column grants
in either project. Session-isolation and immutable-history tests also passed in
rolled-back transactions. These checks cover the present target, not every
provider setting or a future restore. The backup/restore procedure itself still
needs a reproducible grant-preserving fix and another complete rehearsal.

The draft procedure now captures an application permission snapshot in new
version-2 backup sets and reapplies/checks object grants during restore, with
schema/default-grant mismatch and unsupported cases failing closed. A live
fake-Development snapshot passed a rollback-only target check with a deliberately
introduced extra object grant and all four affected security tests; an injected
schema-grant mismatch was rejected and rolled back. A later separate version-2
verification set on USB passed file checks, included 237 permission objects and
the labelled synthetic Storage object, and preserved the prior retained set. It
is a test staging set rather than a regular rotation slot. No clean-target full
restore has yet demonstrated the complete procedure.

The new verification set's own permissions snapshot subsequently passed a
rollback-only rehearsal with four security tests. The owner approved pausing
the quarantined project and creating a separate synthetic restore target; the
project-creation tool requires organization confirmation before that action.

After the owner confirmed the PrintLab organization, the reserved project was
paused and the separate `PrintLab Suite Restore Rehearsal TEST ONLY` project
(`ijkjtxgktpuumxoqhxaz`) was created. On 2026-12-03, the version-2 verification
set's database, object permissions and its same-snapshot synthetic Storage file
were restored; file bytes, selected database counts and permissions matched.
Six rollback-only security checks passed. With explicit approval, public signup
was disabled and only `username-login` deployed; a retained synthetic account
signed in through a headless local app and viewed a restored product, with
matching audit. Both USB sets reverified. This is not yet a full operational
recovery: the normal backup retention path, other Edge Functions/integrations,
and the complete owner recovery and acceptance workflow remain unverified.
The original project remains paused; no cleanup or production release occurred.

Additional isolated-target checks passed in rolled-back transactions: recovery
state, MFA audit, unready recovery login, protected-action step-up, inventory
email-event generation, and technical incident alerts. Eight local tests passed
for fake email-provider and recovery-credential behavior; no email was sent.
The provider confirmation expired before a temporary synthetic owner-binding
test ran. A follow-up check showed the binding hash unchanged and the temporary
fixture absent. These checks do not prove provider-backed owner recovery, other
Edge Function deployment, real email delivery or complete owner acceptance.

A later rollback-only isolated-target test verified a synthetic non-owner was
denied provider-administrator recovery and owner-pack staging, with no case
created. The owner-binding hash was unchanged and the temporary user absent
after rollback. Local MFA-proxy outage checks and four webhook/recovery tests
passed without external calls. These do not replace the blocked owner-binding
transition test or a provider-backed owner recovery rehearsal. The five
owner-recovery functions were later deployed to the isolated target with owner
approval, and a synthetic-only rate-limiting key was configured with separate
approval. The three JWT-protected endpoints rejected unauthenticated calls;
invalid recovery-password and malformed/nonexistent-owner recovery-start
requests returned generic denial. Recovery start had first returned unavailable
because its required key was absent. The owner binding remained unchanged; the
synthetic key and two attempt windows remain for separately approved cleanup.
A valid-owner recovery, full provider workflow and real email remain unverified.

A subsequent provider-backed non-owner check tested the deployed recovery
endpoints at AAL1 and AAL2. Recovery actions were denied and the AAL2 status
response contained only a null pack. The first test incorrectly expected a 403
for that status response; after correcting the expectation, the test passed.
The owner binding was unchanged and no packs or recovery cases were created for
the two labelled test accounts, which remain in the isolated project. This is
not a valid-owner recovery rehearsal.

Later, three database-only owner checks (`slice3r_owner_break_glass`,
`provider_admin_recovery`, and `provider_admin_retry`) passed in rollback-only
transactions using the restored fake-data owner, without rebinding it. Afterward
the owner-binding hash, inactive status, pack count (54) and recovery-case count
(78) matched their pre-test values. These cover database transitions only; they
do not prove actual password/MFA replacement, provider cleanup, or owner-led
recovery. No cleanup or production release was performed.

A later USB check copied the permission-complete synthetic verification set into
a separate labelled test directory and ran the real `finalizeBackup` and
`inspectSets` logic. The test set verified and the existing retained set remained
unchanged. This exercises finalization with actual backup content but is not a
complete owner-run regular-slot backup or proof of the remaining provider-backed
recovery workflows. No rehearsal artifacts were removed.

## Targets and constraints

- Source: `PrintLab Suite Development` (`wfthuzatvwvcfyszyogu`), fake data only.
- Proposed temporary target: reserved `PrintLab Suite`
  (`xztpwmxluqtuvglnswoc`). It is to be treated as non-production throughout
  rehearsal; no real user, secret or business record may be added to it.
- The Development source and existing operational apps must not be reset,
  modified by restore, or used as a restore destination. The USB's unrelated
  contents must not be altered.
- Risk: a restore or cleanup can irreversibly overwrite or remove target data.
  The target's assumed blank state is not verified. If unexpected content or
  bindings are found, stop and investigate before any destructive action.
- Read-only baseline on 2026-12-03: provider reports `ACTIVE_HEALTHY`; public
  relations and functions, Auth users, sessions and MFA factors, Storage buckets
  and objects, and deployed Edge Functions all counted zero. The normal
  `supabase_migrations.schema_migrations` table did not exist. A catalog scan
  found no relations in additional non-provider schemas. This is a partial
  snapshot, not evidence that all settings, secrets, schedules or integrations
  are clean; recheck before any action. Availability and costs remain to review.

## Gate 1: prerequisites before requesting execution approval

1. Establish a supported Docker-free export that reproduces Supabase's filtered
   roles, schema and data exports, or arrange an approved environment that can
   run the supported CLI. The portable PostgreSQL 17 tools alone are not yet
   verified equivalent. Git Bash, awk and sed are present, as are portable
   PostgreSQL 17 tools. The standalone dry-run validator pins and verifies the
   reviewed CLI 3.2.0 templates and separates connection values in memory;
   fake-Development templates and synthetic tests passed. The validator is now
   connected to the portable exporter; a fake-Development USB export passed
   destination hashes and zero-object Storage inventory checks. No full restore
   has been verified. A later separate labelled synthetic Storage fixture was
   exported to USB and matched byte-for-byte; it is not part of that earlier
   database snapshot and has not been restored. Never
   expose generated connection credentials in output. Prove complete Storage
   export separately.
2. Read-only inventory of the exact target: project identity, database schemas,
   migration history, auth identities/sessions/factors, Storage buckets and
   objects, functions, scheduled/webhook integrations, auth configuration and
   secret names only. Do not display or save secret values or personal data.
   Compare with the expected fresh project baseline; stop for unexplained data.
3. Determine a supported, exact cleanup method for **each** affected resource,
   its required privileges, irreversibility, expected baseline, dependencies,
   service limitations, duration and cost. A database reset alone is not proof
   of removal of Storage objects, identities, functions, secrets or settings.
   Do not assume deleting metadata deletes stored object bytes.
4. Prepare an isolated synthetic backup and review what it contains, the exact
   restoration target, commands and verification checks. Ensure email, external
   integrations and scheduled work cannot send messages or mutate other systems.
   Explicitly review how cloned auth records and credentials are handled.
5. Review the intended cleanup and provider-supported recovery/recreation path;
   if a clean baseline cannot be proven without deleting or recreating the
   project, stop and present that distinct action and its consequences. Project
   deletion/recreation is not authorized by rehearsal approval.
6. Present the concrete target, backup, operations, potential charges, cleanup
   and verification to the owner. Obtain explicit approval **before** target
   restore or any destructive cleanup; resumptions and paid services need
   appropriate separate approval. This plan alone is not that approval.

## Gate 2: rehearsal, only after approval

1. Freeze Development changes during export; generate a complete labelled
   synthetic USB backup and verify manifest, file hashes, roles/schema/data and
   separate Storage inventory. Confirm target reference again at every write.
2. Restore to the approved target only, using the reviewed supported method;
   stop on errors rather than ignoring them. Restore Storage bytes separately,
   and configure only the temporary test components necessary for validation.
3. Verify representative synthetic inventory and history, permissions and
   authentication recovery, Storage content, and usable app workflows. Compare
   the results with the source and verify no external email or integrations ran.
   Record non-sensitive evidence, failures and retests. A database import alone
   is not a successful full restore.
4. Retain the verified synthetic backup in controlled custody according to the
   owner's approved USB policy. Never put passwords, provider keys or recovery
   secrets in the evidence or Git.

## Gate 3: cleanup and verification, only after specific approval

1. Reconfirm exact target and the pre-approved deletion scope. Disable temporary
   integrations and sessions; remove test Storage objects through supported
   Storage operations, then address buckets and database state in the reviewed
   dependency order. Handle synthetic Auth identities, factors and sessions via
   supported provider operations, not undocumented direct table deletion.
2. Remove temporary functions, configuration and secrets or restore them to the
   inventoried baseline using the approved provider operations. Review auth,
   database, schedules, webhooks, API access and routing separately.
3. Compare post-cleanup inventory with the original baseline: database objects
   and migration history, users/factors/sessions, storage objects and buckets,
   functions, integrations, secret names and relevant configuration. Verify no
   synthetic records, objects or test access remain. Record counts and outcomes,
   not credentials or sensitive values. Treat any unexpected remainder or
   unverifiable provider state as a failure; do not describe the target as clean.
4. Confirm the Development source remains unchanged apart from explicitly
   authorized synthetic evidence. Keep the target quarantined until clean-state
   evidence and the separately approved production release are reviewed.

## Production is a separate release

After cleanup passes, review the exact migrations, functions, configuration,
owner account and recovery rehearsal, closed registration, HTTPS host, backup
and real-device acceptance. Obtain explicit approval for the exact production
release and then follow the owner-approved import and cutover process. A passed
synthetic rehearsal does not itself authorize real data or go-live.

Provider reference: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
