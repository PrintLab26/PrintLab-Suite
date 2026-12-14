# Proposed synthetic authentication restore and recovery plan

**Plan only:** no account, owner binding, backup, project, secret or function is
changed by this document. This does not authorize deployment, cleanup or real
operational use. Keep the existing USB sets and current rehearsal artifacts.

## Rehearsal progress — 2026-12-03

Following D-157 approval, a separate `PrintLab Suite Auth Restore TEST ONLY`
project was created, the prior isolated test project was paused, and only the
approved test functions and synthetic rate-limiting key were configured. A
known synthetic account was backed up in a new version-2 USB verification set;
its database, permissions and Storage bytes were restored. Its original password
and MFA factor worked on the new target, and six rollback security tests passed.
Previous USB sets remain intact.

Two labelled synthetic owner fixtures were created and MFA verified. The first
test process exited before binding because its input closed. With separate owner
approval, the second fixture was bound as the designated owner. Its synthetic
pack was generated and confirmed, then consumed; prior-session and recovery-only
access denial, weak-password and replay denial, password replacement, invalid
MFA-code denial, replacement-factor enrollment and verification, replacement-pack
confirmation, and fresh named sign-in passed. The target recorded one completed
recovery, one active replacement pack, one verified factor and the expected
success/failure audit events. The synthetic binding, accounts, key and evidence
remain; no cleanup or production release occurred.

Fifteen backup unit tests and lint passed after the rehearsal. The new USB set
is a verification staging set, not a regular retention slot. The normal owner-run
backup path and full operational application recovery, including functions and
integrations beyond the six deployed for this test, remain unverified. Tasks 34
and 35 remain unchecked.

## What this must prove

1. A known synthetic named account and its verified MFA factor can be backed up,
   restored into an isolated Supabase project and used for a fresh sign-in and
   MFA challenge. Matching Auth rows alone is not sufficient: provider settings
   or encryption may prevent the restored factor from working.
2. Separately, a designated synthetic owner in that test project can use a
   synthetic recovery pack to replace the password and MFA factor, confirm a
   replacement pack, and sign in again. Failed, replayed and insufficiently
   authorized requests must remain denied, and the expected audit must exist.
3. This exercise cannot replace the later owner-led production recovery-pack
   rehearsal or the remaining integration and real-device acceptance checks.

## Preconditions and separate approvals

- Source is fake-data `PrintLab Suite Development` (`wfthuzatvwvcfyszyogu`).
  The current isolated project `ijkjtxgktpuumxoqhxaz` already contains restored
  data and a bound owner; it is not an empty target for another full restore.
  Do not overwrite or reset it under the current no-cleanup instruction.
- Find a separate empty Supabase target. The PrintLab organization currently has
  two active Free-plan projects. Pausing an active project to free a slot,
  creating another project, possible costs, and any later cleanup or resumption
  need explicit approval. Confirm organization, region and current pricing/plan
  through the provider before creating anything. A plain Postgres server alone
  is not sufficient to test Supabase Auth and Storage services.
- Prepare and review exact scripts, source/target identifiers, function versions,
  credentials handling, output, failure states and artifact inventory. Obtain
  explicit approval for any required deployment to the new target and for the
  owner-binding change below. Provider-side confirmations may also be required.
  Never replace the restored binding silently or alter a real owner.
- Preserve the existing retained USB backup and separate verification sets.
  Create another labelled verification set in an isolated USB staging directory;
  do not run the regular retention path if it would replace an existing set
  without specific approval. Freeze fake Development writes during export so
  database, permissions and Storage are consistent as far as the owner can
  coordinate; record that this is not a single atomic cross-service snapshot.
- Before target restore, confirm it is the intended empty test project and that
  public signup is disabled, email delivery and external integrations are off,
  and relevant project configuration and required functions are reviewed.
  Do not use any production provider keys, users or data.

## Test A: authentication restored from a new backup

1. Create a uniquely labelled synthetic non-owner in fake Development using the
   provider Admin API. Generate a random password, enroll and verify a synthetic
   TOTP factor, and establish named sign-in. Keep the password, factor seed and
   session tokens only in the test process's memory; never print them or save
   them to a file, terminal history, Git, chat or screenshots. If the process
   stops, treat the test as incomplete rather than recovering those values.
2. Create and independently verify a new version-2 USB verification set after
   factor enrollment, including roles, schema, Auth/application data,
   permissions, and a labelled Storage file. Verify the earlier USB sets remain
   intact and recheck target identity immediately before restore.
3. Restore that set transactionally to the new empty target, apply and assert
   the recorded permissions, restore Storage bytes separately, and check the
   file hash and representative restored records. Stop on any mismatch.
4. With only approved test functions/configuration deployed, sign in as the
   restored synthetic account using the original in-memory password and verify
   an MFA challenge using the original in-memory factor seed. Test that an
   incorrect code is denied and that a protected action behaves as permitted.
   A failure to decrypt or verify the restored factor is a failed restore, even
   if the Auth rows and initial password sign-in appear intact.

## Test B: provider-backed synthetic owner recovery

1. On the isolated target only, create a separately labelled synthetic owner.
   The test requires changing the target's designated-owner binding. Preserve
   a non-secret reference to its pre-test binding, and obtain explicit approval
   for that binding change before it occurs. Do not copy or reuse a real owner
   password, authenticator, recovery pack, or provider credential.
2. The no-cleanup instruction means the synthetic binding and resulting test
   accounts, sessions, factors, audit events and pack/recovery records must be
   left as they stand. Restoring the original binding, disabling accounts,
   deleting factors, or removing the project is a **separate cleanup decision**;
   do not perform it automatically. Quarantine the target afterward. If the
   provider requires an interactive confirmation, stop until it is approved;
   do not route around it.
3. After approved deployment/configuration, sign in and verify MFA as the
   synthetic owner. Generate and confirm a synthetic pack. Invalidate or consume
   it through the approved recovery flow; verify ordinary access is denied,
   then replace the password, enroll and verify a replacement MFA factor,
   generate/confirm a replacement pack and verify fresh named sign-in.
4. Check invalid key/code, consumed-capability replay, unauthorized non-owner,
   audit and provider-failure handling without logging secrets. The operations
   intentionally consume synthetic recovery material and change the synthetic
   owner's password/factors; they are not a reversible read-only check.

## Acceptance and evidence

- Record the project references, non-secret test identifiers, version-2 set ID,
  date, operator, object/hash and permission checks, provider results, app results,
  failures and retests. Do not record passwords, tokens, factor seeds, codes,
  recovery keys, privileged API keys or physical storage locations.
- Verify original USB sets still pass manifest checks. Explicitly record any
  retained source/target test accounts, owner-binding change, factors, pack and
  recovery evidence so later cleanup can be reviewed and approved separately.
- Do not tick tasks 34 or 35 on the basis of this plan. A complete test still
  needs normal backup/retention-path evidence, a full consistent restore and a
  usable application with the necessary provider/integration configuration.
  No production release or real-data cutover follows automatically.

## Further isolated verification, 2026-12-03

- The eight approved account and recovery functions were deployed only to
  `fobffznfdhijvjuoxmde`. All 14 deployed function names, active states and
  gateway JWT settings matched fake Development; this comparison does not prove
  equality of secrets, function behavior or external integrations.
- Synthetic one- and two-factor recovery passed, including audited verification,
  wrong-user and bypass denials, concurrent completion and replay rejection.
  Managed-user creation and password recovery passed, including AAL1 denial,
  weak-password rejection, capability replay denial and replacement sign-in.
  The first password test failed because its generated password contained an
  account-name word; the corrected fixture passed. Syntax and lint passed.
- Synthetic manager and user accounts, factors and audit/recovery records remain
  in the isolated target under the no-cleanup instruction. The failed initial
  password test also left a labelled manager account. No email was sent.
- The only available USB has a retained backup in the current weekly slot. A
  normal owner-run backup would replace it, so that path remains unverified
  while the existing backup must be preserved. Tasks 34 and 35 remain open.

## Restored integration check, 2026-12-03

- The isolated target had no pending or processing outbox items. A labelled
  synthetic item passed through its restored database, the local adapter with
  an in-memory fake transport, and a simulated authenticated delivery event;
  the delivered item and attempt evidence remain. No email was sent. This does
  not verify deployed worker configuration, an external webhook or real email.
- Five local email test files passed (nine tests), and the dedicated integration
  script passed syntax and lint. Vitest initially could not start sandboxed
  workers (EPERM); the rerun outside the sandbox passed. The first integration
  command lacked Node's required TypeScript transform and stopped before running;
  rerunning with `--experimental-transform-types` passed.
- Read-only catalog checks in both Development and the isolated target found no
  `pg_cron` or `pg_net` extension, cron job table, or matching public HTTP
  webhook trigger. This does not exclude external provider-side integrations.
- A later read-only check reverified all files in USB verification set
  `verification-a3a279b7-2336-400d-a40b-18f4b2bf321f`, matched the isolated
  target's synthetic Storage object byte-for-byte, and confirmed anonymous
  download returned 403 or 404. The check and lint passed; it did not test a
  named user's Storage permissions or real operational files.
- Read-only catalog fingerprints on 2026-12-03 matched between fake Development
  and isolated target `fobffznfdhijvjuoxmde` for 101 public function definitions,
  43 public row-access policy definitions and 21 public trigger definitions.
  This compares definitions only; it does not prove grants, data consistency,
  provider settings, external integrations or end-to-end behavior.
- A separate read-only comparison on 2026-12-03 found matching row-security
  enabled/forced flags for all 31 public tables. Both projects had zero policies
  in the Storage schema; this is a match, not proof of authorized user access
  or correct configuration for a future production Storage workflow.
- On 2026-12-03, `scripts/test-restored-stock-receive.mjs` signed in the retained
  synthetic account `test.restore.receive.40b89bae` against the isolated target,
  received one roll for a `TEST ONLY` product, and replayed the same operation.
  Both calls returned the same result and stock and movement history changed
  once. The labelled account and operation `6a2faf31-1c04-43ad-ae23-1ca9983d1c7e`
  remain; no cleanup was performed. Script syntax and lint passed. This is a
  provider/API check, not a browser or complete inventory acceptance test.
- A later run used retained account `test.restore.receive.9743963d` to Receive
  and then Pick one synthetic roll, replaying each operation. Each operation
  produced exactly one history entry and one stock change; the pair restored
  the initial count. Both movements and the account remain. Syntax and lint
  passed. Browser/device acceptance and full restore verification remain open.
- On 2026-12-03, a headless local app connected only to the isolated restore;
  retained account `test.restore.browser.42c4be85` signed in, reviewed and
  confirmed a synthetic receipt. Stock increased once and one matching history
  entry was recorded. Two prior attempts on a non-allowed local origin failed
  before sign-in; both retained accounts were checked and had no movements.
  The allowed localhost origin passed; script syntax and lint passed. This does
  not replace owner-led device, offline or full restore acceptance.
- A later headless run used retained account `test.restore.browser.3a325044`
  to review and confirm one synthetic Receive and one Pick in the restored app.
  Both matching movement records were present and the stock count returned to
  its starting value. Lint and Python syntax checks passed. The account and
  movements remain; this is not owner-led or real-device acceptance.
- A later local production-mode preview against the isolated restore used
  retained account `test.restore.offline.adae378f` to prepare an offline
  snapshot, queue a synthetic receipt, reload offline and reconnect. Automatic
  synchronization followed by manual sync produced one movement and one stock
  increase. The labelled account, movement and local test build remain. Script
  syntax and lint passed; physical devices, conflicts and owner acceptance were
  not covered by this run.

## Preserving USB verification, 2026-12-04

- The owner requested a fake-Development USB verification without deleting or
  replacing any existing set. `scripts/test-preserved-development-backup.mjs`
  exported roles, schema, data, permissions and Storage to separate staging set
  `verification-3e35dc84-c83a-4069-bf8b-ca7d4bcf7a59`. Manifest and synthetic
  Storage-fixture checks passed. The one existing retained set was verified
  before and after and its inventory remained unchanged. No retention ran.
- Database and Storage are exported separately; a coordinated write freeze was
  not independently established for this run, so cross-service consistency is
  not proven. The normal owner-run path and its retention behavior remain
  unverified by this staging run. Tasks 34 and 35 remain unchecked.

## Normal owner-run backup test prepared, 2026-12-04

- The normal runner fixes its destination at `D:\PrintLabSuiteBackups\sets`
  and removes any set selected by the approved retention policy only after the
  new set verifies. The current slot has a retained set, so running it now would
  violate the owner's instruction to preserve every existing set. Do not move,
  rename or copy a set out of the way, change the clock, bypass the drive check,
  or edit the retention rules to simulate an empty normal destination.
- Separate labelled verification exports and an isolated finalization test have
  already exercised the export and finalization components on this USB without
  replacing the retained set. They do not prove the unmodified normal owner-run
  path, nor the replacement/deletion branch, against the real inventory.
- For an actual unmodified normal run, use a later slot or a separately approved
  designated removable drive. Immediately before starting, verify the drive's
  identity, health and space, verify all existing retained sets, and calculate
  retention candidates using the runner's current date. Proceed only when the
  candidate list is empty; otherwise stop. The owner must coordinate a pause of
  all Development writes through database and Storage export and finalization,
  ensure no other backup or drive changes run concurrently, and privately enter
  the Development Storage credential. Repeat the inventory and manifest checks
  after the run. The precheck is not a lock, so the owner must maintain exclusive
  access and stop if drive, inventory or date changes before finalization.
- The owner has requested guidance for such a preservation-safe run, so no new
  retention-policy approval is needed when its candidate list is empty. A run
  that deletes or replaces an existing set, changes retention rules, or uses a
  different designated drive requires a separate explicit decision. Completion
  also requires the remaining restore and acceptance evidence; this plan alone
  does not complete tasks 34 or 35.
