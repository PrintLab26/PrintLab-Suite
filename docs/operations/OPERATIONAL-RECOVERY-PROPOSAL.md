# Operational recovery target and tool — proposal for owner review

Final review update: the updated tool subsequently passed a fake-data isolated
restore, and tasks 34/35 were checked after the focused tests passed. The
production recovery method, target and release remain separately gated. The
assessment below records the earlier proposal-stage state.

This document proposes an approach; it does not authorize implementation,
deployment, production access, recovery, cleanup or release. The current
guarded restore remains an isolated-test prototype.

## Proposed recovery target

1. Stop Suite writes and preserve the affected project and all USB sets. Identify
   the last complete backup and independently establish its source and date.
2. Select a **new, empty replacement Supabase project** in the company-owned
   PrintLab organization and agreed region. Before creation, check project
   capacity, current cost, access and provider status; obtain required approval.
   A free-plan slot may not be available. Do not pause or delete an existing
   project merely to make room without separate approval.
3. Before any restore, record the exact project reference and have the owner
   approve that target and the selected backup. Verify the target is empty, public
   signup and anonymous access are appropriately restricted, external delivery
   and schedules cannot run, and access is exclusive for the restore.
4. Restore the database and Storage, then configure the independently maintained
   Auth settings, Edge Functions, application origin, secrets and integrations
   from reviewed sources. Test owner sign-in and MFA, permissions, representative
   stock, history and operational workflows before separately approving any
   switch of the GitHub Pages app to the replacement project. Preserve the old
   project and establish a rollback and reconciliation plan before the switch.

## Proposed tool boundary

- Adapt the existing guarded tool for a specifically approved **empty replacement
  project**, keeping the permanent denial for the existing Development and
  reserved production references. Do not restore over an existing live project.
- Require a reviewable target/backup plan, independently verified source,
  explicit target and backup confirmation, designated drive identity and
  version-2 manifest validation. The current manifest does not prove which
  project produced a set. No source claim should be inferred solely from its
  configuration file.
- Keep transactional database restore, permission comparison and fail-closed
  handling of unsupported provider data. Check provider compatibility and
  target emptiness immediately before the operation. Tests and reviewed access
  should establish the target belongs to the intended organization.
- Restore Storage only with exclusive target access. The present absence check
  and upsert are not atomic; a failure after database commit leaves a partial
  target. Stop on any uncertainty, preserve it, and require an inspected recovery
  plan before resuming; never silently overwrite existing bytes.
- Restore provider configuration and functions separately; a successful
  database and Storage transfer must not be reported as a complete application
  recovery. Keep credentials private and out of Git, logs and backup manifests.
- Before adopting the approach, review the exact tool changes, permissions and
  current provider behavior; run local negative tests and a fake-data rehearsal.
  Only after that evidence and owner review should the runbook describe it as an
  operational procedure. A real production recovery or cutover remains separately
  authorized.

## Task 35 assessment

The same normal, owner-run fake-Development slot-2 set was restored to two
isolated test projects. The newer guarded-tool restore verified database counts,
242 permission objects, one synthetic Storage file, restored owner password and
MFA, and owner-visible stock and history. The earlier restoration of that set
verified those data and Storage bytes and then demonstrated synthetic Receive,
Pick, offline synchronization, managed password and MFA recovery, owner
break-glass, and an in-memory fake-provider outbox flow. Thus the evidence shows
representative recovered application use from this backup and should be credited;
the different tool runs and configuration must not be conflated.

The written requirement says a complete isolated restore must show a usable
application; it does not explicitly require every workflow or real email to be
repeated on the newer target. On that reading, the earlier same-set operational
checks plus the guarded restore's sign-in and stock/history support the usable-app
criterion. They do not prove all deployment configuration or integrations can be
recovered, or that a production cutover is ready. Task 35 also depends on task 34,
which remains open until the reviewed backup/recovery procedure is complete.
Do not tick either task on this proposal alone; record a final requirements review
after the task 34 gap is resolved. Real email, production owner recovery and
device acceptance remain separately gated release checks.
