# Project Memory

## Owner-only pack link and session 1 close-out — 2026-12-22

- The owner merged PR #18 (`44c4ce7`); the branch was deleted (GitHub had already removed it), and so was the empty local `docs/acceptance-session-1`. The owner then approved D-209: an owner-only pack link, a phone rebuild from `main`, finishing all open session 1 items, then session 2.
- Branch `fix/owner-pack-link-owner-only`:
  - migration `20261222120000_am_i_designated_owner.sql` (security definer; authenticated only; true only for the caller's own authorized owner session);
  - test `am_i_designated_owner.test.sql` with runner action `owner-check` (passed on local synthetic Postgres, which had to be started with `pg_ctl start`; it was not reset);
  - the adapter adds `isOwner` to `getMyAccount`; the sign-in page shows the pack link only to the owner;
  - `vite.config.ts` now excludes `scripts/restore-storage-policies.test.mjs` (a `node:test` file).
  298 vitest tests pass with no failed file; lint and build are clean.
- Applied to Development with `--yes` through an apply file in ignored `tmp/owner-check-dev/` (function plus migration record in one transaction). Read-only checks: latest migration `20261222120000`; anon cannot execute; authenticated can; security definer. In the browser, the owner's session returned `isOwner: true`. Not committed yet.
- Phone build rebuilt from `main` `44c4ce7` in a temporary worktree and published to `codex/phone-preview` as `ef2162d`. That build showed a white page on the phone: it was run through Git Bash, which rewrote `--base=/PrintLab-Suite/` into a local Windows path, so every asset returned 404. Rebuilt from the same commit in PowerShell and republished as `eed70e7`; Pages reports it built, every asset returns 200, and Home renders at phone width. It targets Development only. Build the phone preview from PowerShell, never Git Bash. The temporary worktrees are removed (the `node_modules` junction was unlinked first). The owner-only pack link is not in this build: it is not on `main` yet.
- Vanishing sessions: cause found read-only from hosted Auth logs (`supabase logs --service auth`, saved to ignored `tmp/acceptance-prep/`) and live session levels. Completing MFA ends that user's other non-MFA sessions (provider behaviour; no sign-out call was logged; the operator's MFA at 07:14:55 matches). Owner decision pending on whether it is acceptable; no change proposed.
- Retest of the D-208 fixes on the phone (Pages build `eed70e7`), in progress:
  - `test.noperm` signed in at 12:40:18 local time (confirmed on Development, aal1).
  - My sessions listed one session, "This device", signed in without MFA, with Last used shown as "–".
  - The owner's Revoke all sessions ended it: Development shows 0 sessions, and the phone was signed out and asked to sign in again. **Pass.**
- Defect found in the retest: the account menu panel was cut off on the phone. The panel was aligned to the right edge of the name button, which sits left of the theme and language controls, so it spilled off the left of the screen. Fixed in `global.css`: at phone width the panel spans the top bar. Measured at 375 px, the panel runs from 16 to 359 px. This is a layout-only fix to the approved D-208 menu.
- Still open in the retest:
  - Sign out on this device from the phone.
  - The create-user error placement.
  - The owner-only link check on the sign-in page.
  - Last used showing "–" for a new session, to check: probably no refresh has been recorded yet.

## Session 1 defect fixes built locally — 2026-12-22

- After the owner approved the proposal as written (D-208), built it on `fix/session-1-defects` (uncommitted):
  - A top-bar account menu: Sign in when signed out; otherwise the name, with My sessions (`/account/sessions`), Sign out on this device and Sign out everywhere (with a confirmation). Both sign-outs show the unsynced offline-movement warning first. The sidebar and mobile Sign in items are gone.
  - A shell-wide session check (`AccountStatus.tsx`, using the unchanged `get_my_access_context`) on start, navigation, focus, visibility and Auth sign-in/out events. No row with a stored session shows "Your session has ended" and clears the local session. A failed check never ends a session, and the check is skipped on the sign-in and owner-recovery pages.
  - Access management: search, an Active/Inactive/All filter (Active by default) with a count, compact rows, and a sticky detail panel that is full-screen on a phone and holds the actions. Revoke all sessions shows for every active user and reports the number ended (or "nothing to end"). Confirmations name the display name and @username. Reload after actions, on focus and with Refresh. The create-user error sits next to Create user.
  - Links gated: the sign-in page gates access management and the owner pack link by `users.manage`; substrate settings by `inventory.products_manage`.
- No database, permission, password, MFA or calculation change. `revokeUserSessions` now returns the existing RPC count; `signOutAll` is unchanged.
- One gap: the owner can't be identified without MFA, so the owner-pack link shows for `users.manage` (recorded in the proposal; owner-only needs a DB function and approval).
- Tests: 297 vitest pass (new `AccountMenu.test.tsx` plus management, sign-in and substrate tests); die-legacy 66 pass; lint and build clean. `scripts/restore-storage-policies.test.mjs` is a `node:test` file that vitest wrongly collects; this predates the branch, and it passes with `node --test`.
- Browser check on local 5173, owner signed in themself (MFA), view-only, Dev unchanged (last revocation still 07:40:24, movements 108):
  - Access management: Active shows 6 of 104 accounts; All shows 104; search "authrestore" finds 1.
  - The menu opens with the keyboard, and Escape returns focus to the button.
  - My sessions lists 17 sessions with "This device".
  - Danish texts are complete.
  - At 375 px the detail panel is full-screen, Revoke shows at 0 sessions, and the confirmation names "TEST No permissions (@test.noperm)" (cancelled).
  - Found and fixed: the All filter plus search crashed on inactive accounts with no display name. Those now show as @username; covered by a test.
- Vanishing-session investigation (read-only): the old operator sessions left Auth at about 07:08–07:14 UTC with no Suite revocation, consistent with a provider global sign-out. Cause unconfirmed (Auth audit empty); the owner is to check the `username-login` function logs.

## Acceptance session 1: access and security — 2026-12-22

- Run in a fork of the main session (the owner forked it while the expired-token check waited). Owner signed in and entered MFA; Claude verified each step read-only on fake Development. Results are in `MVP-ACCEPTANCE-EVIDENCE.md` and the defects in `ACCEPTANCE-RUN-PLAN.md`. Passed: permission refusals, MFA step-up, account creation (`test.noperm` created with approval, first attempt refused as a predictable password), no-permission viewing on the computer and phone, revocation blocking data, sign-out ending the Auth session, owner MFA on the phone, and sign-up and anonymous sign-in refused.
- Defects 1–6: create-user error out of view; session panel out of view; stale session counts hide the revoke button; Access management unusable at 104 accounts (the owner revoked synthetic `test.authrestore.*` by mistake); Substrates looks empty after a revocation; **no general sign-out or own-session screen (blocking; the access adapter has `signOutCurrent`, `signOutAll`, `listMySessions` and `revokeMySession`, but no screen uses them)**.
- The first expired-token run was lost when the original session's pane closed (positive control had passed). Rerun started 08:28 UTC in this fork's pane and passed at about 09:29 UTC: the expired original token got HTTP 401 (expired-token category), replacing the 14 December INCONCLUSIVE 400. Earlier `dev.inventory.receive` Auth sessions vanished after later sign-ins without a Suite revocation; cause unknown. Not committed.

## Acceptance run plan approved and prepared — 2026-12-22

- After the owner merged PR #16 (`eb82ecc`; branch deleted at the owner's request), wrote `docs/operations/ACCEPTANCE-RUN-PLAN.md`: six owner-led sessions combining the open task 36 items and the open die items, crediting earlier evidence, with five decisions needed first. Found that the published phone build (GitHub Pages from `codex/phone-preview`, last built 2026-12-14) predates the die modules, so phone sessions need a rebuild, which needs approval; that branch is the Pages source and must not be deleted. Corrected an earlier remark in chat: under D-176 die records are created by hand, not imported from Papirlager. The owner approved it as proposed (D-207). Read-only preparation on fake Development (results in the plan): five active accounts and a proposed four-account matrix; enough synthetic data for sessions 1–2; sign-up and anonymous sign-in off; the same 16 security advisor warnings as reviewed on 2026-12-02 (output in ignored `tmp/acceptance-prep/`). Existing evidence is mapped to each session. The owner then answered: no shared PC, one computer and one phone (both also for remote access), `dev.catalogue` left out (no sign-in), expired-token check included in session 1. No session run yet.

## Order-history sequence rights fix — 2026-12-22

- The owner merged PR #15 (`4031bc1`); the merged branch and the 14 older merged branches were deleted locally and on GitHub at the owner's request (`codex/phone-preview` kept, unmerged).
- Read-only check on Development: of the 7 sequences in `public`, only `inventory_order_history_id_seq` grants `anon`/`authenticated` (rwU). Cause: the 2026-11-17 `revoke all on all sequences` predates the 2026-11-30 order-history table, and Supabase's default rights grant new public sequences to both roles. The rows are written only by the security-definer trigger `app_private.record_order_history`.
- Owner approved the narrow fix (D-206) on branch `fix/order-history-sequence-rights`: migration `20261222090000_revoke_order_history_sequence_rights.sql`, test `sequence_client_rights.test.sql`, runner action `sequence-rights` in `scripts/test-herma-local-postgres.ps1`. Local `herma_synthetic` (server started again with `pg_ctl`; it had stopped) in rolled-back runs: the action passes; the test fails on a Development-style grant without the fix, passes with it, and catches a `PUBLIC` grant on another sequence; `purchase_orders` and `dashboard_variance_review` tests still pass after the fix (order actions as a signed-in user still write history).
- With owner approval, applied it to fake Development (`wfthuzatvwvcfyszyogu`) in one transaction with a `schema_migrations` row under `20261222090000` (wrapper in ignored `tmp/seq-rights-dev/`; no `db push`). The guard, `purchase_orders` and `dashboard_variance_review` tests passed there in one rolled-back run. Read-only after: the sequence grants only `postgres` and `service_role`, no sequence in `public` or `app_private` grants client rights, 66 recorded migrations, no leftover test users. Production untouched; not committed.

## Die restore rehearsal and two backup/restore fixes — 2026-12-21

- With the owner approving each step, ran the die restore rehearsal on branch `docs/die-run-prep-records`. The 2026-12-08 backup settings file was missing, so a new one (no secrets) was written to `C:\Users\Printlab\PrintLab-Backup\backup-config.json`, bound to the `PRINTLAB` drive D: the owner confirmed. The restore settings file is beside it. The owner ran the backups and restores, typed all confirmations and entered the Storage key and MFA; Claude handled no secret.
- Two tool bugs surfaced and are fixed locally, uncommitted, with regression tests (all script, vitest and die-legacy tests and lint pass). (1) `scripts/backup-permissions.mjs` used `acldefault('S')` (foreign server) for sequences without explicit rights, so the 7 die sequences were recorded with `postgres` USAGE only and the restore's final permission check refused; now `'s'`. (2) `scripts/restore-guarded.mjs` uploaded untyped `Blob`s (storage-js ignores `contentType` for a `Blob`), so the type-limited `die-attachments` bucket refused the die files; the `Blob` now carries the recorded type.
- Backup `backup-407650b8-5e11-43e1-8047-23e541740227` (December slot 3, replacing `backup-4da4f4ec-…`) restored to `PrintLab Suite Die Restore 2 TEST ONLY` (`svtuprupkfyljyxcdusv`). The database, 1,458 grants, the die file read policy (finding 1 resolved, D-204 proven on hosted), the bucket and all three files match Development and the backup; migration history is empty as expected. With `username-login` and `die-attachment-upload` deployed (origin `http://127.0.0.1:5173` only), the owner signed in on a local build pointed at the target; the die views, full history and a byte-identical PDF download worked, and signed-out access was refused. The first target `vytbxksoffhzfaaxhvop` keeps a partial restore and is paused.
- The owner then paused `svtuprupkfyljyxcdusv` (confirmed inactive); Development is the only active project. Open: review `public.inventory_order_history_id_seq` granting `anon`/`authenticated` rights on Development (not changed); `npm test` stops at the Node-runner file `restore-storage-policies.test.mjs` (pre-existing). Local leftovers outside Git: `.env.restoretest.local` and a `printlab-suite-restoretest-5173` launch entry.

## Die run on fake Development — 2026-12-21

- At the owner's request Claude drove the die run in the browser pane on `:5173`; the owner signed each account in with MFA and Claude handled no password or code. Made-up data only: `dev.inventory.receive` got `dies.designs_edit`, `dies.plates_operate` and `dies.receive`; `TEST die 1` (`TEST-0001`, design-first New die, 2 plates, threshold 1) on preset "TEST ONLY - Standard Label", damaged plate with spare (2 → 1, alert Needs ordering), order for 2 (`TEST-ORDER-1`) with 1 received (alert No longer needed, order open), a made-up PDF and PNG uploaded and the PNG archived, a renamed text file refused; `TEST die 2` (`TEST-0002`, 1 plate, threshold 1) alert at creation, order for 1 received (resolved), then archived. The Label Calculator shows the plate. Signed-in upload (open finding 2) is now proven. The download link was issued but the pane blocks the file window, so opening the file is left to the owner. As `dev.inventory.receive` the screens matched D-182 (no change made as that account); `dev.catalogue` was not checked because no password is available; the owner noted all these are test accounts and production will start fresh without them. Read-only check afterwards: 2 dies (one archived), 5 movements, 1 assignment, 2 alerts, 2 orders (one open 1/2), 2 receipts, 2 files and 2 Storage objects with matching sizes, 14/14 die triggers, audit 948 → 962, all `succeeded`. This covers the restore data list. The restore plan's check "user without die access cannot download" contradicted D-182/D-184 (any signed-in user may download; the Storage policy only requires a session) and was changed to a signed-out check plus no changes by a user without die permissions, pending owner review. Recorded in `DIE-ACCEPTANCE-CHECKLIST.md` and `DIE-RESTORE-REHEARSAL-PLAN.md` on `docs/die-run-prep-records` (PR #15, still open); not committed. Next: the owner opens the test PDF once, then takes the USB backup.

## Die run preparation records — 2026-12-21

- PR #14 (`0336b41`, both commits of `feat/die-design-first-create`, including the menu link) was merged on 2026-12-18; the entry below predates that. On branch `docs/die-run-prep-records`, brought the die records up to date for the owner-led run: the acceptance checklist now states that the machine profiles are published and the owner holds all six die permissions, asks for a second account with die access and one without, and creates dies with the design-first New die using `TEST die 1` and `TEST die 2`; the restore rehearsal plan uses the same names and notes the published profiles; the Die library requirements mark the email line as superseded by D-166 and the Papirlager copy line as superseded by D-176 (wording kept). Read-only check of fake Development on 2026-12-21: zero dies, history, movements, assignments, alerts, orders, receipts, files and die Storage objects; 14 of 14 die triggers enabled; press "HP Indigo WS6600" v1 active and finisher "DC330 MINI" v2 active (v1 superseded); only `dev.owner.47599414` holds `dies.*` (6); audit total 948, latest event 2026-12-17. Active made-up accounts with a verified MFA factor that could serve as the second die user and the user without die access: `dev.inventory.receive` and `dev.catalogue`. No hosted change; not committed.

## Design-first die creation — 2026-12-18

- Merged PR #13 (`cc13e9a`). The owner corrected the create workflow: the plate is designed first and the rest follows (D-205). The owner chose to remove the short form, to design from the published machine profiles only (stating the designer's built-in values are real values), and to warn before leaving instead of drafts of new dies (D-201 stands). `DieCreatePage` now has two phases: the full `DieCutDesigner` on published profiles with an empty starting plate (no name or size, 1 × 1, no gaps), then a details step (name, WINK, opening quantity, threshold) with a design summary and Back to design; it creates through the unchanged `createDie`/`create_die_type`, with the design id as the die id. The plate is checked by the unchanged legacy normalizer with a stand-in name on Continue and again with the real name before creating. `/dies/designer` renders the same page in design mode: view-only for users without `dies.records_manage`, otherwise "Create die from this design" carries the design to `/dies/new` (still gated with MFA). The designer gained an optional `primaryLabel` (null hides the primary button). New `useLeaveGuard` warns on tab close/reload and on in-app link clicks (browser back/forward are not intercepted under HashRouter). Removed `DieCutDesignerPage.tsx` and `inMemoryDesignerAdapter.ts`. Tests: 70 die tests pass (rewritten create tests: design-first create, unchecked design refused, required details and back, duplicate, free designer view-only and carry-over, leave warning with and without changes; designer primary-label test replaces the preview-only test); full suite 282 + 66 legacy, lint and build pass. Browser check on :5173 with a temporary made-up provider and the create gate temporarily removed (both restored and hash-checked): designer, Continue, details summary, leave warning (declined keeps the page), create and navigation, free designer with the create button; no console errors. Not verified: the flow against Development with a signed-in account. Committed as `4bc0540` on `feat/die-design-first-create`. Afterwards, at the owner's request, added a "Die Cut Designer" link under Die library in both the sidebar and the bottom menu (no link to `/dies/designer` existed before); the library entry stays highlighted for other die pages, including a die open in its designer, but not on `/dies/designer`. App navigation test updated (11 links); browser check confirmed the highlighting in both menus. Signed out, the designer page shows the load-failed sign-in message. Not committed.

## Real die data removed from fake Development — 2026-12-17

- Merged PR #12 (`4924564`). The owner granted themself the six `dies.*` permissions and ran part of the die checklist. A read-only check showed every action saved and audited as `succeeded` (3 profile publishes, die create, design save, plate assign, damaged-plate discard, alert acknowledge and resolve, order record and full receipt, two uploads), but only one die existed and the owner confirmed it, its WINK number and both uploaded files were real company data. Its details are deliberately not recorded here. The audit log held only ids, quantities and sizes. With the owner's explicit approval to delete permanently: removed the two Storage objects through the Storage API (service key in memory only; both confirmed no longer downloadable), then ran a single-transaction cleanup that disabled the die tables' append-only/no-delete triggers only inside that transaction, deleted every row of that die, re-enabled the triggers and verified before commit. The cleanup had first passed on the synthetic lifecycle die locally (rolled back; audit unchanged; 14 of 14 triggers on). Afterwards on Development: zero dies, history, movements, plate, alert, order and file rows, zero die Storage objects, 14 of 14 die triggers enabled, audit total unchanged at 948. Kept: the owner's machine profiles (3 versions; real machines, not customer data) and the audit events. Whether provider-side backups still hold the data is unknown. Cleanup files are in ignored `tmp/die-real-data-cleanup/`. The owner-led run restarts with made-up dies; no USB backup was taken. Branch `docs/die-run-real-data-cleanup`; not committed.

## Die restore rehearsal plan proposed — 2026-12-17

- Merged PR #11 (`515f122`). The owner chose to plan the next test restore. Read-only `projects list`: only Development is active; production and six `TEST ONLY` projects are paused, so one Free-plan slot is free. Wrote `docs/operations/DIE-RESTORE-REHEARSAL-PLAN.md` for review: owner creates synthetic die data on Development, runs a normal USB backup, approves a new empty `PrintLab Suite Die Restore TEST ONLY` target in `eu-central-1` with signup disabled, runs the guarded restore, then read-only checks (policy, bucket, die counts, permissions; migration history is expected to be empty because exports exclude `supabase_migrations`) and an app check with only `username-login` and `die-attachment-upload` deployed (download allowed with die access, refused without). Ends by pausing the target. The owner chose to create the restore test data during the owner-led die run, so the backup follows that run; the checklist now says to keep that data. Nothing created, deployed or restored; the plan is not otherwise approved. Branch `docs/die-restore-rehearsal-plan`; not committed.

## Die file restore gap confirmed and fixed in the guarded restore — 2026-12-17

- Merged PR #10 (`c420628`). While the owner-led die run waits for the owner, read the Supabase CLI 3.2.0 `db dump --dry-run` schema and data templates for fake Development through `validateDryRun` (both match the pinned hashes; connection lines never printed). The schema template excludes `storage`, so the `die_attachments_read` policy on `storage.objects` is not in backups; the data template includes `storage` (bucket row, object metadata). The owner chose the restore-script fix (D-204) over a runbook note, a backup-format change or a download function. Added `scripts/restore-storage-policies.mjs` (reviewed statement, generated create-and-verify blocks) and wired it into `prepareData` in `scripts/restore-guarded.mjs` after data and grants, in the same transaction. Development's `supautils.policy_grants` includes `storage.objects` for `postgres` (read-only check). Tests: `node --test scripts/*.test.mjs` 32 pass (5 new: migration coverage, exact statement match, generated SQL, malformed input, order in the data stage). Local proof on `herma_synthetic`, each case rolled back: with the die migrations and the policy dropped, the block re-created it (0 → 1); without the die module it was skipped; with the bucket but no function it stopped with `Storage policy prerequisite missing`; with the policy already present it stopped (`already exists`); no die tables remained. Mutations caught: a changed statement fails the drift test, a wrong expected role stops with `Storage policy not restored`; files restored and hash-checked. Not verified: a hosted test restore and a signed-in download link after it. Branch `docs/die-restore-policy-finding`; not committed.

## Die owner-led run preparation — 2026-12-17

- Merged PR #9 (`1f3789f`). Checked Development read-only: no account holds a `dies.*` permission yet; the owner can add them in Access management (only removing the last manager is blocked). The local app's `.env.local` targets Development. Probes with the public anon key found `die-attachment-upload` accepts the origins `http://localhost:5173` and `http://127.0.0.1:5173` but refuses `:5175`, so the run uses a new untracked launch configuration `printlab-suite-dev-5173` (server started); the secret was not changed. Added the starting steps to `docs/operations/DIE-ACCEPTANCE-CHECKLIST.md`. Branch `docs/die-owner-run-prep`; not committed. The owner-led run itself has not started.

## Die modules on fake Development — 2026-12-17

- After the owner merged PR #8 (`0194e79`) and asked for slice 8, reported that the die plan ends at slice 7 and the main plan's slice 8 is complete; the owner chose to put the die modules on fake Development (D-203). Branch `feat/die-development-rollout`. Used the project's Supabase CLI 3.2.0 (signed in; production project `xztpwmxluqtuvglnswoc` is paused and untouched). Avoided `db push` because remote migration versions differ from local file names. Read-only preflight on `wfthuzatvwvcfyszyogu`: no die objects, 61 recorded migrations (last HERMA `20261210095212`), one existing bucket, five presets. Applied each die migration with `db query --remote --yes --file` wrapped in `begin … commit` with a `schema_migrations` row under its file version (wrappers in ignored `tmp/die-dev-rollout/`). Ran all five die test suites there in one rolled-back transaction (pass); post-check found no dies, profiles, files, objects, test users or die audit events. Changed the lifecycle test's session insert to literal values so the hosted `aal` enum accepts it (local run still passes). Deployed `die-attachment-upload` with `--use-api` (JWT verification on; secrets unchanged); probes: anon key 401 PERMISSION_DENIED, foreign origin 403, GET 405, no token 401 at the gateway. Advisors: no die-related warnings (16 existing). Not verified: an authenticated upload and the owner-led die checklist; the Storage-policy restore finding remains open. No fixtures, production or existing-app changes; not committed.

## Die slice 7 local acceptance — 2026-12-17

- After the owner merged PR #7 (`b2de06c`) and asked to start slice 7, recorded the owner's answers as D-202: local first; recovery evidence limited to backup coverage. Branch `feat/die-slice7-synthetic-acceptance`. Added `die_lifecycle.test.sql` (runner action `die-acceptance` runs it with every die test, rolled back) and the race runner `scripts/test-die-races-local.ps1` with `supabase/tests/concurrency/` (fixture, session and verify SQL). The race runner copies `herma_synthetic` with `CREATE DATABASE … TEMPLATE` into a disposable `die_race_<12 hex>` database, adds the Storage stub (its guard now also accepts that name) and the four die migrations, and drops it after a pass; failed attempts during development were dropped by hand, and only the pre-existing HERMA race databases remain. All seven races and the lifecycle story pass. Mutation checks: removing the order row lock made the double receipt fail; swapping the file archive/restore audit codes made the lifecycle test fail (the slice 6 test alone had not caught that). A backup test proves the `die-attachments` bucket and its per-die folders are exported; 27 backup/restore script tests pass. Browser: six die screens without overflow at 375 px; console clean; temporary fake provider reverted and test drafts deleted. Finding: the die file read policy is on `storage.objects`; if the pinned export skips the `storage` schema, a restore would not bring it back and downloads would fail until it is reapplied — unverified, recorded in `docs/operations/DIE-ACCEPTANCE-CHECKLIST.md` with the other open items. Not applied to hosted Development; not committed.

## Die slice 6 drafts and attachments — 2026-12-17

- After the owner merged PR #6 (`7a4e877`) and asked to start slice 6, recorded the owner's answers as D-199–D-201: both drafts and attachments in this slice, an Edge Function for checked uploads, drafts only for existing dies. Branch `feat/die-slice6-drafts-attachments`. Migration `20261217220000_die_attachments.sql` (private `die-attachments` bucket, versioned `die_attachments` with append-only events, read-only Storage policy, register/archive/list operations, file rows in die history); Edge Function `supabase/functions/die-attachment-upload` with the shared check module `_shared/die-attachment-check.ts` (signature, size, name). The local synthetic PostgreSQL got a minimal Storage stub (`scripts/herma-synthetic-storage.sql`, also run by the install action) and the runner action `die-files`; `die_attachments.test.sql` passes together with the slice 3–5 tests, and two deliberately broken rules (path for another operation, unsigned read) each made it fail. UI: a Files section on each die's details (versions, Latest badge, download, upload with a stable request id, archive/restore with a reason, show archived); the library heading links to My drafts; the record designer has Save personal draft, opens `?draft=` from IndexedDB without the server, submits against the draft's base version and shows a side-by-side review on a stale submit; `#/dies/drafts` lists the author's drafts with the unencrypted-storage notice, expiry and confirmed delete. Interpretations flagged for owner review: any signed-in user may read and download files; same-name uploads become new versions (case and spaces ignored); the stale review compares name, label, layout, gaps, profile versions and last change; a draft pins the profile versions it started from; signing out hides but does not delete drafts. Results: 278 Vitest tests and 66 legacy tests pass, lint is clean, the build passes; the browser check (temporary fake provider, since reverted; the test draft database was deleted) covered the files list and upload form, saving, listing and opening a draft, and Danish. Not checked: the Edge Function (Deno not installed) and the phone layout of the new screens. Not applied to hosted Development; not committed.

## Die slice 5 orders and receipts — 2026-12-17

- After the owner merged PR #5 (`efc796c`) and asked to start slice 5, recorded the owner's answers as D-196–D-198: orders only against an alert in Needs ordering, one open order per die; a full receipt that leaves the die at or below its threshold returns the alert to Needs ordering (D-197), otherwise it resolves; receipts only against a recorded order. Branch `feat/die-slice5-orders-receipts`. Migration `20261217180000_die_orders_and_receipts.sql` adds `dies.receive` (no MFA), die orders with history and receipts, record/edit/cancel/close-remainder/receive operations and `list_die_orders`; alert evaluation now reopens as Ordered while an order is open; triggers refuse archiving a die or closing its alert while an order is open. `die_orders_and_receipts.test.sql` passes together with the slice 3 and 4 tests after all three migrations (runner action `die-orders`) on the local synthetic PostgreSQL in a rolled-back transaction; two deliberately broken rules (short-order resolution, editing down to the received quantity) each made it fail. UI: each purchase alert shows its order (received/ordered, outstanding, expected date, Overdue, reference, recorder) with Record order, Confirm receipt (shows usable plates before → after, stable request id), Change order, Cancel order or Close remainder; Close alert is hidden while an order is open; die history lists order events. Interpretations flagged for owner review: a partial receipt that lifts the quantity above the threshold moves the alert to No longer needed while the balance stays open; an edit must keep the ordered quantity strictly above the received quantity; receipts above the outstanding quantity are refused (no over-delivery variance); an open order blocks archiving and closing the alert; a full receipt also resolves an alert that was No longer needed; edit reasons are optional. Results: 253 Vitest tests and 66 legacy tests pass, lint is clean, the build passes, and the browser check (temporary fake provider, since reverted) covered the order line, overdue badge, receipt review and completion, Danish and the 375 px phone layout without overflow. Not applied to hosted Development; not committed.

## Die slice 4 plates and alerts — 2026-12-17

- After the owner merged PR #4 (`6b20295`) and asked to start slice 4, recorded the owner's answers as D-192–D-195: slice 4 also includes the reasoned quantity correction; purchase alerts follow the die's low-stock threshold only (the owner chose "threshold only", superseding the fixed 2→1/1→0 alerts of D-178/D-179 after being shown the conflict); `dies.orders_manage` is added now just to close No longer needed alerts; plate actions live on the die record and the Label Calculator shows the plate read-only. Branch `feat/die-slice4-plates-alerts`. Migration `20261217140000_die_plates_and_alerts.sql` adds `dies.plates_operate` (no MFA) and `dies.orders_manage` (MFA), preset assignments (one plate per preset and one preset per die), append-only assignment history and alert events, alerts with one open per die, and operations to assign, remove, record a damaged plate (keep spare / no replacement / switch to a free die, atomic −1 discard, idempotent by request id), correct quantity, acknowledge and close; create, archive (clears the preset link, D-186) and threshold now evaluate alerts. `die_plates_and_alerts.test.sql` passes together with the slice 3 test after both migrations (runner action `die-plates`) on the local synthetic PostgreSQL, restarted with `pg_ctl` again (not reset), in a rolled-back transaction; two deliberately wrong expectations made it fail. UI: alerts panel on `#/dies`, preset line on each card, assign/remove/damaged-plate review/correction forms with reasons, archive warning naming the preset, history of plate and alert events; Label Calculator shows "Die plate: … (WINK …)" or "No active plate" and stays usable if that lookup fails. Interpretations flagged for owner review: a die created at or below its threshold opens an alert; raising a threshold above the quantity opens one; a No longer needed alert reopens if the need returns before closure; a correction may leave a 0-quantity die on its preset. Results: 245 Vitest tests and 66 legacy tests pass, lint is clean, the build passes, and the browser check covered the real Label Calculator, and (with a temporary fake provider, since reverted) the alerts panel, damaged-plate review, Danish and the 375 px phone layout without overflow. Not applied to hosted Development; not committed.

## Die slice 3 library foundation — 2026-12-17

- After the owner merged PR #3 (`3916498`) and answered the slice 3 questions (D-188–D-191: browser legacy validation plus database structural checks, required unique WINK number, names unique among active records, one PR), built the library foundation on branch `feat/die-slice3-library-foundation`. Migration `20261217090000_die_library_foundation.sql` adds `dies.designs_edit` (no MFA), `dies.records_manage` and `dies.settings_manage` (MFA), private tables for machine profiles and immutable profile versions, die types, record history and quantity movements (append-only triggers; one active profile version; partial unique indexes for name and WINK), SQL structural validators that mirror the legacy normalizer's rejection rules, and operations to list/publish profiles, list/create die types (idempotent opening movement), save designs with a version check, archive/restore with a reason, set thresholds and read history, all audited. `die_library_foundation.test.sql` covers permissions, MFA, stale changes, duplicates, idempotent replay, archived-name reuse, the restore conflict, the newer-profile flag, append-only evidence, direct-access denial and session revocation; it passes on the local synthetic PostgreSQL (restarted with `pg_ctl` after it was found stopped, not reset) in a rolled-back transaction, and fails when an expectation is deliberately wrong. Runner action `die-library` added. UI: `#/dies` library (search, archived toggle, low stock derived as quantity ≤ threshold, details with history, archive/restore, threshold) now in both navigations; `#/dies/new` and `#/dies/profiles` behind `ProtectedAccessGate`; `#/dies/designer/:id` saves through `persist`, which runs the legacy normalizer via `legacyNormalize.ts` (`import.meta.glob` on the pinned repository, so the pinned files stay unchanged and outside the strict app compiler). New dies are built only from entered values (empty certificate, all verifications unknown). New finisher profiles store `supportedModes: ["semiRotary"]`, the fixed 10 mm cutting margin and distortion 1, as the legacy normalizer forces. Results: 235 Vitest tests and 66 legacy tests pass, lint is clean, the build passes (die screens are lazy chunks), and the browser check covered the real failed-load state, the gates, and, with a temporary fake provider since reverted, the list, details, record designer, Danish and the 375 px phone layout without overflow. Not applied to hosted Development; not committed.

## Die slice 2 designer port — 2026-12-15

- After the owner merged PR #2 (`a6df63b`) and approved starting slice 2, ported the legacy designer's calculator and purchase-specification views into `src/features/die-cut/designer/` as Suite components, at the lazy-loaded route `#/dies/designer` (its own 74 KB chunk; not in navigation yet, because the module is unfinished). Suite code reaches the engine only through `src/domain/die-cut/engine.ts`, which restates the legacy adapter contract instead of importing the barrel that would pull in the localStorage repository. Simple/Advanced derivation is extracted unchanged into `designerModel.ts`, which closes the slice 1 gap: DD-01 Simple mode is valid and ready for human review, and DD-02 Advanced has five required checks open and draft exports. The legacy `DieCutCalculator.test.tsx` is ported with identical expectations, plus tests for fraction truncation, Advanced-only sections, blocked exports, Danish text and SVG id namespacing. State lives only in an in-memory adapter seeded with the legacy sample die and D-040 baseline profiles as a development fixture; a page notice and the save toast say that nothing is stored. Not ported (replaced in slice 3 under D-185/D-186): the Library tab (JSON import, permanent delete), the Machines tab (live profile editing), localStorage hydration and the recovery screen. Suite presentation changes for owner parity review: Brand Kit tokens with light/dark themes; a visible status word next to the colour-only legacy status banner; provisional Danish UI text (engine messages, readiness labels and reasons remain English as returned by the pinned engine); Suite chrome hidden when printing. Results: 214 Vitest tests and 66 legacy tests pass, lint is clean, the build passes, and desktop light/dark, Danish and the 375 px phone layout were checked in the browser with no horizontal overflow. Not committed.

## Die slice 1 parity core — 2026-12-15

- After the owner merged PR #1 (`e684b89`) and approved starting slice 1, copied the D-040 legacy engine byte-for-byte from PrintLab-App `3d4ca9bf` (`src/features/dieCut/src/**`, 9 files) and its three handoff `node:test` suites into `src/domain/die-cut/legacy/`. Nothing in it was edited, and the legacy repository was not modified. All 66 legacy tests pass unchanged under Node 24 (`npm run test:die-legacy`, now part of `npm test`). Added `legacyParity.test.ts` for DD-01–DD-08: geometry for all cases, Advanced readiness for DD-02/DD-03, and the DD-04 export block. Simple-mode readiness is applied by the legacy designer component and is deferred to slice 2. Added `legacyChecksum.test.ts`, which pins SHA-256 values for all 12 copied files; a temporary 10→11 mm margin edit was confirmed to fail it, and the file was restored. Config: `tsconfig.legacy-die.json` checks the copy with the legacy compiler settings; the app tsconfig allows `.ts` import extensions and excludes the folder; ESLint ignores the pinned folder; Vitest excludes its `node:test` files. Results: 204 Vitest tests and 66 legacy tests pass, lint is clean and the build passes. No UI, backend, migration, hosted or production change. Not committed.

## Die integration architecture and owner decisions — 2026-12-15

- From `11e3aaf`, reviewed the D-040 legacy designer source read-only (pure domain, `localStorage` repository, live profile references, library JSON import and hard delete) and Suite's access, inventory and preset patterns. The owner resolved the open questions as D-182–D-187: permission/MFA matrix with three non-MFA press-side permissions, author-only 30-day device drafts, PDF/image attachments up to 20 MB, pinned immutable machine-profile versions entered manually, archive-only library without import (archiving clears a preset link), and alert re-flag with purchaser closure. Drafted `docs/operations/DIE-INTEGRATION-ARCHITECTURE.md` for owner approval. No code, migration, hosted, production, backup or legacy-application change; nothing committed.

## HERMA over-delivery denial preparation — 2026-12-11

- Prepared a fake-Development authenticated over-delivery denial test. Baseline for the existing synthetic 330 mm product: 2 × 4,000 m and 1 × 3,500 m, two movements and one batch; no proposed test order, undelivered email or enabled inventory recipients. The Receive Tester lacks order-management permission and the Development owner has it. The review plan calls for a retained one-roll synthetic order and a tester's two-roll draft, expects the specific server denial and no stock/order/receipt changes, and distinguishes local draft from retained server records. No test or hosted mutation performed.

## HERMA order allocation and extra roll — 2026-12-11

- In fake Development, the owner created a synthetic order for two 4,000 m rolls and confirmed a HERMA batch allocating those two to the order plus one unallocated 3,500 m extra. Verification found received 2/2 and remaining 0, stock groups 2 × 4,000 m and 1 × 3,500 m, two Receive movements with only the ordered movement linked to the order, matching HERMA batch evidence and variance reason, successful order/receipt audit, and no new outbox record. The order's `is_closed` flag remains false. The records are retained; production and the existing app were not changed.

## HERMA order allocation test preparation — 2026-12-11

- Prepared a fake-Development synthetic order and extra-roll test using the existing 330 mm TEST ONLY product. Read-only baseline had no product stock groups or movements, synthetic mapping version 4, no matching proposed order reference, one delivered and no undelivered outbox records and no enabled inventory recipients. Plan records 2 × 4,000 m allocated to an order of two, plus 1 × 3,500 m unallocated in the same batch, variance reason, review stop and retained evidence. No order, stock or hosted changes made during preparation; execution awaits owner approval.

## HERMA 334 mm new-width test — 2026-12-11

- The owner reviewed and confirmed a synthetic 334 mm new-width batch in fake Development. Read-only checks verified one new product, synthetic mapping version 4 with 330 mm still standard, 2 × 4,000 m and 1 × 3,500 m stock and movements, no order, product/mapping/receipt audits, and no new outbox record. The local form continued to show the prior prepared mapping after sync, so refresh of the offline preparation is needed and remains to be verified. No production or existing-app changes occurred.

## HERMA new-width repeat preparation — 2026-12-11

- Prepared a fake-Development 334 mm new-width creation test with explicitly labelled counts and lengths and a review-screen stop. Read-only baseline: synthetic mapping active at version 3, 330 mm default and 333 mm also mapped; no matching 334 mm product; one existing delivered outbox record, none undelivered, and zero enabled inventory recipients. The prior 333 mm creation captured reversed quantities; protected corrections and a separate correctly entered receipt now leave three rolls while preserving history. The repeat is not run or approved by this preparation; no hosted changes made.

## HERMA conflict cancellation verified — 2026-12-11

- In fake Development, a synthetic mapping was advanced after an operator prepared an offline draft. The manager cancelled the conflicted draft; the cancellation and matching successful audit were verified, with no stock groups, movements or receipt batches for the synthetic product and no undelivered outbox records. A rollback-only database test using the cancelled draft ID, a reconstructed payload and simulated manager-session claims was rejected by the cancellation guard. This was not a byte-for-byte browser retry. Production and the existing app were not changed.

## HERMA mapping conflict test preparation — 2026-12-10

- Prepared a Development-only owner-review plan for a separate synthetic mapping, offline draft, mapping-version change and protected manager cancellation. Read-only baseline found no matching synthetic product or mapping, no pending email, zero enabled inventory recipients and no HERMA cancellation records; the existing real-label test mapping was active at version 1. The plan distinguishes locally retained draft content from server cancellation evidence and notes that stale-submit denial requires separate evidence. No fixture, stock, mapping, user, production or existing-app changes were made.

## HERMA offline manager handoff — 2026-12-10

- In fake Development, an operator prepared a one-roll HERMA draft offline; server stock and history remained unchanged. After the operator's local session was ended and the manager completed protected review, one Receive movement was recorded, bringing the test product to five rolls and four movements. Receipt evidence attributes confirmation to the Development owner and retains the operator as reported by the offline draft, with the test handoff reason. The outbox retained its existing delivered record and no pending records. The test used the PC preview, not a phone; no production or existing-app changes occurred. The lack of a readily available offline HERMA sign-out control required a local-session workaround and remains a usability gap.

## HERMA phone Development origin — 2026-12-10

- Owner approved appending `https://192.168.2.62:5175` only if all existing fake-Development origins could be verified and preserved. Supabase secret metadata SHA-256 matched exactly the five recorded origins immediately before the change. Set the Development-only `PRINTLAB_ALLOWED_ORIGINS` to those five plus the approved local HTTPS origin; the returned digest matched that full six-origin value and preflights accepted all six. Supabase CLI labels a project's main environment `production` even though project `wfthuzatvwvcfyszyogu` is independently verified as PrintLab Suite Development; the actual PrintLab Suite production project was not targeted. Prepared `tmp/herma-phone-https-20261210/synthetic-herma-ean13.png` for `2098765432103` and decoded its pixels locally. No test product, mapping, stock, account, email, deployment or existing app change occurred. Phone CA trust, LAN access, sign-in and synthetic phone tests remain pending.

## HERMA phone preview preflight — 2026-12-10

- Owner approved synthetic fixtures, phone tests and local HTTPS certificate, requiring review before Development origin changes. Reconfirmed fake Development, empty HERMA tables, absent proposed products, no undelivered outbox, no enabled alert recipients or pg_cron; external workers remain unverified. Built local fake-Development-only production-mode preview with offline service worker under `tmp/herma-phone-https-20261210`; generated a seven-day private local CA and IP certificate for `192.168.2.62`, restricted private-key ACLs to the user, SYSTEM and administrators, and started HTTPS on port 5175. Node verified its certificate and HTTP 200 for the app and service worker. Phone trust and LAN reachability remain unverified. Preflight showed the five recorded origins accepted and `https://192.168.2.62:5175` rejected. Full existing origin secret is not readable from this check; do not overwrite unknown origins. No hosted setting, product, mapping, stock, account, production or existing app change occurred.

## HERMA authenticated rehearsal preparation — 2026-12-10

- Read-only checks reconfirmed active Development `wfthuzatvwvcfyszyogu`, zero HERMA mappings/receipts/cancellations, no proposed fixture products, one delivered and no undelivered outbox record, and zero enabled inventory recipients. Existing active fake-Development `dev.inventory.receive` and `dev.owner.47599414` each have one verified MFA factor; the owner has product, order and offline-review permissions and the Receive tester lacks those three. Private credentials and working phone sessions were not tested. PC IPv4 was `192.168.2.62` at inspection; a username-login origin preflight could not connect through the configured network proxy. Updated the rehearsal document with the exact synthetic scenario and proposed isolated HTTPS origin, certificate/trust and allowed-origin changes requiring separate approval. No preview, fixtures, account, certificate, phone trust, hosted setting, email or stock changes occurred.

## HERMA migrations on fake Development — 2026-12-10

- Owner approved the three reviewed migrations and rollback-only security checks, without fixtures or deployment. Rechecked active target `wfthuzatvwvcfyszyogu`, migration hashes, absent HERMA objects, no pending outbox, no enabled notification recipients, no pg_cron extension and no listed email-dispatch Edge Function; external workers remain unverified. Applied `herma_product_mappings` (remote version `20261210095150`), `herma_receive_batch` (`20261210095203`) and `herma_new_width_receipt` (`20261210095212`). A fixture-free rolled-back test passed anonymous mapping/receipt/cancellation denials and unidentified-session preparation/receipt/new-width/cancellation denials. Public mapping tables have RLS and no anon SELECT; private HERMA tables have no anon/authenticated SELECT. Post-check found zero mappings, receipts, cancellations and new-width results, with the original one delivered outbox row and no pending rows. No synthetic fixtures, Edge Functions, production or existing app changes. Authenticated real-provider MFA/permission behavior, full rollback fixture tests and phone integration remain unverified.

## HERMA fake-Development review preparation — 2026-12-10

- Read-only Supabase inventory confirmed `wfthuzatvwvcfyszyogu` is active PrintLab Suite Development, distinct from PrintLab Suite. The three HERMA migrations and their key tables were absent; key catalogue prerequisites existed. Outbox contained one delivered record and no other status, no enabled inventory/technical recipients, no pg_cron extension, and no email-dispatch Edge Function in the listed functions; external workers remain unverified. Proposed fixture names/code were absent. Prepared `docs/operations/HERMA-FAKE-DEVELOPMENT-REHEARSAL.md` with migration hashes, lasting synthetic changes, acceptance steps and phone HTTPS blocker. No migration, deployment or hosted change was made.

## HERMA conflict cancellation and local races — 2026-12-10

- Added protected, reasoned server cancellation with immutable evidence and audit, serialized using the same draft lock as both receipt paths. Cancellation reports an already completed receipt, or fences future submissions; the protected review offers cancellation before a fresh receipt is entered. Terminal local states cannot be overwritten by late responses. Local synthetic two-session tests covered receipt-first and cancellation-first races; a separate original/manager new-width race produced one product, one batch and three rolls. A forced competing-width lock-order probe first deadlocked; changing the table lock to NOWAIT made one submission fail immediately, the other produce one product and roll, and the retry reject stale mapping. The rollback-only SQL tests covered permission denial, idempotent cancellation, audit and retry denial. No hosted database, production or existing app was changed. Real-provider authorization, camera/device testing and broader integration remain open.

## HERMA review follow-up — 2026-12-10

- Changed the local new-width product row lock to NOWAIT while the catalogue table lock is held, preserved an unsaved review on token refresh, warned when synchronization needs review, and allowed an explicitly reviewed manager retry to reuse its original adoption ID across sessions. A local two-session lock-sequence probe made the receipt fail promptly and the editor complete; this does not prove all real-function concurrency cases. The rollback-only synthetic new-width SQL suite passed. Changed order or mapping conflicts still lack a complete resolution workflow; full manager retry concurrency, real Supabase MFA and phone integration remain unverified. No hosted migrations applied.

## HERMA new-width receipt and local integration — 2026-12-10

- D-175 records the owner's choice to leave an order for a different width unlinked and unchanged. Added local draft `20261210120000_herma_new_width_receipt.sql`: a protected transaction creates a product, extends the existing mapping without changing its standard product, and receives all length groups atomically; identical retries return the stored result. Added editable copied product details, offline new-width drafts, sync dispatch, and manager review of the proposed fields. Server checks product-management permission separately from offline-review permission.
- Guarded local synthetic SQL regressions passed unprivileged denial, stale preparation rollback, invalid-row rollback, unchanged different-width order, unchanged mapping default, audit, mixed-length receipt and idempotent retry; all rollback-only tests reverted their fixtures. In retained isolated synthetic database `herma_race_77851bd92fd1`, concurrent original/manager submissions of the same new-width draft returned the same result with one product and three rolls; two distinct drafts for the same width yielded one product/roll and one rejected stale mapping. Test evidence is retained. The wrapper takes a catalogue table lock during duplicate checking; performance and operational impact require review.
- Local checks: full `npm test` 56 files/168 tests, `npm run lint`, TypeScript, and a temporary Vite build passed; Vite reported a bundle-size warning. The synthetic Auth harness does not verify real provider MFA, and mocked UI tests do not establish end-to-end browser-to-Supabase behavior or physical phone scan reliability. The local frontend migrations were not applied to fake Development; hosted and production systems and the existing apps were not changed. A complete security review, real-provider integration and phone/department acceptance remain necessary before release.

## HERMA phone and offline local implementation — 2026-12-10

- Added local phone-camera component, existing-product mapping/settings UI, receipt review page, separate IndexedDB preparation/draft store and same-session synchronization with persisted manager adoption retry. Fake IndexedDB was added as a pinned test-only dependency with lifecycle scripts disabled. The guarded database migration and tests now include mapping activation, server-confirmed width, protected adoption and linked evidence. An isolated retained local synthetic database `herma_race_77851bd92fd1` exercised simultaneous operator and manager requests: both returned successfully and one batch, one movement and one roll remained. Existing QR/Receive/Pick and review flows remain separate.
- Local checks: full `npm test` 56 files/164 tests passed; `npm run lint`, app TypeScript, and temporary Vite build passed (bundle-size warning). A synthetic generated EAN image decoded with leading zeroes in Node; real phone camera decoding has not been verified. HERMA mapping and batch SQL tests passed rollback-only against the synthetic Auth harness. The real browser-to-Supabase flow, real MFA, full concurrency and conflict coverage, protected creation of a new width atomically with receipt, and department/physical-device acceptance remain incomplete. The local frontend expects migrations which have not been applied to fake Development; no hosted or production changes. Do not treat HERMA Receive as release-ready.

## HERMA trust decision and decoder groundwork — 2026-12-10

- D-174 records the owner's explicit acceptance of automatic sync with a recent server-issued preparation despite deliberate browser-local draft edits or reassociation being undetectable. The guarded local batch regression passed ordinary stale-preparation denial and stale-preparation manager adoption, with rollback. Added the pinned MIT-licensed Quagga2 1.14.1 package with lifecycle scripts disabled and an isolated single-image EAN decoder adapter; 10 focused mocked decoder/HERMA/QR tests, focused ESLint and app TypeScript checks passed. The adapter is not connected to a phone camera or Receive UI and has not been tested with a real image or phone. Production dependency audit showed zero advisories; full npm audit reported a critical cross-spawn and low minimatch advisory in development dependencies. No audit fix applied. Full batch concurrency, offline client, protected creation, camera workflow and provider-backed testing remain outstanding; no production change.

## HERMA offline trust decision — 2026-12-10

- The owner chose automatic synchronization for a recently prepared HERMA cache while accepting that deliberate changes to unencrypted browser-local data or reassociation with a newer preparation cannot reliably be detected (D-174). Existing authorization, mapping/product/order validation, atomicity and idempotency still apply; do not claim client capture time or original actor is tamper-proof. No production change authorized.

## HERMA preparation and evidence draft — 2026-12-10

- Extended the experimental local batch migration with a server-issued preparation record and a receipt-evidence reader. Rollback-only batch regression verified preparation, an eight-day-old record rejected for ordinary sync, manager adoption, linked rows and retry; existing mapping and offline regressions also passed. This is not a complete stale-draft safeguard: mutable local data can be rebound to a newer preparation ID, so a server record proves issuance time, not when a draft was captured or which cache it used. Review and resolve this before use. Concurrency, full permission/rollback matrix, camera UI, offline storage/sync, mapping deactivation and provider checks remain outstanding. No production or hosted changes.

## HERMA batch transaction local draft — 2026-12-10

- Added experimental local draft `20261210110000_herma_receive_batch.sql` and guarded rollback-only synthetic regression. It serializes original draft IDs, records manager adoption, uses existing Receive in one transaction for allocated and extra rows, and checks mapping/product/order versions and protected over-delivery permission. Local regression passed mixed-length adoption, retry, AAL1 denial and unprivileged over-delivery denial. This is NOT READY to install or deploy: server-trusted seven-day preparation/review enforcement, accessible linked-extra evidence, concurrent-session tests, full denial/rollback matrix, camera UI, offline storage/sync, mapping deactivation and real provider tests remain. No hosted or production changes.

## HERMA protected mapping local slice — 2026-12-10

- Added draft local migration `20261210100000_herma_product_mappings.sql` for permission/MFA-protected EAN-13 product-width mappings with exact version checks, product locks and audit. Synthetic mapping SQL regression passed with migration and fixtures rolled back on the guarded local PostgreSQL harness; eight focused HERMA and existing QR Vitest tests passed. This is only an initial slice: deactivation, mapping UI, camera decoder, atomic batch receipt, offline sync, manager adoption, concurrency testing and end-to-end verification are not implemented. The migration was not installed persistently or deployed; do not use this slice operationally.

## HERMA synthetic database harness — 2026-12-10

- Installed `scripts/herma-synthetic-auth.sql` and all 58 current Suite migrations in the isolated local `herma_synthetic` PostgreSQL database using the target-guarded `scripts/test-herma-local-postgres.ps1`. Existing synthetic online Receive and offline-sync SQL regressions passed inside rollback-only transactions; an attempted repeat install was rejected and no test users or movements remained. The Auth schema and JWT claims are synthetic stubs, not verification of the Supabase provider, real sign-in or MFA. No hosted or production changes.

## HERMA local PostgreSQL — 2026-12-10

- Prepared a portable PostgreSQL 17.12 cluster and empty `herma_synthetic` database in ignored `tmp/herma-postgres/`, bound only to `127.0.0.1:55439` with SCRAM and a Windows-account-restricted password file. Verified signed EDB executables and DLLs, empty public schema, pgcrypto availability and rollback of synthetic test data. No service was registered or production changed. Stock PostgreSQL lacks Supabase Auth, roles and JWT helpers, so full Suite migration/security testing still needs an explicitly synthetic, verified compatibility harness or isolated full Supabase stack; see `docs/operations/HERMA-LOCAL-POSTGRES.md`.

## HERMA mapping groundwork — 2026-12-10

- Extended the isolated HERMA preparation helpers with fail-closed barcode mapping and exact-width resolution, plus advisory seven-day cache freshness checks. Eleven focused synthetic HERMA, existing QR and offline-page tests passed; focused ESLint passed. These helpers are not connected to the UI or a trusted server. Phone EAN decoding, protected mapping management, atomic receipts, offline storage/sync and manager adoption remain unimplemented; do not treat the workflow as operational. No production or hosted changes.

## HERMA local groundwork — 2026-12-10

- Added isolated EAN-13 checksum validation and mixed-length over-delivery allocation summary in `src/features/inventory/hermaReceipt.ts`, with four synthetic tests; focused Vitest and ESLint passed. These helpers are not connected to the UI or server and do not implement receiving. Existing receipt-variance review uses `inventory.orders_manage`; the new batch authorization still needs secure server implementation and tests. Camera decoding, protected mappings, atomic batch, offline handoff and real-device validation remain outstanding. No production or hosted changes.

## HERMA exception design approval — 2026-12-10

- The owner approved the proposed same-phone manager adoption, shared-device boundaries, phone decoder evaluation, linked extra receipt and reviewer mixed-length allocation (D-173). The implementation scope now includes concrete contracts and regression cases. Documentation preparation only; no production change, dependency installation or deployment.

## HERMA phone-first planning decisions — 2026-12-10

- The owner approved manager adoption, over-delivery review, seven-day cache warnings, retention and restricted use of drafts after sign-out, and reviewed EAN-13 decoder selection (D-172). Dedicated handheld integration is deferred until after launch. Updated the implementation scope and test plan; no code, migrations, deployment or production changes were authorized or made.

## HERMA implementation scope — 2026-12-09

- The owner approved protected new-width creation, offline drafts, atomic mixed-length batches and order variance review in principle (D-171), and requested scope and tests before changes. See `docs/operations/HERMA-RECEIVE-IMPLEMENTATION-SCOPE.md`; no implementation or production changes are authorized by that request.

## HERMA width and batch decisions — 2026-12-09

- The owner confirmed one width per batch, user creation of a new product for another width, possible mixed roll lengths and all-or-none batch saving (D-170). Product-creation permissions/offline behavior and purchase-order matching remain to be designed; no implementation or production changes are authorized.

## HERMA Receive detailed proposal — 2026-12-09

- Expanded `docs/operations/HERMA-RECEIVE-PROPOSAL.md` with proposed protected mapping and exact-width matching, one-width all-or-none multi-length batches, offline cache and synchronization, idempotency, conflicts and outstanding owner decisions. It is design only; no implementation or production changes were made.

## HERMA Receive choices — 2026-12-09

- The owner chose phone and handheld barcode scanning, offline lookup, one batch for multiple lengths, and Standard/Other width options with Standard selected by default using a saved default for the mapped product. D-169 and `docs/operations/HERMA-RECEIVE-PROPOSAL.md` record these choices; detailed batch, mapping and offline behavior remain unresolved. No implementation or production changes are approved.

## Revised label scan-only check — 2026-12-09

- The owner reported printing the revised combined label, checking both QR scans without confirming a movement, and that the headings were fully readable. Fake Development remained at six 4,000 m rolls and 52 movements, latest 207. Task 36 remains open.

## QR print and supplier barcode review — 2026-12-09

- The owner confirmed pressing both movement confirmations after scanning the printed codes. Development history recorded the expected Pick 6 to 5 and Receive 5 to 6. Local mocked scan-and-cancel tests sent no movement request; a physical cancellation-only check has not been verified.
- Local combined-label print CSS now adds a 3 mm top inset and hides embedded duplicate image text; headless synthetic print/PDF decoding passed, but the revised physical print and phone scans remain unverified. A supplier barcode proposal is at `docs/operations/HERMA-RECEIVE-PROPOSAL.md`; it is not approved or implemented.

## Combined 100 × 35 mm material label — 2026-12-09

- The owner approved Receive and Pick together on one 100 × 35 mm label. Local print CSS creates that page size; headless synthetic PDF output was one approximately 100 × 35 mm page and both QR codes decoded from the 300-dpi PDF raster. The original physical label scanned but clipped its headings; the revised layout and long names require physical validation. HERMA's subsequently supplied guide was reviewed; no vendor barcode mapping is approved.

## Owner-led offline stock conflict — 2026-12-09

- The owner reported an offline Pick entering review at zero stock, then retrying after the approved 0-to-7 correction. Fake Development checks showed one synced Pick, final stock six rolls, no duplicate after repeat sync and no unresolved outbox messages. Evidence remains; task 36 stays open.

## Owner-led receipt variance review — 2026-12-09

- The Development owner reviewed synthetic receipt 201. The review note and matching audit were verified; stock, movement count and outbox remained unchanged. Details are in `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`; task 36 remains open.

## Owner-led synthetic order to stock — 2026-12-09

- The Development owner completed an order, one-roll partial receipt, one-roll Pick and closure of the remainder. Read-only checks verified the order and create/close audits, 7 to 8 to 7 stock, both movements and unchanged outbox count. The order has no supplier reference or notes. Task 36 remains open; details are in `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`.

## Owner-led import evidence download — 2026-12-09

- The Development owner opened the approved synthetic import evidence and downloaded its CSV. The file hash matched the prepared original and a successful evidence-view audit identified the owner and import. Task 36 remains open.

## Owner-led synthetic import approval — 2026-12-09

- The fake-Development owner approved the labelled substrate import with source 3, physical 2 and one invalid row skipped. Read-only checks verified two 4,000 m rolls, one opening movement, retained original file and reconciliation evidence, approval audit and unchanged outbox count; see `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`. Task 36 remains open.

## Inventory email suppression draft — 2026-12-09

- Applied the owner-approved `supabase/migrations/20261209111111_in_app_inventory_notifications.sql` to fake Development: inventory email triggers and scheduled queueing are no-ops, with a direct-insert guard for four known inventory event types. Both `in_app_inventory_notifications.test.sql` and the updated `email_inventory_events.test.sql` passed in rolled-back transactions. The retained outbox entry's ID, key, event and delivered status matched its baseline; no synthetic users or products remained and no enabled inventory recipients or deployed email functions were found. Existing queued messages and independently configured external services are not disabled by this migration.

## Owner-led in-app incident resolution — 2026-12-09

- The owner checked and resolved the labelled fake-Development incident. Its resolution and view audits were verified, with zero open incidents and no incident outbox entry; screenshots show the open and resolved technical views and the cleared Home state. See `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md` for limits; task 36 remains open.

## Protected in-app incident draft — 2026-12-09

- Implemented the owner-approved local incident summary, paginated incident views, refresh and in-app wording. On 2026-12-09 the owner approved and the migration `20261209100725_in_app_technical_incidents.sql` was applied to fake Development. The rollback-only in-app and technical-incident tests passed, including MFA and permission denials, an older open incident beyond the first page, view and resolution auditing, incident grouping and email suppression. Follow-up found no test identities or audit events, zero incidents and the same outbox count of one with none pending. No UI deployment or production change occurred.
- The local UI and backend migration must be released together: without the migration the new incident APIs are unavailable. A fresh offline start cannot verify technical permission, so the protected Home summary is hidden until access has been verified; the dashboard still warns about stale inventory data. Test this limitation during acceptance.

## In-app operational notifications — 2026-12-09

- The owner chose in-app notifications instead of operational email (D-166). Task 36 no longer requires real email delivery or email timing, but must verify inventory and technical alert visibility when users return. Account recovery requirements remain separate; no implementation or deployment was authorized by this decision.

## Task 36 checklist and test discovery — 2026-12-09

- Prepared `docs/operations/TASK-36-OWNER-CHECKLIST.md` to credit existing evidence and track remaining owner-led acceptance. Vitest excludes the Node-only guarded restore test and uses thread workers; `npm test` passed 133 tests, lint passed, and the separate Node restore test passed 11 tests.

## Phone language check and recovery status — 2026-12-09

- The owner reported stock and movement history working in English and Danish on their phone. Task 36 evidence now credits completed fake-data backup and restore tasks 34 and 35; full acceptance and separate production recovery approval remain open.
- Local lint passed; 133 Vitest tests passed with the Node-only restore test excluded, and 11 restore tests passed under Node with isolation disabled. The unfiltered test command still fails because Vitest discovers that Node-only file.

## Owner-led phone offline Pick — 2026-12-09

- The owner reported offline reload, successful Pick synchronization and a repeated sync. Fake Development verification found Task 19 QR stock 8 to 7 rolls and exactly one new movement; see `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`. Task 36 remains open.

## Owner-led synthetic correction — 2026-12-08

- Fake Development Task 18 Count substrate changed from three to four 4,000 m rolls. One new correction movement recorded the owner, reason and +4,000 m; no separate security audit event was found around that time. Evidence is in `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`; task 36 remains open.

## Slot-2 Auth/function review — 2026-12-08

- Read-only review of isolated `odrbsxryocpyuolrrejs` found public signup enabled, anonymous sign-in disabled and no Edge Functions. Fake Development has 14 active account/recovery functions. Its deployed `username-login` entrypoint and shared helper match local source; gateway JWT verification is disabled for this public-entry function. Proposed first app test requires separately approved disabling public signup and deploying only `username-login`; no configuration, deployment, cleanup or production change was made.

## Slot-2 synthetic Storage recovery — 2026-12-08

- The owner approved a narrow upsert retry after a missing-byte check. The labelled synthetic file was restored from slot 2 and its downloaded bytes matched the backup. The target still has 103 Auth users, 103 profiles and one synthetic Storage object metadata record; no Edge Functions are deployed. Both retained USB sets and three staged verification sets reverified. The restore guard is disabled; no configuration, cleanup or production changes occurred. Application recovery and tasks 34/35 remain incomplete.

## Slot-2 isolated restore — 2026-12-08

- Owner approved restoring the slot-2 fake-Development database, permissions and synthetic Storage file to `odrbsxryocpyuolrrejs` with no configuration, deployments, cleanup or production changes. The database and permissions snapshot committed transactionally; backup and target counts match for 103 Auth users, 103 profiles and one Storage object metadata record. The no-overwrite Storage upload failed after a missing-byte check; the restored metadata already contains the object's path. Storage bytes remain unverified, both restore guards are disabled, and further writes are paused pending review. Both retained USB sets still verify; no functions were deployed.

## Slot-2 restore script review — 2026-12-08

- Previous synthetic Auth restore project is now INACTIVE; new slot-2 target remains active and empty on read-only checks. Draft database and Storage scripts are pinned to the target and disabled pending approval; the database script adds a transactional empty-target preflight, and Storage verifies USB identity and uploads without overwrite. Syntax, scoped lint, disabled guards and backup vector-empty-block checks passed locally; no restore or target configuration was executed. Both retained USB sets still verify.

## Slot-2 isolated target — 2026-12-08

- The owner approved pausing `PrintLab Suite Auth Restore TEST ONLY` (`fobffznfdhijvjuoxmde`) and creating an empty test target, with no restore, deployment, configuration or cleanup. The pause request succeeded but the provider still reported `PAUSING` at last check. New Frankfurt project `PrintLab Suite Slot2 Restore TEST ONLY` (`odrbsxryocpyuolrrejs`) is active; read-only baseline found zero app relations/functions, Auth users, Storage buckets/objects and Edge Functions. No restore or production change occurred.

## Slot-2 restore preparation — 2026-12-08

- Read-only Supabase review found PrintLab on Free, with Development and the synthetic Auth restore target occupying both active slots. Prepared `docs/operations/SLOT2-RESTORE-PREPARATION.md` and guarded draft slot-2 database/Storage scripts; both fail closed until an approved new target is configured. Both USB retained sets still verify. No project pause, creation, configuration, restore, cleanup or production change occurred.

## Normal Development USB backup — 2026-12-08

- The owner ran the normal fake-Development backup. Independent manifest checks passed for the new December slot-2 set and the previous slot-1 set; all three staged verification sets passed, and all 18 previously inventoried staging entries remained present. The new version-2 set contains database roles/schema/data, permissions, and a Storage index with one bucket and one object. No isolated restore of this new set was performed; tasks 34/35 remain open pending their full requirements. No production change occurred.

## USB inventory — 2026-12-08

- Read-only check found the designated healthy removable PRINTLAB D: volume matches the saved identity. The single retained set in December slot 1 and three staged verification sets passed manifest checks. December slot 2 is empty and the current retention calculation selects no sets for removal; staging artifacts remain. No backup was run or changed. Recheck immediately before a normal owner-run backup.

## Phased first-release approval — 2026-12-08

- Owner approved D-165: first release includes stock viewing, online/offline Receive/Pick, Label Calculator and Die Cut Designer / Die Library with reconciled Papirlager die records; GitHub Pages remains planned subject to production sign-in review. Backup/restore, acceptance and explicit production-release approvals remain mandatory; no deployment or production change is authorized by this decision. The designated USB was not connected on the inventory check; no backup sets were inspected or changed.

## Sidebar icon and spacing pass — 2026-12-07

- The owner requested a tighter sidebar and distinct app icons. A local pass reduced desktop navigation spacing and added consistent inline icons for materials, coatings, orders, import, alerts and scanning while retaining existing routes and brand colors. Thirty-six focused app/calculator tests, scoped lint, build and synthetic calculator responsive checks passed; the build retains its bundle-size warning. No publish or production change occurred.

## Authenticated label preset workflow — 2026-12-07

- Owner-authorized fake-Development headless test passed preset create, edit, reload, deactivation, calculator exclusion, reactivation and settings-form geometry at 1280px and 390px. First attempt reloaded before the edit saved; its labelled synthetic preset remains at version 1. After fixing test timing, the second labelled synthetic preset passed at version 4. Both temporary accounts independently verified inactive, banned and without permissions, sessions or factors; synthetic presets and audit history remain. Production unchanged.

## Incomplete label designs — 2026-12-07

- The owner approved withholding results for incomplete started designs (D-164). Local calculation and interface regressions cover missing labels, missing/fully clamped lanes and untouched rows; 30 focused tests, scoped lint, build and synthetic desktop/phone calculator checks passed. Department-job validation, real authenticated preset lifecycle and protected-settings responsive review remain outstanding; calculator text remains English-only. Production and legacy app unchanged.

## Label quantity validation — 2026-12-07

- The owner confirmed label quantities must be whole numbers (D-163). The local calculator now rejects fractional quantities for the entire job and resumes after correction. All 28 focused tests, scoped lint, build and synthetic desktop/phone browser checks passed; the build retains its bundle-size warning. No hosted or legacy changes occurred.

## Label quantity boundary — 2026-12-07

- The owner reported checking the invalid preset warning without saving; a read-only Development check found no matching test preset and the two existing presets matched their prior fingerprint. Local synthetic checks showed zero and negative quantities produce no result, but 1.5 labels is accepted and rounded to a per-lane requirement of 2. Whole-number quantity validation requires owner confirmation before behavior changes.

## Equal-lane Development verification — 2026-12-07

- With owner approval, the pre-apply rollback test passed and left the two presets unchanged; the equal-lanes constraint was then applied to fake Development and the rollback security test passed. Independent checks confirmed the same preset fingerprint, one constraint, and no retained synthetic test users, sessions or presets. No production or legacy app changes occurred.

## Equal-lane migration review — 2026-12-07

- Read-only fake-Development review found two presets, neither violating equal-lane divisibility, and no existing equal-lanes constraint. Prepared a rollback-only pre-apply test including an invalid historical fixture, rejected writes and correction, and adjusted older synthetic security fixtures to comply. SQL tests and migration have not run; 26 local calculator tests passed.

## Equal label lane validation — 2026-12-07

- Owner approved equal output across lanes and divisibility validation (D-162). Local calculator and settings reject invalid presets without changing existing records; 26 focused tests, scoped lint, build and synthetic desktop/phone browser checks passed. A `NOT VALID` constraint migration was prepared locally but has not been applied or database-tested; it preserves existing rows but requires invalid rows to be corrected before any update. Production and legacy app unchanged.

## Label lane validation — 2026-12-07

- The owner confirmed lane counts must be whole numbers (D-161). The local calculator now rejects fractional lanes for the entire job with a clear message, and resumes after correction. All 23 focused tests, scoped lint, build and synthetic desktop/phone browser checks passed; the build retains its bundle-size warning. No hosted or legacy changes occurred.

## Label Calculator boundary checks — 2026-12-07

- Synthetic tests covered click-rounding boundaries, sequential lane clamping, fractional per-lane output and fractional lane input; 23 focused tests and scoped lint passed. A characterization test exposed that 100 labels on 1.5 lanes yields one result row needing 67 labels, so the draft can understate the requirement; no rule change was made. Fractional output from presets not evenly divisible by maximum lanes remains a production-rule question. No hosted or legacy changes occurred.

## Label preset lifecycle test — 2026-12-07

- A local component test using an in-memory synthetic backend verified changing setup clicks from 18 to 30, reloading the views, recalculation to 490 clicks, deactivation hiding the preset, and reactivation preserving the edited setting. All 18 focused calculator tests and scoped lint passed. The test did not exercise a hosted database, authentication or an actual browser reload; no hosted data changed.

## Fixed output per label lane — 2026-12-07

- The owner confirmed fixed per-lane output for every label product and clicks based on the largest occupied-lane requirement. Local Suite logic and regressions now use D-160, including one-lane, six-lane, unequal-lane and split-quantity cases; 17 calculator tests, scoped lint, build and synthetic desktop/phone browser checks passed. Legacy outputs remain historical evidence. No hosted data, production or legacy application was changed.

## Penta-Petit calculation — 2026-12-07

- The owner directed Suite to use Standard calculation for Penta-Petit and supplied the six-design example recorded in D-159. Existing preset records retain their stored types, but both types use the Standard calculation; legacy L-04 remains historical evidence and the legacy app is unchanged.

## Label Calculator regression checks — 2026-12-07

- Added mocked-interface tests for approved multi-design negative waste and failed preset-save feedback; 15 calculator tests and scoped lint passed. Synthetic headless Standard and Penta-Petit layout checks passed again at 320px, 390px and 1280px. Protected preset settings still have not been independently reviewed in an authenticated headless browser; no hosted or legacy changes occurred.

## Label Calculator layout review — 2026-12-07

- Scoped preset-form spacing and input styling to address inline fields. Synthetic headless calculator checks passed at 320px, 390px and 1280px in light/dark transitions for Standard and Penta-Petit examples; 13 calculator tests, scoped lint and build passed, with the existing bundle-size warning. The protected settings page was not checked in a real browser session. No hosted or legacy changes occurred.

## Label Calculator layout — 2026-12-07

- Scoped calculator form and results styling to separate controls and allow the table to scroll within the page on narrow screens. Headless local synthetic workflow passed at 390px and 1280px with expected calculation and no page overflow; 13 calculator tests, scoped lint and build passed. Build retained its existing large-bundle warning. No production, legacy app or hosted data was changed.

## Development owner recovery pack — 2026-12-07

- The owner reported printing, sealing and confirming the Development recovery pack. A read-only check verified that designated owner `dev.owner.47599414` is active, has one verified MFA factor and exactly one active recovery pack; no recovery secret was read.

## Development owner transfer — 2026-12-07

- With owner approval, fake Development designated-owner binding was transferred from inactive `fake.owner.be7151ae` to `dev.owner.47599414` after confirming an active profile, 14 permissions, a verified factor and an AAL2 session. A guarded transaction recorded the transfer audit; independent verification found the new binding and audit. No active recovery pack exists yet; owner must generate, print, seal and confirm one. Production and the legacy app were not changed.

## Development owner setup — 2026-12-07

- Owner approved creating a new fake-Development owner with the 14 current permissions, changing the inactive designated-owner binding only after MFA verification, and setting up a replacement recovery pack. Prepared a project-pinned private-password setup helper; Node syntax, focused lint and PowerShell parsing passed. Account creation, MFA, binding transfer and recovery pack remain pending the owner's private password entry. Production and the existing app were not changed.

## Label Calculator test account preparation — 2026-12-07

- Owner approved one temporary fake-Development account with only `calculator.label_presets_manage`, private password entry, and disablement after testing. Prepared local setup helpers and passed Node syntax, focused lint and PowerShell parsing; the owner must run the private password prompt. No account has been created by this preparation.

## Label Calculator Development security — 2026-12-04

- Owner approved the preset migration and rollback-only security test on fake Development. Migration applied; the synthetic authorization, MFA, validation, stale-edit, deactivation, audit and revoked-session script passed. Independent checks found zero presets, zero grants, zero synthetic users/sessions and no retained test audit events; anonymous function execution and direct authenticated table read were denied. Thirteen focused tests passed. No existing account was granted permission and no production or legacy app changes occurred.

## Label Calculator workflow updates — 2026-12-04

- Added preset search, a quick guide and Enter-key movement between design rows to the local draft. All 13 focused tests, scoped lint and build passed; Vite reported a large-bundle warning. Local development preview served on 127.0.0.1:5174. Shared preset migration and database authorization tests remain unapplied and unverified; no hosted or legacy application changes were made.

## Label Calculator verification — 2026-12-04

- Ten focused calculation and mocked-interface tests, focused lint, and build passed. Prepared `supabase/tests/database/label_calculator_presets.test.sql` as a synthetic rollback-only authorization and audit test; it has not been run, and the migration remains unapplied. Legacy product search, quick guide and Enter-key navigation remain parity gaps. No hosted database, legacy app or production change occurred.

## Label Calculator local work — 2026-12-04

- Owner approved empty initial presets, manual shared preset management and Standard/Penta-Petit types. Added local draft preset migration, protected settings and calculator routes. Seven focused tests, scoped lint and build pass; real database permission tests and full workflow parity remain outstanding. No migration was applied and no legacy app or production change was made.

## Label Calculator implementation in progress — 2026-12-04

- The owner approved zero starting products, manually created shared presets, protected management, deactivation and Standard or Penta-Petit types. A local calculation core and five synthetic regression tests were added; all five passed using Vitest's threads pool. This is not a complete calculator: shared storage, security, interface and end-to-end verification remain outstanding. No deployment or production change occurred.

## Label Calculator review — 2026-12-04

- Reviewed the pinned legacy source and approved L-01–L-05 examples; documented a review-only migration plan in `docs/LABEL-CALCULATOR-MIGRATION-PLAN.md`. Custom product settings are browser-local and the negative-waste baseline and Penta-Petit path require preservation. No implementation or deployment was performed.

## Production preparation — 2026-12-03

- The owner separately approved binding `test.owner.recovery.bc72776b` in isolated target `fobffznfdhijvjuoxmde`. Provider-backed synthetic break-glass recovery passed: pack consumption/replay denial, previous-session and recovery-only denial, weak password rejection, password and MFA replacement, invalid MFA denial, replacement pack confirmation and fresh named sign-in. Independent checks found one completed case, one active pack, one verified factor and 10 expected audit events. Fifteen backup tests and lint passed. The synthetic owner binding, accounts, key and evidence remain; prior backups are intact, two other projects are paused, and no cleanup or production release occurred. Regular owner-run backup and full operational recovery remain unverified; tasks 34/35 stay open.
- D-157 synthetic Auth round trip passed: fake source account `test.authrestore.034e891a` signed in and verified MFA, a new USB set `verification-a3a279b7-2336-400d-a40b-18f4b2bf321f` preserved prior sets, and the isolated `fobffznfdhijvjuoxmde` target transactionally restored its database and permissions plus matching Storage bytes. The original synthetic password and MFA factor worked after restore; six rollback security tests passed. Two labelled synthetic owner fixtures were created with verified MFA; the first process ended before binding. The second fixture is awaiting explicit binding approval; original target binding remains unchanged. No cleanup or production release occurred.
- Owner approved the synthetic authentication restore plan and confirmed pausing prior isolated project `ijkjtxgktpuumxoqhxaz`, creating a new fake target in PrintLab, and configuring the six reviewed functions and synthetic key. The prior isolated project was paused; `PrintLab Suite Auth Restore TEST ONLY` (`fobffznfdhijvjuoxmde`) was created and its initial baseline has zero application relations, users, Storage buckets/objects and Edge Functions. No cleanup or production release was authorized.
- Prepared a review-only synthetic Auth restore and owner recovery plan. It separates testing a restored MFA factor from live synthetic-owner recovery, identifies the need for an empty Supabase target and explicit approval for any owner-binding change, and preserves existing USB sets and the no-cleanup boundary. No recovery, deployment, account change or production release was performed by the planning work.
- Exercised the actual `finalizeBackup` and retained-set verification code on a copy of the permission-complete fake-Development USB backup in a separate labelled USB test directory. It passed and the existing retained set remained unchanged; no test artifacts were removed. This verifies finalization with real backup content, not a full owner-run regular-slot backup. Complete recovery and supported provider workflows remain open; tasks 34/35 stay unchecked.
- Continued isolated restore owner verification using the restored fake-data owner without changing its binding: `slice3r_owner_break_glass`, `provider_admin_recovery` and `provider_admin_retry` passed in rollback-only transactions. Afterward the owner binding hash was unchanged, the owner remained inactive, and counts remained 54 packs and 78 recovery cases. These database transition tests do not exercise live provider MFA/password recovery or the owner-led workflow; tasks 34/35 stay open. No cleanup or production release occurred.
- On the isolated restore project, a labelled non-owner was denied owner recovery actions at AAL1 and AAL2, and no pack details were disclosed. The first run failed because the test incorrectly expected HTTP 403 for AAL2 status; the endpoint correctly returned HTTP 200 with a null pack. Corrected test passed. Owner binding hash was unchanged; no non-owner packs or recovery cases were created. Two labelled synthetic test accounts remain as requested. Full valid-owner recovery and provider confirmation remain outstanding; tasks 34/35 stay open.
- Owner approved deployment of five owner-recovery functions and creation of a synthetic-only recovery source key in isolated test project `ijkjtxgktpuumxoqhxaz`. JWT settings match Development: three protected, two public-entry. Unauthenticated protected calls returned 401; invalid password recovery returned generic 400. Recovery start initially returned 503 with its source key absent; after the approved key was configured, malformed and synthetic nonexistent-owner requests returned generic 400. The owner binding hash remained unchanged; two synthetic attempt-window records and the key remain for separately approved cleanup. Full owner recovery remains unverified, and tasks 34/35 remain open.
- A rollback-only isolated-target test confirmed a labelled synthetic non-owner cannot start provider-administrator recovery or stage an owner break-glass pack; no recovery case was created, the temporary fixture was absent afterward and the owner-binding hash remained unchanged. Local MFA-proxy outage scenarios failed closed, repeated enrollment used distinct factor names, and four local webhook/recovery tests passed. No provider-backed owner recovery, email send, deployment or cleanup occurred. The five owner-recovery functions' Development JWT settings were reviewed for a possible separately approved endpoint test.
- Continued isolated-restore verification without deployment or cleanup: recovery-state, email-inventory-event and technical-incident SQL regressions passed in rolled-back transactions; MFA audit, recovery-unready login and protected step-up regressions also passed. Eight local fake-provider/recovery tests passed. A temporary synthetic owner-binding test did not run because the provider confirmation expired; the existing owner-binding hash remained unchanged and no synthetic fixture was retained. Owner/provider end-to-end recovery and real email remain unverified; tasks 34/35 stay open.
- D-156 isolated restore: paused reserved `PrintLab Suite` and created `PrintLab Suite Restore Rehearsal TEST ONLY` (`ijkjtxgktpuumxoqhxaz`). The separate version-2 USB verification set restored transactionally, including its permission snapshot; the same set's synthetic Storage bytes matched after upload. Five selected database counts matched the USB, permissions matched the snapshot, and six rollback-only security tests passed. With separate owner approval public signup was disabled and only `username-login` deployed; retained synthetic `test.restore.49c8f684` signed in and viewed a restored product in headless browser, with audit confirmed. Both USB sets still verify. No target cleanup or production release occurred. Regular retention-path backup, remaining Edge Functions/integrations and complete owner recovery/acceptance remain unverified; tasks 34/35 stay open.
- Owner approved D-156: the quarantined reserved project was paused, and `PrintLab Suite Restore Rehearsal TEST ONLY` (`ijkjtxgktpuumxoqhxaz`) was created in PrintLab. Its initial read-only baseline had zero public relations, Auth users, Storage buckets/objects and deployed Edge Functions. The version-2 USB verification set and previous retained set reverified. No cleanup or production release was performed.
- The owner approved temporarily pausing the quarantined reserved project and creating a separate fake-data restore target. The Supabase creation tool requires explicit organization confirmation, requested before pausing. The new USB set's own permissions snapshot was verified in a rollback-only target transaction with four security tests passing. No project pause, creation, cleanup or production release has yet occurred.
- Created separate fake-Development USB verification set `verification-19f48e0d-dbe0-40bd-a352-3760183417b9` without retention cleanup. Its version-2 manifest and hashes verified, it captured 237 application permission objects and one bucket/object, and its labelled Storage file matched. The prior retained set still verifies. Fifteen backup tests and lint passed. Both available hosted projects already contain data and no branches exist; a clean hosted target was not available. Organization plan is Free; no target pause, creation, cleanup or production release was performed. Full restore and tasks 34/35 remain open.
- Added version-2 backup manifests requiring a hashed application permissions snapshot and a draft restore step that reapplies object grants and checks object, schema and default grants, failing closed for unsupported owners/grantees/column grants. A live fake-Development snapshot and rollback-only target test corrected an injected anonymous grant and passed four security regressions; an injected schema-grant mismatch failed as intended and rolled back. Fifteen synthetic backup tests and lint passed. No new complete version-2 backup or clean-target restore was run; prior sets and rehearsal artifacts remain, and tasks 34/35 stay open.
- Owner-authorized rehearsal ACL repair revoked 721 extra direct grants transactionally after source/target snapshot checks. Four affected security tests passed both before commit within savepoints and after commit; session-isolation and immutable-history tests also passed. All 1,057 object grants in `public`/`app_private` matched current Development after repair; neither had explicit column grants. No rehearsal cleanup or production release occurred. The backup/restore procedure is not yet fixed to preserve ACLs on a future restore; tasks 34/35 stay open.
- Restore security regression: protected user/product mutation denial passed, while technical-event, email-outbox and notification-recipient direct-access checks failed in rollback-only target tests. Across 132 matching public relations/functions, target anonymous access was broader on 132 and authenticated access broader on 55 than current Development. Target `claim_email_outbox` was executable by anon/authenticated; `technical_events` had broader direct grants with RLS enabled. Checked temporary users were absent after rollback. No ACL fix, cleanup or production release was performed; target remains quarantined and tasks 34/35 remain open.
- Owner-approved rehearsal disabled public signup and deployed only `username-login` to the quarantined reserved project. A headless local app signed in with retained synthetic account `test.restore.ee12232d` and displayed a restored synthetic substrate product; its successful sign-in audit was confirmed. Function and active test account remain as requested. The mixed snapshots and remaining protected/integration workflows prevent full restore acceptance; tasks 34 and 35 remain open.
- The owner approved disabling public signup, deploying only `username-login` and testing the restored app with a labelled synthetic account in the quarantined target. No cleanup or production release is authorized.
- The restored rehearsal target has no deployed Edge Functions; the app's named sign-in requires `username-login`. Read-only target Auth settings show public signup enabled and anonymous sign-in disabled. The source Development function is active with gateway JWT verification disabled. A narrow rehearsal plan to disable signup, deploy that one function and test with a labelled synthetic account awaits separate authorization; no setting or function was changed by these checks.
- Owner-approved D-155 synthetic restore committed to the reserved project after two transactional failures at empty provider-owned `storage.buckets_vectors`; both documented vector tables were empty and omitted only in memory. Selected backup/target counts matched: 98 Auth users, 14 products, 74 movements, 98 profiles and 819 audit events. The separate labelled Storage fixture was uploaded and downloaded byte-for-byte. The target now contains fake rehearsal data and stays quarantined; cleanup and release remain unapproved. App recovery, a consistent database-plus-Storage snapshot and full restore acceptance remain unverified, so tasks 34 and 35 remain open.
- The owner approved restoring the fake Development USB database backup and separate synthetic Storage fixture to the reserved project for a quarantined rehearsal (D-155). Cleanup and production release remain separately gated. Initial read-only baseline showed zero app relations/functions, Auth users/sessions/factors and Storage buckets/objects; the USB backup and separate fixture passed re-verification.
- Created a clearly labelled synthetic private Storage bucket and file in fake Development, exported Storage to a separate USB staging fixture and verified the exported bytes. The existing verified database backup was preserved; it predates the fixture, so the two are separate evidence and not a single point-in-time full backup. Production restore and cleanup remain unapproved and unperformed; task 34 stays open.
- The second owner-entered backup failed during roles export. All three fake-Development exports succeeded with CLI temporary access; the runner now uses that access instead of the entered database password. A complete USB backup then passed runner and independent destination hash checks; its Storage inventory matched Development's zero buckets/objects and the data dump includes the Auth users table. Thirteen tests and lint passed. No nonempty Storage or isolated restore has been verified; failed and diagnostic staging files remain, and task 34 stays open.
- The first owner-run fake-Development USB backup failed at the roles export. Diagnostics identified that CLI 3.2.0 generated `--quote-all-identifier`, rejected by PostgreSQL 17; the hash-verified template is now narrowly corrected to `--quote-all-identifiers`. Thirteen backup tests and lint passed, and a labelled fake-Development roles diagnostic succeeded on the USB. Failed staging and diagnostic files remain; the complete backup has not yet been rerun or verified.
- Connected the reviewed CLI templates to a portable PostgreSQL/Git Bash export path. Thirteen synthetic tests passed, including actual pipeline failure against an unreachable synthetic database; lint passed. The connected D: USB has no label, so no complete backup has been run pending owner identification and designation. Production was not changed.
- Added a standalone CLI dry-run template validator for the prospective Docker-free backup. It pins the three reviewed CLI 3.2.0 templates, separates connection values in memory and rejects changes or unsafe values. Ten synthetic backup tests and lint passed; fake-Development roles/schema/data dry-run templates were accepted without displaying credentials. It is not connected to the backup runner and no export or restore occurred.
- Read-only reserved-project baseline: active; zero public relations/functions, Auth users/sessions/MFA factors, Storage buckets/objects and deployed Edge Functions; migration-history table absent. No additional non-provider schema relations found. Settings, secret metadata, schedules and integrations were not fully checked. Git Bash awk/sed and portable PostgreSQL 17 are present; applying the CLI dry-run filters locally is an unverified Docker-free candidate. No production changes were made.
- At the owner's request, prepared a review-only plan for temporarily restoring fake Development data into the reserved project, verifying provider-wide cleanup and separately approving the eventual release. The project's baseline, exact cleanup operations and a Docker-free complete export remain unverified; no restore or cleanup is authorized by the plan.
- The backup runner now passes the checked project reference explicitly to the current Supabase CLI; a credential-suppressed fake-Development dry run and seven component tests and lint passed. CLI dry runs show provider-specific schema/role filtering, so the portable tools alone are not verified as equivalent. Project inventory showed only fake Development and the reserved production project; neither is an isolated restore target. No backup or restore ran.
- The owner explicitly approved unencrypted backup files on a normal USB after being told that complete backups include account/authentication data (D-154). The draft drive check no longer requires BitLocker; seven component tests, lint, PowerShell syntax and a wrong-identity drive check passed. Complete export and restore verification remain outstanding.
- The owner wants real operational use soon, prefers GitHub Pages to the Vercel trial, and requested an ordinary USB. A complete backup includes authentication data; the unencrypted-backup implications and revised recovery/hosting decisions need confirmation before changing safeguards. A preparation checklist was added; no production deployment or real-data import occurred.

## Task 36 partial checks — 2026-12-02

- A live fake-Development anonymous-sign-in request was rejected with `anonymous_provider_disabled`, returning no identity or session; the dedicated script passed syntax and lint checks. No settings or accounts were changed. Production and acceptance configuration remain unverified.
- The read-only Development Auth settings endpoint reported anonymous sign-in disabled and public signup disabled. No anonymous sign-in attempt or account/configuration change was made; eventual acceptance/production configuration still requires verification.
- With explicit owner approval, fake-data Development Auth `disable_signup` was set to true and confirmed after propagation. A synthetic public signup was denied; an MFA-verified synthetic manager created an account through the owner-controlled function, and that account signed in. Both runs' four accounts were independently verified inactive/banned with no permissions, factors or sessions; two creation audits remain. Production was not changed.
- Fake-data Development's public Auth settings report `disable_signup=false` with email enabled, contrary to D-014 and local `auth.enable_signup=false`. A rollback test showed an Auth identity without a Suite profile was denied the selected inventory and protected operations; this does not excuse public registration. No signup request or provider configuration change was made. Owner approval is required before changing hosted configuration.
- Owner confirmed there is currently no approved phone-accessible HTTPS staging address and no configured fake-data test-email sender/recipient. Camera and real-email acceptance remain unavailable until those are arranged.
- A read-only recursive field-name check found no sensitive-name matches in `safe_metadata` for 812 Development audit records or `safe_context` for four technical records. It returned counts only and did not inspect values, other columns or provider logs; it is not proof of secret-free logging.
- Read-only Development configuration check: `inventory.history_export` is protected; the bound Development owner profile is inactive without that permission, and no other active Development profile holds it. The temporary-account browser verification remains valid, but owner-led Development export needs separately authorized setup. No account or permission was changed.
- The history CSV rollback regression now also checks that a revoked AAL2 session cannot export and does not create a successful export audit event. It passed in fake-data Development, with synthetic profiles, revocation and audit entries absent after rollback.
- Reviewed previously passed authorized-path SQL coverage: `slice3_access` covers synthetic manager reads and lifecycle actions; the substrate and coating product regressions cover authorized create/edit/archive and selected stale/fixed-specification denials. This is a coverage review, not a new run or complete authorized-path audit.
- A read-only installed-source pattern check found the expected permission or current-session guard reference in each of the 15 advisor-flagged public security-definer functions. It is not proof of control flow or a complete security audit.
- Mapped all 15 current authenticated security-definer advisor findings to named calls in the previously passed protected-mutation and session-isolation SQL regressions. This is coverage evidence for selected cases, not a complete security audit or a new test run.
- A rollback-only Development history check confirmed anonymous SELECT and authenticated UPDATE/DELETE grants were absent, and the immutable-evidence trigger rejected direct updates and deletes of a synthetic movement. The test product and movement were absent after rollback.
- A rollback-only Development test passed session isolation, denial of management reads without permission/MFA, cross-user revocation denial and access loss after own-session revocation. Synthetic fixtures were absent after rollback; real-provider and complete security acceptance remain open.
- A rollback-only Development test confirmed eight protected product/user mutations deny both AAL1 users with the relevant permissions and AAL2 users without those permissions. Fixture profiles, Auth users and sessions were absent afterward; full security and owner acceptance remain open.
- Read-only Development security-advisor metadata review found 15 authenticated public security-definer functions, none executable by anonymous users; each had an empty search path and a guard-related source reference. The MFA evidence table has forced RLS, no policy and no direct SELECT grants for the checked roles. This is not a complete authorization audit; D-128's local password screen is not provider breach-feed protection.
- Three additional Development recovery-state regressions passed in separate rolled-back transactions with a temporary synthetic owner binding: owner break-glass, provider-administrator recovery and retry. The original owner binding was unchanged and the synthetic profile was absent afterward. These were database-only checks, not a provider or real-owner rehearsal.
- An authenticated headless Development CSV download passed using a dedicated temporary MFA account, a labelled synthetic product and product/category/type filters. Its single retained audit event matched the actor, filters and export identifier. Five test accounts from the attempts were verified inactive, banned and stripped of permissions, factors and sessions.
- Owner approved the protected audited inventory-history CSV export and Development migration. The gated page, migration and synthetic rollback SQL authorization/filter/audit checks passed; fixture cleanup verified. The 103 local application tests, lint and build pass. Authenticated browser download and broader security/advisor review remain open; task 36 is still open.
- Acceptance review found that required D-062/D-099 protected and audited CSV export of Suite inventory movement history appears unimplemented: the history page has no export action, and a read-only Development catalog check found no matching function or use of `inventory.history_export`. The legacy archive download is separate. This is an open task 36 acceptance gap; no behavior was changed.
- Local headless scanner-input acceptance passed invalid-code rejection and explicit synthetic QR Receive/Pick review and confirmation with intercepted responses. No camera, physical scanner or live stock was tested.
- Local headless Edge shell checks passed English/Danish switching, skip-link focus, sign-in labels and overflow at 390×844 and 1280×720 with external requests blocked. Six targeted dashboard tests passed date/urgency, stale handling and simulated 60-second refresh; real devices and live timing remain open.
- Seven more rollback-only Development tests passed for foundation schema, RLS/trusted operations, named access, MFA audit/unready login, password reset and recovery state. Two old tests were corrected to target their two seed products; the RLS test now checks the current protected technical-event reader. Designated-owner recovery tests were not run against the existing binding.
- Fresh Development concurrency testing passed duplicate Receive/Pick/correction, last-roll Pick, stale corrections and duplicate/stale stock counts. Seven synthetic movements remain; the temporary actor is inactive, banned and has zero permissions, factors or sessions. Six further import, QR, access and email SQL regressions passed in rolled-back transactions; the owner binding was unchanged.
- Additional checks passed: mocked protected challenge at phone/desktop sizes, simulated MFA outage failures, nine fake-email tests, and 17 rollback-only Development database tests covering named access, inventory, offline, QR, catalogue, history, dashboard, technical alerts, orders, recipients and outbox. No email was sent; real device/provider, concurrency, backup/restore and owner acceptance remain open.
- Owner authorized backup-independent acceptance work while tasks 34 and 35 are deferred. Vitest accidentally discovered Node-only backup tests; scoped exclusion restored the 101-test application run. Lint and build pass, with a large-bundle warning.
- Synthetic headless Edge offline, dashboard, import, legacy archive and QR rehearsal checks passed using intercepted provider responses; generated offline shell and seven backup unit checks passed. Real-device, live-provider, restore and owner acceptance remain open. See `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`; task 36 remains unchecked.

## Task 34 investigation — 2026-12-02

- On 2026-12-03 the seven backup component tests passed with Node test isolation disabled, and backup script lint passed. The portable PostgreSQL 17.12 dump tools still run; their complete Supabase export equivalence remains unverified. The connected D: volume reports removable and healthy, but Windows denied BitLocker access even outside the sandbox, so the runner cannot verify encryption; no backup was performed. Task 34 remains open.
- The owner requested deferring task 34 until near the end. Task 35 and any acceptance or go-live work depending on backup/restore remain gated until tasks 34 and 35 pass.
- A checksum-verified EDB PostgreSQL 17.12 portable client starts without installation, matching fake-data Development's PostgreSQL 17 major version. Supabase CLI dry runs show provider-specific filtering; a portable export has not been proven equivalent or used for a real backup.
- A labelled synthetic USB set passed file verification, failed-backup preservation and replacement, and its temporary fixture was removed. Windows denied the BitLocker status query without administrator rights; the existing runner correctly remains blocked rather than bypassing its encryption check. Task 34 stays open.
- The owner chose D-153: the fifth week updates the fourth monthly slot. A draft runner and guide now combine the export, drive and manifest components with verification-first retention; seven synthetic tests and lint passed. No encrypted USB or real Development export has been tested, and the runner is not approved for real data.
- Draft backup components enumerate and export Storage objects, hash and verify complete-file manifests, and check a BitLocker-protected removable drive; they are not yet a complete backup tool. Three synthetic tests pass. A five-week retention decision and USB verification remain outstanding.
- Task 34 remains open. Approved D-112–D-119 require database/authentication and Storage coverage, a verified encrypted removable drive, safe retention, and a separate restore rehearsal.
- No removable drive was visible during the initial check. The installed Supabase CLI help runs in the sandbox with `SUPABASE_TELEMETRY_DISABLED=1`; no backup tool or backup set has been created or verified.

## Task 33 verified — 2026-12-02

- Added the owner-facing import and cutover guide, checked its controls and prerequisites against the current implementation, and passed all 101 application tests.
- The real Papirlager export procedure and operational rollback details remain to be agreed; backup, restore, physical printing, and phone scanning remain separate readiness work.

## Task 32 verified — 2026-12-02

- D-074 requires physical printing and test-scanning before activation, plus protected rollback copies of old QR mappings and label artifacts.
- The owner approved D-152. Staged QR pairs, protected legacy mappings/artifacts, synthetic rehearsal, and separately confirmed owner activation are implemented; imported products cannot bypass staging. Development rollback tests and an authenticated synthetic headless rehearsal passed, and test codes remained inactive. The activation and subsequent replacement were tested only in rolled-back transactions.
- A labelled synthetic import, opening movement, staged pair, rollback artifact and rehearsal remain in Development. The original owner binding was restored and both temporary accounts were disabled and stripped of access. No real cutover, physical printing or phone scan has been performed; physical checks remain for task 36.

## Task 31 verified — 2026-12-01

- No reliable owner-supplied structured history export is available in the repository. D-073 permits a dated protected CSV archive fallback; local owner/MFA-gated archive upload, read-only download, audited access, and migration/tests are prepared without stock changes.
- The migration, rollback-only database security/immutability/audit checks, and authenticated headless upload and exact-byte download passed in fake-data Development. One labelled synthetic archive remains; the original owner binding was restored and the temporary account disabled and stripped of access. No legacy system was accessed.

## Task 30 verified — 2026-12-01

- D-150 approves designated-owner MFA-only protected database retention of the original file and reconciliation evidence, plus recorded pre-live reversal only without dependent activity.
- The owner approved D-151 grouping matching substrate constructions into separate length groups; conflicting details, duplicate lengths and possible existing products remain flagged. Local synthetic tests pass.
- The approved import migrations are applied to fake-data Development. Rollback-only SQL tests passed approval, retained original, retry, grouping, dependent-order denial and withdrawal; the owner binding was unchanged. A renamed existing-construction duplication defect was caught and fixed with a second migration.
- Local checks and an authenticated headless Development approval, evidence view and withdrawal passed. A held-lock test confirmed competing order and withdrawal requests overlap and produce one successful operation with a consistent result; two earlier overlap attempts did not pass the test's overlap or timing assertions.
- The original owner binding and timestamp were restored and verified. Four temporary test accounts are disabled and banned with no permissions, sessions or factors. Four labelled synthetic imports remain; a later check found one race fixture still active without withdrawal, correcting the earlier statement that all four had been withdrawn.

## Task 29 verified — 2026-12-01

- D-149 approves owner-only MFA-protected CSV mapping and an in-memory preview; protected retention and import approval remain task 30.
- Local synthetic validation and mocked headless preview passed. The owner-access migration and rollback-only security regression passed in fake-data Development; the original owner binding and binding time were verified unchanged, and synthetic test profiles were rolled back.

## Task 28 in progress — 2026-12-01

- Prepared a protected, audited technical-event view and sanitized export; the local migration removes unaudited direct application reads. Local application checks pass, but the migration and its rollback tests are not yet deployed or verified.
- D-120/D-124 require configurable technical-alert recipients but do not specify which permission manages them or how they relate to inventory recipients. Alert routing remains blocked on owner approval; task 28 remains unchecked.

## Task 27 verified — 2026-12-01

- Prepared a priority dashboard with Copenhagen-time delivery states, visible refresh/staleness, shortcuts, recent activity and protected receipt-variance review. Its server snapshot omits supplier notes and does not treat unrecorded stock as zero.
- The approved dashboard migration, rollback security/stock regressions and headless Development dashboard and protected variance review passed. An existing labelled synthetic receipt was reviewed without changing stock; the temporary account was disabled and stripped of permissions, sessions and factors.
- All 84 application tests, lint, build and synthetic headless dashboard/offline regressions pass; the existing build-size warning remains.

## Task 26 verified — 2026-12-01

- The owner approved D-147: retain uncertain sends for protected review and require explicit approval before resending. Local work includes a replaceable provider, fake delivery tests, event queueing, webhook validation and review controls.
- The approved outbox migrations were installed in fake-data Development. Rollback database tests, fake-provider unit/integration tests, 78 application tests, lint and build pass; a same-second webhook ordering defect was fixed. No real email was sent.
- The approved Development database-to-fake-provider and authenticated synthetic webhook check passed. One labelled outbox entry, its immutable start/completion attempt evidence and a delivery event remain; no real email was sent. The Brevo worker, webhook and scheduler still require separately approved configuration and deployment.

## Task 25 verified — 2026-12-01

- Prepared protected recipient administration with four independent event subscriptions, version checks, retry identifiers, removal and sanitized audit evidence. Email delivery remains task 26.
- The approved migration, rollback-only permission/MFA/revocation/audit tests and headless Development recipient workflow passed. A disabled synthetic recipient remains; the temporary account was disabled, banned and stripped of permissions, sessions and MFA factors.
- All 68 application tests, lint and build pass; the existing build-size warning remains. No email was sent.

## Task 24 verified — 2026-12-01

- Prepared substrate order creation, edits, delivery statuses, retained order history and protected cancellation/remainder closure. Existing receipt transactions update the order history; stock does not change when an order is registered.
- The approved migration was installed in fake-data Development. Rollback database checks and a headless browser create, partial receipt and remainder closure passed; one labelled synthetic order and receipt remain. Both temporary accounts are disabled and banned, with no permissions, sessions or factors.
- All 67 application tests, lint and build pass; the existing build-size warning remains. No real email was sent.

## Task 23 review — 2026-11-30

- The owner approved D-146: session-matched synchronization, retained conflicts, and a separate MFA-protected permission for audited cancellation. Browser-stored session metadata is not tamper-proof evidence.
- Migration installed in fake-data Development. Rollback-only synthetic SQL tests passed duplicate Pick/Receive, changed orders, QR, revoked sessions, permission/MFA and cancellation checks; no synthetic users or movements remain from those tests.
- Local mocked-browser reconnect, retry, conflict, sign-out and restart checks passed. A real headless browser signed in to fake-data Development, captured and synchronized one labelled receipt exactly once; the temporary accounts were disabled, banned and stripped of permissions, sessions and factors. Task 23 is verified.

## Task 22 verified locally — 2026-11-30

- The owner approved D-145: unencrypted browser-local snapshots and pending movement storage, scoped to the last verified named session, with remote reauthorization on reconnection. IndexedDB retains queued entries across browser restart; synchronization and conflict review remain task 23.
- The blank offline reload was reproduced in headless Edge and traced to Vary: Origin cache matching; exact static-asset matches now ignore Vary. The owner requested no computer use. Local headless tests with mocked named-session/backend responses passed offline shell reload, substrate Receive/Pick, coating QR Pick and IndexedDB persistence across a full browser restart; real Development authentication and phone camera were not part of that test.
- All 64 application tests, lint, build, and generated-worker checks pass. The existing build-size warning remains. No real data or live stock was changed by offline testing.

## Task 21 verified — 2026-11-30

- The owner requested task 20 be checked with its phone-camera test deferred to task 36. Task 21 remains unchecked pending simultaneous transaction evidence.
- On the approved labelled synthetic product, sequential duplicate Receive and final-roll Pick checks produced one movement each and no negative stock. A deliberate overlap assertion showed the database connector serialized those requests, so this is not concurrency proof.
- The owner approved temporary fake accounts and the stale-conflict migration for Development. Five synthetic accounts were verified inactive, banned, and without permissions, factors or sessions. Clearly labelled synthetic movements and counts remain in Development.
- The installed migration changes deliberate stale-stock errors from SQLSTATE 40001 to P0001, avoiding API retry timeouts; correction and count screens recognize the conflict. Simultaneous duplicate Receive, Pick and correction, last-roll Pick, stale correction, and duplicate and stale count checks passed, as did installed rollback database regressions, 61 application tests, lint and build. The existing build-size warning remains.

## Task 20 completed with phone check deferred — 2026-11-26

- Added a local camera/scanner entry point that resolves material QR codes and opens the existing Receive/Pick review forms; a local migration rechecks the code atomically with movement confirmation and replacement.
- With owner approval the migration is installed in fake-data Development, and its rollback-only database regression passed. A signed-in browser used scanner input to confirm a labelled synthetic receipt (0 → 1, +4,000 m) and pick (1 → 0, −4,000 m); both movements remain in Development.
- All 60 application tests, lint and build passed using a single test worker, with the existing bundle-size warning. Actual camera decoding and phone validation remain unverified; the owner explicitly requested task 20 be checked and that the phone test be deferred to the real testing phase (task 36).

## Task 19 verified — 2026-11-26

- The owner approved D-144 versioned opaque QR identities and atomic audited replacement. Protected QR pair generation/replacement, active-code resolution, labelled PNG output, print/PDF layout and image-based test scanning are implemented; camera and stock movement remain task 20.
- All 59 application tests, lint and build pass; the bundle-size warning remains. Development database regression passed, and the approved synthetic product's pair was generated, replaced, tested in the browser and audited; one-page print preview passed. The migration and tester permission are applied in fake-data Development only. Physical printing and saving a PDF were not tested.

## Task 18 in progress — 2026-11-26

- Protected physical count records selected substrate groups and coating containers, reviewed expected/actual values, count session and movement references; matching counts create no movement. Confirmation is atomic, rejects stale stock, and requires `inventory.correct` with MFA. The migration is installed in fake-data Development with owner approval.
- All 58 application tests, lint and build pass; the existing bundle-size warning remains. Installed rollback-only SQL checks passed changed/unchanged counts, retry, AAL1 and anonymous denial, negative quantities and stale stock. An MFA-authenticated browser count retained two labelled rows, changed substrate 5 → 3 with −8,000 m, and left coating 4 → 4 without a movement. Synthetic count evidence remains in Development; phone and concurrency checks remain outstanding.

## Task 17 in progress — 2026-11-26

- Protected correction adds an MFA/`inventory.correct`-gated screen and trusted atomic correction RPC with stale-count checks, reasons, immutable movement evidence and duplicate retry protection. With owner approval, the migration is installed in fake-data Development and the dedicated synthetic inventory tester was granted correction permission.
- All 57 application tests, lint and build pass, with the existing bundle-size warning. Installed rollback-only SQL checks passed substrate and coating corrections, anonymous/permission/AAL1/revoked-session denial, missing Other note, negative counts, stale counts and retry. An MFA-authenticated browser corrected labelled synthetic stock 2 → 3 and history showed +3,000 m, actor, reason and labelled note. The fake test account and its correction permission remain active; production was not changed. Phone and real coating browser flows were not independently tested.

## Task 16 in progress — 2026-11-26

- Online Pick adds one-item substrate/coating confirmation, length selection and a session-checked atomic RPC with duplicate protection. Following approval the migration is installed in fake-data Development. Rollback-only database checks covered substrate and coating, retry/conflict, empty stock, anonymous denial and revoked session; all 56 application tests, lint and build passed (existing bundle-size warning).
- A signed-in Development browser selected and picked a synthetic 4,000 m roll; stock changed from one to zero and history showed −4,000 m and its actor, while the 3,000 m group stayed unchanged. The clearly labelled synthetic product and immutable movement remain in Development. Concurrency proof remains task 21; real coating browser and phone workflows were not independently checked.

## Task 15 in progress — 2026-11-24

- The owner approved the minimum order data and receipt linkage ahead of task 24 under D-143. A local migration and Receive draft now cover substrate and coating receipts, order snapshots, actual quantities and lengths, idempotent retry, and live-session checks.
- Rollback-only Development database checks passed for a partial length variance, duplicate/conflicting operations, coating receipt, missing coating balance, direct-write/anonymous denial and revoked session. All 55 application tests, lint and build pass; the existing bundle-size warning remains. Following approval, `online_receive` is installed in Development and a labelled synthetic order and dedicated fake account were created. A signed-in browser received 11 of 12 containers, showed the variance, and verified stock 15 → 26, 55 kg, actor and order snapshot in history and the database. Concurrency proof remains task 21. The fake account remains active and must be disabled after testing.

## Task 14 in progress — 2026-11-24

- Added local stock totals, threshold indicators, paginated history and the D-142 actor-name lookup. The function passed a rollback-only fake-data Development database test, including session and access denial checks.
- With owner approval, applied actor-name migration `20261124064953` to fake-data Development and reran the installed rollback-only access regression successfully. After explicit approval of permanent retention, created 22 clearly labelled synthetic movements for a separate test product; these immutable records remain in Development.
- The signed-in local browser showed the 5-roll substrate total of 20,000 m / 6,600 m², 15 containers / 75 kg, and the history empty state. Production was not changed.
- Task 14 passed: the populated Development browser showed actor names, 20/2 pagination, product/category/type/reason/date filtering and Danish text; 54 application tests, lint and build passed. The build retains its bundle-size warning. Phone layout was not independently checked.

## Task 13 — roll-length groups and package quantities — 2026-11-24

- The existing Slice 2 stock tables now feed read-only inventory cards: substrate length groups retain separate full-roll counts and coating/adhesive products show recorded full-container counts. Missing container records show `Not recorded`, not an invented zero; products without roll groups are labelled accordingly. Receive, correction, physical count and import remain the only future stock-changing workflows.
- All 51 application tests passed with the single-worker thread pool; lint and build passed, retaining the existing bundle-size warning. A signed-in local browser using fake Development data showed 5 rolls × 4,000 m, 15 full containers and a product with no recorded group. No database migration or deployment was needed; no commit or push was made.

## Development catalogue test account setup — 2026-11-23

- At the owner's request, prepared `scripts/setup-development-test-account.ps1` and its Node helper to create the non-owner `dev.catalogue` account in fake-data Development only. The owner enters a password privately; the helper uses the D-128 screen and grants only `inventory.products_manage`, leaving the designated owner binding unchanged.
- Syntax, password rejection, lint and read-only Development administrator preflight passed. Actual interactive account creation, MFA enrollment and browser sign-in have not yet been exercised. Partial provisioning is disabled and banned on failure; no password or provider key is printed or stored in Git.

## Catalogue migrations applied to Development — 2026-11-23

- With explicit owner approval, applied `substrate_product_records` as hosted migration `20261123121353` and `coating_adhesive_product_records` as `20261123121400` to the fake-data Development project. Both installed rollback-only database regressions passed. Production was not touched.
- Restarted the local Vite server on port 5173 and confirmed the sign-in screen and catalogue navigation load. Authenticated product creation was not exercised in this step; use fake Development data only.

## Task 12 local verification — 2026-11-23

- Added bilingual searchable coating/adhesive records and protected settings with a fixed kilograms-per-container value, location, threshold, archive/restore, permission checks, optimistic versions and audit events. Stock quantities remain task 13.
- The fake-data Development migration and database regression passed in a rollback-only transaction, including AAL1 denial, create/update, stale version, fixed weight and archive/audit checks. All 51 application tests, lint and build passed; the build retains its bundle-size warning. A local browser checked catalogue navigation and unauthenticated settings denial; authenticated and mobile browser flows remain unverified. No migration was deployed or committed.

## Task 11 verification — 2026-11-23

- The rollback-only fake-data Development regression passed after adding the ordinary-session context to its fixture. It covers AAL1 denial, direct-write denial, create/update, stale versions, fixed-width protection, archive and audit evidence. The transaction rolled back; no migration was deployed.
- The substrate catalogue supports search and fixed-width editing protection. Focused tests, lint and build passed after the final changes; the earlier full suite passed 50 tests. The build retains its bundle-size warning. Task 11 is complete locally; task 12 is next and production remains separately gated.

## Task 11 local implementation blocked at database execution — 2026-11-23

- The local Slice 4 substrate catalogue now has bilingual responsive read-only product cards plus MFA/`inventory.products_manage`-protected create, edit, archive, and restore settings. The provider-neutral adapter shares the existing Supabase browser client; trusted RPCs validate required master fields, enforce optimistic versions, and append security audit evidence. Roll-length groups, stock, movements, QR, and Lak & Lim remain outside task 11.
- All 50 application tests pass with the Windows-safe one-worker thread pool; lint and build pass with the existing bundle-size warning. Desktop and 390×844 browser checks passed in English/Danish and dark mode, denied unauthenticated settings access correctly, and produced no fresh console warnings/errors after the shared-client correction.
- Task 11 remains unchecked. Docker and `psql` are unavailable locally, and the rollback-only fake-data Development migration/regression call was rejected before execution because the workspace owner’s spend cap prevented automatic approval review. No migration was applied, Production was untouched, and no commit or push occurred.

## Task 10 completed under D-141 — 2026-11-20

- The owner removed the unsigned onsite workstation requirement. D-141 requires a named Suite account for ordinary operational work on every device/network, with password-only ordinary sign-in and protected-action MFA under D-140; shared named accounts remain acceptable.
- The provider-neutral policy and session contract no longer allow unsigned workstation principals. Development's existing backend has no anonymous privileges on its 25 public tables or public RPCs. A rollback-only anonymous-denial SQL check and a real fake-user password/AAL1/step-up/AAL2 check passed; the fixture was inactive, banned and clear of permissions, factors and sessions afterward.
- Local tests, lint and build passed; the build retains its bundle-size warning. Public shell and recovery pages remain available without granting operational access. No new hosted deployment, commit or push was performed; Production release remains separately approved.

## D-140 Development step-up verification — 2026-11-20

- The owner changed the named access rule: username and password suffice for ordinary sign-in and work anywhere; protected actions retain the exact permission and authenticator requirement. The separate unsigned onsite-workstation requirement has not been withdrawn and remains pending trusted recognition.
- With explicit approval, Development migration `20261120120017 protected_action_step_up` and `username-login` v8 now provide password-only ordinary access and enforce permission plus AAL2 for protected operations. The two existing protected routes prompt for an authenticator.
- A real Development browser completed password-only sign-in, TOTP enrollment and protected administration; direct provider tests confirmed AAL1 ordinary access, AAL1 protected denial, and AAL2 protected permission. One combined test initially failed because it tried enrolling a second factor at AAL1; removing the first fake factor between checks resolved the fixture issue. One- and two-factor MFA recovery, break-glass, and installed access/recovery SQL regressions passed. All six recent fake profiles and the reused fake owner were verified inactive, banned, without permissions, factors or provider sessions.
- Local checks passed 54 application tests, lint, build, and the mocked phone/desktop challenge check; the build retains its bundle-size warning. Development health is clear and existing security advisor notices remain. Production was not changed, and no commit or push was performed. Task 10 remains unchecked pending the separate unsigned onsite-workstation recognition decision and IT feasibility evidence.

## Task 10 interim MFA safeguard — 2026-11-20

- The owner approved a Development-only fix while workstation recognition remains pending an IT feasibility check. Hosted migration `20261120111421 require_mfa_without_trusted_workstation` requires AAL2 for ordinary named-session data and permission checks, including old onsite-labelled sessions; `username-login` v7 treats both caller-supplied location values as unverified remote. Recovery-specific paths remain separate.
- Local lint, build and 48 application tests passed. Development fake-user tests passed forged onsite login, AAL1 denial, MFA enrollment and AAL2 access; installed access, RLS, password-reset, MFA-recovery, recovery-state and break-glass SQL regressions passed. Real fake-user one- and two-factor MFA recovery and fake-owner break-glass passed. Synthetic identities were verified inactive and banned without permissions, factors or provider sessions. One old SQL test initially failed because the shared fake-data project retained extra profiles; scoping its user count to its own fixtures fixed it.
- Task 10 remains unchecked: trusted company-workstation and onsite-network recognition still needs IT feasibility evidence, approved architecture, implementation, and end-to-end access tests. The temporary MFA-for-all-named rule is intentionally conservative and must not be represented as completed shared-workstation access. Production remains separately gated; no commit or push was performed.

## Task 9 Development recovery and rehearsal — 2026-11-20

- Task 9 is complete in fake-data Development. Owner-approved hosted migrations `20261120072635 provider_admin_recovery_development` and `20261120073221 provider_admin_recovery_retry_development` provide a database-administrator-only deny-first start and exact-case atomic retry, with recovery-only password/TOTP and replacement-pack gates. Cleanup failure records a Critical event; simulated logging failure still leaves access denied.
- Following owner approval, hosted `20261120073649 invalidate_compromised_owner_pack` immediately invalidates old active and pending packs, and `20261120074720 serialize_owner_pack_recovery` serializes replacement with recovery start. Fake-owner checks passed old-key and stale-pending denial, interactive administrator start and simulated-failure retry, concurrent retry and completion, recovery gates and fresh sign-in. Desktop/phone browser checks and owner-screen keyboard focus passed. The fake owner ended inactive and banned, with no permissions, factors, sessions, usable packs or unfinished cases.
- Local checks passed 45 tests, lint, build and installed rollback SQL regressions; build retains its bundle-size warning. `docs/operations/RECOVERY-RUNBOOK.md` records the Development rehearsal and escalation paths. An actual owner-led physical-envelope rehearsal and production release remain separate; the Critical event currently hardcodes Development and must be reviewed before any production migration. No commit or push was performed.

## Task 8 development verification — 2026-11-20

- Slice 3R-4 is complete in `PrintLab Suite Development`: hosted migrations `20261120060358`, `20261120061026`, and `20261120062315` install the fixed-owner sealed-pack lifecycle, keyed 10-per-source/15-minute and 60-total/hour failure limits, access-deny-first provider cleanup, forced screened password/TOTP replacement, and mandatory replacement-pack confirmation. Five new trusted Edge Functions are active at v1 and `username-login` is v6.
- Two disposable fake-owner API runs and a phone/desktop browser run passed invalid-key, atomic race, replay, rate-limit, ordinary-access denial, password retry, invalid/valid TOTP, completion race, fresh sign-in, provider-failure, audit, and final cleanup checks. The failed-attempt counter qualification and missing foreign-key index found during verification were corrected; the installed rollback-only SQL regression passed afterward.
- Final local checks pass 43 tests in 9 files with the Windows-safe single-worker thread pool, lint, build, and diff checks. Log review found only platform path/JWT-method/role metadata—not submitted recovery keys, capabilities, passwords, TOTP codes, or full tokens; exact secret-value scanning was not possible because test secrets were deliberately never retained. Development health is clear, only prior security notices remain, Production is still blank, and no commit or push was performed.

## Task 7 final development verification — 2026-11-19

- With owner approval, deployed `mfa-recovery-audit-proxy` v3 to the fake-data development project only. Real-provider tests passed both factor branches, an interrupted enrollment followed by a successful replacement, owner and unauthorized denial, direct-provider gate denial, replay, concurrent starts, and concurrent completions. All 47 fake profiles were verified inactive, banned, without permissions, factors, or sessions after cleanup.
- Local checks passed 40 application tests (thread pool), lint, build, and four simulated outage/repeated-enrollment checks. The build retains its bundle-size warning; D-139's accepted direct-provider failed-attempt audit limitation remains. Task 7 is complete in development; task 8 is reserved for a fresh session. No commit, push, or production deployment was authorized.

## Current review-fix status — 2026-11-19

- The owner requested fixes for the review findings before committing: repeated replacement authenticator names and misleading recovery-start failure text. Local changes give each replacement enrollment a unique provider name and explain that a failed or lost response may still have revoked sessions.
- Local regression coverage includes repeated enrollment naming, provider and network error mapping, and the owner-facing warning. The updated audit proxy has not yet been deployed or tested against the fake-data development project; the complete task 7 diff and separate commit/push approval remain pending. Task 8 must not be started in this session.

## Current handoff — Slice 3R-3 (2026-11-19)

- Task 7 is complete as a development implementation and test checkpoint. The owner accepted the narrowly scoped free-plan direct-provider failed-attempt audit limitation under D-139. Production release remains separate.
- Hosted development migration `20261119115318 deny_unready_mfa_recovery_login` closes the unsafe ordinary-login response while provider cleanup is unfinished. Its installed regression, recovery-state, password-reset and MFA audit regressions passed.
- Real provider tests passed the one-factor and two-factor paths, owner/unauthorized denial, wrong code/case/factor/user, direct-provider completion denial, replay, simultaneous starts and simultaneous completions. Both recovery paths passed a local browser check at phone width; simulated provider and audit-store outage checks failed closed. Latest local lint/build and 36 application tests passed; the build retains its bundle-size warning.
- Forty-four synthetic profiles remain as protected development evidence; all are inactive and banned with no factors, permissions, or unrevoked sessions. Development health advisor is clear. The owner requested stopping here: do not start task 8 in this session. Changes are uncommitted; review the complete diff and obtain separate explicit approval before any commit or push.

## Slice 3R-3 work in progress (2026-11-19)

- The owner approved non-expiring MFA recovery cases and moving the fixed owner-binding foundation into Slice 3R-3; see D-136.
- The local MFA recovery draft is incomplete and must not be deployed or relied on. Review identified unresolved proof of a newly enrolled replacement factor, remaining-factor challenge binding, recovery-session revocation, and safe owner binding. Finish and test these server-side gates before considering the slice ready.
- The application test suite passed 33 tests after updating the password-recovery test fixture. These existing tests do not validate the new MFA recovery flow. The previously created `PROJECT_OVERVIEW.md` and `TASKS.md` are separate uncommitted user-requested documents and must be preserved.
- Subsequent local work adds factor/session checks, blocks recovery until provider factor deletion is confirmed, fails closed without a designated owner, and revokes recovery sessions on completion. Two mocked screen-flow tests pass for one-factor and two-factor recovery (35 total tests; lint and build pass). These tests do not prove the SQL or real Supabase behavior: database regressions, provider-backed end-to-end tests, review of failure/race cases, and full diff review remain required before this slice can be considered safe or complete.
- Following explicit approval, development migration `20261119091543 slice3r_mfa_recovery_workflow`, four MFA recovery functions v1, and `username-login` v4 were deployed to `PrintLab Suite Development` only. A rollback-only synthetic SQL check passed for one-factor case creation, owner last-factor denial, provider-deletion gate, recovery completion, replay denial, and session revocation. The existing password-reset SQL regression passed; the prior recovery-state regression failed because it supplies an expiry for an MFA case, which D-136 now forbids. Provider-backed one-factor/two-factor flows, real concurrency/races, and wider failure cases remain unverified. Production remains outside this deployment. Do not treat Slice 3R-3 as complete.
- The recovery-state SQL fixture now uses a non-expiring MFA case and tests single-use capability handling against a password case. It passes against development. The prior `replace_totp` capability test no longer applies to the approved session-based MFA flow; the generic capability helper still rejects a case with no expiry and must not be assumed to support such a case. The local Supabase CLI has no access token, so the trusted Admin Auth fixture setup and provider-backed race tests have not run.
- The owner subsequently signed in to the CLI. `scripts/check-development-auth.mjs` successfully performed a read-only Admin Auth preflight against the explicitly pinned development project without printing credentials. No fake users were created by this preflight. Both real MFA flows, race tests, and fixture cleanup still remain outstanding. Stop after task 7; task 8 is for a fresh session.
- Real development Auth testing subsequently passed one-factor and two-factor recovery, ordinary-access denial, remaining-factor AAL1 denial, fresh sign-in routing, replay denial, and two simultaneous completion requests yielding exactly one success for each branch. Three synthetic users remain for immutable audit and fixed owner-binding evidence. All three profiles are inactive and banned, with zero permissions, zero factors and zero unrevoked provider sessions; cleanup initially failed to ban due to a password length error and was corrected and verified. Other failure/race cases, real browser and accessibility evidence, advisor/log review, and final diff remain outstanding; task 7 is not complete. Do not start task 8.
- A local real-browser check subsequently confirmed English and Danish sign-in fields have accessible labels. It did not exercise the authenticated MFA recovery screens, phone layouts, or full keyboard flow. Development health advisor returned no findings; security advisor reported 11 previously documented authenticated security-definer warnings and the approved local-password-screening provider warning; performance advisor reported unused indexes. Further MFA failure/race checks, recovery-screen accessibility, audit/log review and final security/diff review are still outstanding.
- Additional development-only real-provider tests reused the designated fake owner and passed wrong-code, wrong-case, lost-factor-as-replacement, wrong-user completion, and simultaneous completion tests for both recovery branches. Cleanup verification found all five synthetic profiles inactive and banned, with zero permissions, factors or unrevoked provider sessions. Seven MFA recovery database functions were confirmed executable only by service_role, not anon/authenticated. Authenticated recovery-screen browser accessibility, start/supersession races, log review, and complete security/diff review remain unverified; do not mark task 7 complete or start task 8.
- A real concurrent-start test produced zero successful requests: one case was superseded and the other entered `provider_cleanup_required`; the original session was denied. This safely blocks access but requires trusted repair, so start/supersession handling remains an unresolved task 7 issue. All eight fake profiles were confirmed inactive and banned, with no factors or permissions. Actual authenticated recovery-screen browser/accessibility testing and full review remain outstanding.
- The owner approved D-137 simultaneous-start handling. Local migration `20261119103102_serialize_mfa_recovery_start.sql` serializes same-user starts and rejects in-flight or same-factor duplicates; the local endpoint and bilingual UI include an in-progress response. Build, lint and all 35 application tests pass. The new migration and updated endpoint have not been applied/deployed or race-tested in development. Recovery-screen accessibility and the full security/diff review remain outstanding; do not mark task 7 complete or start task 8.
- The owner separately approved development application: hosted migration `20261119104017 serialize_mfa_recovery_start` and `start-mfa-recovery` v2 are active. Real-provider one-factor, two-factor, wrong-code, wrong-case, wrong-factor, wrong-user, completion-race, replay, and concurrent-start tests passed; the concurrent start produced exactly one success and denied the old session. Eleven synthetic profiles were verified inactive and banned, with zero factors and permissions. Authenticated recovery-screen browser/accessibility checks, full failure/race coverage, log inspection and complete security/diff review remain outstanding. Do not mark task 7 complete or start task 8.
- Further real development testing passed unauthenticated and AAL1 non-manager start denial, designated-owner last-factor denial, both recovery branches, invalid code/case/factor/user checks, and concurrent start/completion checks. Fourteen synthetic profiles are inactive and banned, with zero permissions, factors, or unrevoked provider sessions. An aggregate check of recent function-log attribute names found no password, secret, token, TOTP, or recovery-capability named fields; this does not prove that message values are secret-free. Authenticated recovery-screen browser/accessibility tests and comprehensive security/diff review remain outstanding.
- Both recovery branches subsequently passed real authenticated Edge browser tests at 390x844, including TOTP entry, replacement verification, and fresh-sign-in routing; desktop sign-in had no horizontal overflow. The owner dialog now requires explicit lost-factor and verification-method selection, moves keyboard focus into the dialog, traps Tab and supports Escape; unit coverage passes. Build/lint and 36 tests passed. Twenty-three synthetic profiles were verified inactive, banned, factor-free, permissionless and without unrevoked provider sessions. Security audit review found that replacement-enrollment and recovery failure events required by D-130 are not comprehensively recorded in Suite audit. This is an unresolved task 7 blocker; do not mark it complete or start task 8.
- Supabase's MFA Verification Attempt Auth Hook is documented as Teams/Enterprise only, conflicting with the approved free startup path. The development `auth.audit_log_entries` table was empty when checked; provider external logs are separate and are not proven equivalent to the immutable Suite security audit. A free trusted Suite MFA proxy is a possible design for app-mediated attempts, but direct provider calls and provider outages mean its coverage must not be assumed complete. No new hook, provider setting, or audit proxy has been installed. D-130 audit coverage remains unresolved.
- The owner approved D-138 app-mediated MFA audit proxy and direct-provider investigation. Local changes add an authenticated trusted function, a service-role-only audit RPC and SQL regression, and route the recovery UI's enrollment/verification through that function. The earlier real-provider test harness directly used Supabase Auth, demonstrating that direct-provider activity bypasses this proxy. Build, lint and 36 local application tests pass; the new migration, endpoint, SQL regression and actual browser/provider flow remain untested in development. Provider outages and audit-store failures also need negative tests. No deployment of the new audit boundary has occurred; task 7 remains incomplete and task 8 is not started.
- After explicit approval, development migration `20261119112424 mfa_recovery_audit_proxy` and `mfa-recovery-audit-proxy` v1 were deployed. The installed SQL authorization regression passed. Both real browser recovery branches passed through the proxy, including bad and good replacement codes; Suite audit contained enrollment success plus verification failure/success events. Thirty-three synthetic profiles were inactive and banned, without factors, permissions or unrevoked sessions. Direct Supabase Auth calls can bypass the proxy and its audit; this remains a material limitation against comprehensive D-130 failure audit. Audit-store/provider outage negative tests and final complete diff/security review remain outstanding. Do not mark task 7 complete or start task 8.
- Local migration `20261119113119_require_audited_mfa_recovery.sql` and local proxy changes are an unverified draft that require session/case/factor-bound evidence from the audited proxy before remaining-factor confirmation or recovery completion. Direct failed provider attempts still cannot be recorded by this approach; Supabase documents its MFA verification hook as Teams/Enterprise only. Lint, build and 36 existing application tests pass, but they do not exercise this draft. It has not been deployed or tested in the database, and outage tests remain outstanding. Task 7 remains incomplete.
- Following owner approval, hosted development migration `20261119113600 require_audited_mfa_recovery` and audit proxy v2 were deployed. Real provider tests proved direct remaining-factor verification cannot be confirmed and direct enrollment/verification cannot complete recovery without audited proxy evidence. Both audited recovery branches, wrong-code handling, simultaneous completion and start, and real local browser phone-width flows passed. Isolated injected provider-outage, pre-provider audit outage and post-provider audit outage tests failed closed; they are simulated outages, not actual provider outages. All 41 synthetic profiles were inactive and banned with no factors, permissions or unrevoked sessions. Health advisor was clear; security advisor showed an intentional RLS-with-no-policy informational finding on the deny-all evidence table plus 11 earlier authenticated-function warnings and the approved password-screen provider warning. Direct failed Supabase Auth requests still bypass Suite audit; owner has not waived D-130's complete audit requirement. Task 7 remains open and task 8 must not start.
- The owner accepted the direct-provider failed-attempt audit limitation for the free initial release under D-139. Final review then found that an MFA case awaiting provider removal or repair could cause the username-login adapter to return an ordinary sign-in response even though the database denies Suite access. Local migration `20261119115132_deny_unready_mfa_recovery_login.sql` and a corresponding regression are prepared to fail closed, but have not been deployed or tested against the development database. Task 7 remains open until this fix is validated; task 8 must not start.

Last updated: 2026-11-19

## Current project phase

Phase 5 Slice 3R-2 is implemented and hosted-validated in the fake-data development project after the committed and pushed Slice 3R-1 checkpoint. It now covers owner AAL2 reset initiation, immediate Suite revocation, once-only temporary-password reveal, 24-hour/first-use enforcement, a 30-minute recovery-only capability, screened replacement, replay denial, and fresh sign-in. The complete diff remains uncommitted pending owner review; production remains untouched.

## Approved product identity

- Product: **PrintLab Suite**
- Supporting line: **Calculate. Prepare. Produce.**
- Languages: English and Danish
- Device priority: desktop first, with responsive support

## Approved visual direction

PrintLab Brand Kit v1.1 is the visual source of truth. Preserve the approved HTML prototype's operational, production-focused interface direction, including its graphite and cyan brand expression, clear hierarchy, compact density, responsive behaviour, and light/dark treatments.

## Approved access direction

- All users may access all ordinary operational features.
- Routine operational access will not be divided into operator and manager permission tiers.
- A shared/general user identity is acceptable; individual attribution is not required for saved calculations, stock corrections, or configuration changes.
- Ordinary operational use opens without sign-in on company workstations.
- Unsigned ordinary operational access is limited to eligible onsite company workstations.
- An eligible onsite company workstation is a company-owned or explicitly company-approved Windows PC connected to the onsite company network.
- Personal PCs and phones always require named-user sign-in, including onsite use.
- Every remote session requires a named-user sign-in, including remote access to ordinary operational features.
- PrintLab Suite manages its own named usernames and passwords rather than using an existing company identity provider.
- Supabase is the preferred initial authentication provider, pending Phase 4 architecture review.
- Authentication must retain a practical future migration path to a company-managed server.
- Public self-registration is disabled.
- The project owner creates and deactivates named-user accounts, assigns permissions, and can initiate password resets.
- A `users.manage` user cannot deactivate their own account; the final active `users.manage` holder cannot be deactivated or lose that permission.
- Removing `users.manage` from the acting owner requires another active `users.manage` user with a verified authenticator-app factor. Other protected permissions remain independently assignable.
- Signed-in users can change their own passwords.
- Named users sign in with a unique project-owner-assigned username rather than an email address.
- Email is optional account metadata for recovery or contact and is not required for sign-in.
- Passwords require at least 15 characters; at least 64 characters, spaces, and passphrases are supported.
- Character-composition formulas are not required, and new or changed passwords are checked against common, expected, and known-compromised values.
- D-128 performs account-creation screening locally inside the trusted server boundary with a versioned common/known-compromised list, predictable-pattern checks, and expected PrintLab/company/user context. No external password-screening request is made, and the local list is not represented as an exhaustive live breach feed.
- D-129 resets passwords only after direct in-person or known-phone identity verification. Reset immediately revokes all sessions; Suite shows the owner a temporary password once; the owner delivers it privately in person or during that call; it expires after 24 hours or first use and forces a screened replacement before application access.
- After first use of the D-129 temporary password, the one-use recovery capability lasts 30 minutes, permits only password replacement, creates no ordinary Suite session, and requires a fresh normal sign-in after success.
- Slice 3R-2 development deployment is migration `20261119071612 slice3r_password_reset_workflow` with `username-login` v3, `start-password-reset` v1, and `complete-password-recovery` v1.
- Never create an Auth test fixture with credential-bearing SQL. The first 3R-2 disposable fixture exposed one synthetic password to the provider PostgreSQL statement log; it was immediately randomized, deactivated, session-revoked, factor-cleared, and banned. Future fixtures must use the trusted Admin Auth boundary.
- D-130 recovers a lost MFA factor only after owner verification in person or by known phone. It revokes all sessions and the lost factor, uses another verified factor if available or otherwise permits only recovery TOTP enrollment, and requires verified replacement before normal access. An owner with no working factor must use break-glass.
- D-131 uses a sealed printed one-time owner break-glass envelope kept outside Suite, Git, email, and the backup USB. The once-shown key has only a non-reversible verifier in Suite; use invalidates it, revokes owner sessions/MFA, forces a new screened password and TOTP, and requires a printed replacement pack before access resumes.
- D-132 replaces a lost/damaged/suspected-opened pack through protected AAL2 invalidation when the owner still has access. A locked-out owner without a pack uses a guided company-controlled provider-administrator recovery; if that is unavailable, provider/company infrastructure support is required. Suite has no hidden bypass.
- D-133 requires a complete pre-go-live production-pack recovery rehearsal, sealed-pack inspection with each six-month backup restore, an annual full rehearsal, and another full rehearsal after provider migration or material recovery changes. Every full test ends with a replacement pack.
- Passwords do not expire routinely; changes are required after suspected compromise or a project-owner-initiated reset.
- The project owner directly verifies identity before a password or MFA reset.
- Password resets use a single-use temporary password delivered through a separate trusted channel and force a change at the next sign-in.
- Lost MFA factors may be revoked only after identity verification; replacement enrollment is required before access that requires MFA resumes.
- Password-reset and MFA-recovery events are security-audited.
- Named security and administrative audit records cover sign-in attempts, account and permission changes, recovery events, formula edits and activation, system configuration, and technical integrations.
- Audit records include a timestamp, action, result, affected target, and named actor or attempted account identifier where available.
- Ordinary operational work remains eligible for the shared/general identity without individual employee attribution.
- MFA enrollment is mandatory for named accounts used remotely and for all named accounts with protected permissions.
- Unsigned ordinary access on eligible onsite company workstations does not require MFA.
- Named sessions do not expire or lock automatically because of inactivity or total elapsed time.
- No fresh MFA challenge is required solely because time has passed within an authenticated session.
- Sessions end through explicit logout, account deactivation, credential recovery, break-glass recovery, administrator revocation, or another security-driven revocation.
- Named users can view and revoke one or all of their active sessions; the project owner can view and revoke any user's sessions.
- Account deactivation, password reset, MFA reset, and break-glass recovery revoke all affected sessions.
- Lost devices require immediate manual session revocation, and session creation and revocation are security-audited.
- MFA uses authenticator-app TOTP; SMS is not used.
- Users may enroll a second authenticator-app factor as an optional backup.
- Custom MFA recovery codes are not implemented. Ordinary users use owner-managed recovery, and the project owner uses the break-glass pack.
- MFA factor enrollment, removal, and reset are security-audited.
- Protected administration requires separate access.
- The project owner can create users and assign their permissions.
- Named users can sign in for both ordinary operational features and permitted protected functions; sign-in remains optional for ordinary operations and required for protected functions.
- Protected permissions are assigned separately for user and permission management, system configuration, technical integrations, production-formula management, and audit access.
- Formula editing and formula approval/activation are separate permissions; editing alone cannot make a formula operational.
- One trusted user may initially hold both formula permissions, which remain independently assignable for future two-person control.
- Production-formula changes and technical administration remain protected activities.
- Audit access allows viewing and exporting audit records but not editing or deleting individual events.
- The project owner initially holds audit access and may assign it independently.
- Individual audit events are immutable through the application for every user, including the project owner.
- At initial launch, the project owner holds all protected permissions: user and permission management, system configuration, technical integrations, formula editing, formula approval/activation, and audit access.
- All protected permissions remain independently assignable; initial ownership does not merge formula editing with approval/activation.
- No second trusted person acts as a recovery administrator at initial launch.
- A secure owner-account emergency recovery method that does not depend on another PrintLab Suite user is required.
- Owner-account emergency recovery uses a company-owned, one-time-use break-glass pack stored securely outside the application, application data, and Git.
- Break-glass use revokes owner sessions, resets the owner password and MFA, creates a security audit event, and requires immediate replacement of the recovery pack.
- Recovery secrets must never be stored in Git.

## Approved initial user and device scope

- The initial launch supports up to five users.
- Initial devices are shared Windows PCs, personal PCs, and phones.
- Access is required both onsite and remotely.
- Phones must support the full application, not only selected mobile workflows.
- Protected functions retain their authentication and permission requirements across all devices and locations.
- Username change rules, password rate limiting, technical workstation/network recognition, device-management expectations, supported browser/operating-system versions, remaining session metadata, and audit export/retention/integrity controls remain for operating policy and architecture review. D-129 through D-133 resolve the recovery details previously listed here.

## Protected legacy applications

- Existing PrintLab application: do not modify.
- Existing Papirlager application: do not modify.
- Any integration or migration must be separately reviewed, explicit, and reversible.

## Approved calculation authority and baseline

- The project owner is the operational authority for the existing PrintLab calculations.
- Existing calculations are confirmed to be running correctly and must not be changed during migration.
- Formulas, lookup tables, constants, exceptions, units, tolerances, rounding, warnings, outputs, and edge cases must be preserved.
- Real examples are required as migration-parity evidence, not for redesign or optimization.
- Mismatches are reported and current behaviour is preserved unless the project owner explicitly approves a separate correction.

## Completed

- Greenfield product approach selected.
- Product identity and brand source approved.
- Interactive static HTML prototype established and approved as the visual foundation.
- Repository milestone tagged `design-approved-v0.1` on `main`.
- Local project guidance, discovery queue, change log, and preview script added.
- Reviewed and installed a two-level Codex skills system: reusable user-level skills plus three repository-specific PrintLab review/testing skills.
- Added explicit migration rules requiring imported operational functionality and calculations to preserve verified existing behaviour.
- Implemented Slice 1 locally with React/TypeScript/Vite, strict lint/type/build checks, four passing shell tests, typed English/Danish catalogues, persisted light/dark themes, portable hash routing, and accessible responsive desktop/mobile navigation.
- Preserved `dist/` as the protected approved prototype, configured generated application output in `build/`, reused unchanged Brand Kit v1.1 runtime assets in `public/`, and documented the frontend module/dependency boundaries.
- Verified the Slice 1 shell in a real browser at `1019 × 883` and `390 × 844` with clean console output, no phone horizontal overflow, responsive navigation, language/theme switching, and keyboard skip focus.
- Approved D-128 and locally implemented a free portable password screen, authenticated owner-only account-creation function, atomic Suite profile/permission finalization, Auth cleanup on finalization failure, bilingual responsive form, and local regressions without touching hosted projects.
- Completed an initial read-only source inventory of the six active calculators in `Madfox88/PrintLab-App` at commit `3d4ca9bf7181d08f15926e3b471812799d481cbc` and recorded it in `docs/PRINTLAB-CALCULATOR-INVENTORY.md`.

## Provisional

The static prototype's sample records, metrics, and any behavior not explicitly approved remain illustrative. Production service values, physical custody details, exact recipient addresses, and later calculator/die implementation remain gated. The Operational Inventory MVP requirements and local implementation architecture are approved only to the extent recorded in current decisions and `docs/IMPLEMENTATION-PLAN.md`.

## Current task

Prepare Slice 3R-1 locally: implement the approved provider-neutral recovery state and database gates, then validate allowed/denied, expiry, one-time, concurrency, and secret-exclusion behavior before any hosted application. Production, commit, push, publish, and deployment remain separately gated.

## Known blockers

- Production operating values and external configuration remain gated, but they do not block the approved local Slice 1 scaffold.
- The active calculator catalogue is initially inventoried, but operational ownership, authoritative formulas, lookup tables, exceptions, tolerances, rounding, and outputs have not been confirmed.
- Five Label Calculator cases captured through the deployed application's real browser workflow are approved as the initial regression baseline; historical production examples may supplement them later.
- Five Flowpack cases covering lookup, fractional table basis, multi-design lanes, lane enforcement, three-across mode, and zero-input validation are approved as the initial regression baseline.
- The die-cut stop indicator exists only in Flowpack and Candy Jar. It is the final job length minus 15 m and tells the operator that 15 m remain.
- The deployed Flowpack design rows currently repeat final length in the die-cut-stop column; this is a non-authoritative display mismatch and must not be preserved in migration.
- All 14 configured Candy Jar overrides, both fallback paths, small-job boundaries, fractional input, zero, and negative input are characterized; 20 positive live cases matched current source rules with zero mismatches.
- The complete configured Candy Jar matrix is approved as the initial regression baseline; C-17 and C-18 remain excluded legacy evidence.
- Candy Jar accepts only positive whole-number quantities. The deployed fractional-input behavior is an explicitly excluded legacy mismatch.
- Candy Jar must add `Printed foil enough for: X kg`, derived as total clicks times 45 wrappers per click divided by 190 pieces per kilogram and rounded to one decimal place.
- The printed-foil-capacity output is distinct from approximate candy weight and calculation weight and must not change existing Candy Jar logic.
- Six positive Roll Length geometry cases matched current source formula, conversion, and rounding with zero mismatches; four validation paths and reset behavior are characterized.
- The Roll Length explanatory line must use the same authoritative rounded inner-diameter display as the primary result; the raw floating-point artifact is excluded.
- Roll Length cases R-01 through R-10 are approved as a general multi-core-size regression baseline; the default core dimensions are not a restriction.
- Corona & UV live coverage is complete: all 99 configured substrate/coating/surface combinations at 15 m/min and 132 substrate/coating speed-boundary combinations matched the current source-backed calculation rules.
- Corona & UV requires an explicit speed from `0` through `40 m/min` in `0.5 m/min` increments. Explicit `0` is valid as the stopped-web case; blank, negative, above-maximum, non-numeric, and off-step values are rejected without changing valid calculations.
- The complete Corona & UV configured matrix and representative cases U-01 through U-06 are approved as the initial regression baseline; invalid speed acceptance remains excluded under D-037.
- The approved user-facing module name is Die Cut Designer; `DieCutCalculator` remains only as a legacy source identifier where applicable.
- Die Cut Designer source and representative live workflows are characterized at PrintLab-App commit `3d4ca9b`, including fixed margins, machine limits, geometry, purchase states, library persistence, and phone layout.
- The current Die Cut Designer is approved as working correctly as-is. Its present Simple/Advanced behavior, purchase readiness, invalid-geometry messages, integer normalization, calculations, persistence, library, purchase, and export behavior must be preserved without correction under D-040.
- Cases DD-01 through DD-08 plus the characterized library, persistence, purchase, and phone workflows are the approved initial Die Cut Designer regression baseline.
- Papirlager's initial public and administrative workflow inventory is recorded in `docs/PAPIRLAGER-INVENTORY.md`. Current stock uses product-level whole-item counts across media, dies, and coatings/adhesives, with direct and QR movements, minimum thresholds, ordering/delivery state, movement history, and basic user administration.
- Suite preserves Papirlager's whole-roll media counts. Metres per roll are specified by the project owner on each purchase order or receipt group rather than fixed on the substrate type; available metres are summed across received groups under D-041 and D-042.
- Different full-roll lengths may coexist for one substrate and must remain separate stock groups with combined substrate totals under D-043.
- Media picking automatically uses the only available length group or requires the operator to select the actual full-roll length when multiple groups exist under D-044. One roll is removed from that group and the movement retains its length and metre change.
- Media purchase orders do not add stock until the operator confirms actual roll quantity and metres per roll. Only actual received stock is added, with ordered-versus-actual variance retained under D-045.
- Media low-stock status uses a project-owner-editable full-roll count per substrate and triggers at or below that count. Metres remain informational under D-046.
- Initial supplier purchasing remains external. Suite alerts the project owner and tracks the pending order after the external purchase, but sends nothing to the supplier under D-047.
- The pending media order captures required roll quantity, metres per roll, order and expected-delivery dates; optional supplier, reference, and notes; and calculated total metres. Saving it does not add stock under D-048.
- Inventory email policy is approved under D-050: first threshold crossing, expected-date reminder, daily overdue digest, and receipt variance; suppress repeat low-stock notices during active orders and skip matching-receipt emails.
- Notification recipients are configurable from the initial release through protected audited settings. Multiple recipients independently subscribe to low stock, delivery reminders, overdue summaries, and receipt differences under D-051; substrate/category routing is excluded initially.
- Pending media orders use awaiting, partially received, received, overdue, and cancelled states. Authorized audited actions include edit, date change, full/partial receipt, cancellation with reason, and closing an undelivered remainder with reason under D-052.
- Material Inventory contains substrates and coatings/adhesives. Die cuts, physical quantities, technical data, geometry, specifications, and files belong only to the Die Cut Designer / Die Library under D-053.
- Die migration is staged: Papirlager remains unchanged and authoritative through copy/reconciliation and physical validation; Suite authority and Papirlager die-section retirement require later explicit approval.
- Identical physical dies use one shared usable-quantity record under D-054: one working die plus any new spares. Damaged dies are immediately discarded through an audited decrement; individual IDs, condition, maintenance, and repair tracking are excluded initially.
- Each die has an owner-editable usable-quantity reorder trigger. Reaching it produces persistent in-app and configurable email alerts under D-055.
- Lak & Lim tracks full-container count and kilograms per container, derives total kilograms, and uses an editable container-count threshold under D-056. Partial opened-container contents are excluded initially.
- Each Lak & Lim product has one fixed kilograms-per-container value under D-057; multiple package-size groups are not required.
- Substrates and Lak & Lim preserve separate product-level Receive and Pick QR workflows with exact pre-commit confirmation under D-058. Die cuts are excluded from material QR codes.
- Suite embeds stable material QR generation with preview/test, PNG/PDF output, unchanged reprinting, and protected audited replacement that invalidates old codes under D-059.
- Manual material corrections are protected append-only movements targeting exact groups/products, requiring approved reasons, preventing negative stock, and using a separately assignable permission held by the owner initially under D-060.
- Inventory history removes Clear history and remains append-only, server-side, paginated/filterable, CSV-exportable to authorized users, backed up, and non-destructively archivable under D-061. Exact infrastructure and retention remain deferred.
- Ordinary operational users may view/search inventory movements; CSV export uses a separate protected permission held by the owner initially, with every export audited under D-062.
- Each substrate and Lak & Lim product has one fixed storage location shared by all of its groups/containers under D-063; per-item and multi-location tracking are excluded initially.
- Each substrate product has one fixed width under D-064. A future width creates a separate same-name product with independent identity, stock, threshold, location, QR codes, orders, and history.
- Evidence-based substrate master, conditional film/self-adhesive technical fields, purchase/receipt fields, and derived metres/m² are approved under D-065. Shipment/customer/pallet/reel/barcode and individual-roll details are excluded.
- Distinct supplier constructions remain separate substrate products under D-066. They may share a reporting category but their stock, technical data, QR codes, thresholds, locations, orders, and history do not merge.
- Planned jobs do not reserve or reduce substrate inventory under D-067. Full-roll quantity remains the physical storage count until a confirmed Pick movement.
- Picked substrate rolls remain in the print room to climatize and never return to available warehouse stock under D-068. There is no substrate Return action and post-pick partial/unused state is outside the full-roll model.
- Pick history alone records print-room transfer under D-069; no separate balance, climatization list/timer, readiness state, or job linkage is required initially.
- Material Inventory includes a protected Stock count workflow under D-070: substrate length groups and Lak & Lim containers are physically counted, reviewed, and only differences append corrections; print-room rolls are excluded.
- Inventory and Die Library use central Suite accounts and permissions under D-071. Papirlager credentials/user lists do not migrate; protected inventory permissions remain separately assignable and owner-held initially.
- Material migration uses owner-provided offline files, an independent Suite test copy, physical reconciliation, separately approved manual operational freeze/export, explicit owner approval for Suite authority, and rollback readiness before ending Papirlager use under D-072. No connection or legacy change is authorized.
- Papirlager movements migrate as visibly labelled read-only legacy history when reliably exportable, otherwise as a protected dated CSV archive under D-073. They never determine Suite opening stock.
- Tested Suite QR pairs replace active Papirlager labels only at approved cutover under D-074. Old mappings/artifacts remain protected for rollback, Suite rejects old values, and no current label change is authorized.
- Individual roll/container identities and partial-roll or partial-container tracking remain excluded initially. Offline export samples, production stable-ID mapping, rollback duration, exact service configuration, and retirement mechanics remain implementation or operating-policy work under the approved no-connection architecture.
- The consolidated initial Papirlager / Material Inventory functional baseline is approved under D-075, with implementation governed by the approved architecture and offline migration boundaries.
- Dashboard discovery started with D-076: actionable operational attention items and their direct workflows take priority over general totals; prototype cards remain illustrative.
- Under D-077, low-stock materials with active orders stay visible at reduced urgency with remaining physical stock, ordered quantity, expected date, and direct order access; overdue open orders become high urgency again.
- D-078 orders dashboard attention as Urgent, Needs attention, then Being handled; within a level, overdue and oldest unresolved items lead, and status never relies on colour alone.
- D-079 allows ordinary users to see operational attention items and view their records, but every dashboard action keeps its destination permission and protected administrative details stay off shared onsite views.
- D-080 refreshes dashboard data on open, after relevant actions, on tab/app return, and every 60 visible seconds; it includes manual refresh, last-update time, and an explicit stale warning after failure. Email covers approved events while the app is closed.
- D-081 removes the dashboard's prototype quick calculator. Contextual, permission-aware shortcuts open the full approved calculator, scanner, delivery, inventory, and Die Cut Designer workflows instead.
- D-082 adds at most five recent operational material/order/count/die events below the dashboard's primary content, using recorded actor or shared-session attribution and excluding protected security/account activity.
- D-083 limits main dashboard summary cards to exact, selectable Urgent, Needs attention, and Being handled counts; general stock/die totals remain in their modules.
- D-084 prohibits dashboard dismiss/snooze. Attention resolves only through source workflows; receipt variances require authorized audited review with an optional note and do not alter the physical receipt.
- D-085 requires phone/desktop dashboard parity. Phones use a single-column priority-first flow, prominent scanning, direct primary actions, large touch targets, and expandable secondary detail.
- D-086 keeps one non-customizable initial dashboard hierarchy across shared and personal devices; permissions and responsive layout may adapt without hiding required attention.
- D-087 defines a verified all-clear state with zero counters, last-update time, shortcuts, and recent activity; stale data must warn and can never claim all clear.
- D-088 uses Europe/Copenhagen for dashboard due/overdue boundaries and operational timestamps for all users, regardless of device-local timezone.
- The consolidated initial dashboard functional baseline is approved under D-089; its technical data-query, event, cache, backend, and deployment implementation remains deferred.
- D-090 requires complete runtime independence from PrintLab and Papirlager. Legacy source may be read and useful code/behavior copied into isolated Suite modules; approved improvements apply only in Suite; owner-provided offline files may support one-time migration/reconciliation; no connection, synchronization, shared service, or legacy edit is allowed.
- D-091 makes Suite the sole authority for all records stored inside it. Approved offline imports become independent Suite records with no legacy identifier lookup, fallback request, runtime verification, or availability dependency.
- D-092 requires owner-supplied offline files, validation without guessing, non-authoritative preview, physical reconciliation, owner approval, retained migration evidence, and step-by-step non-technical guidance when the migration is performed.
- D-093 allows test imports and pre-live opening imports to be cancelled/rerun with retained evidence, but once real Suite operations depend on them, the opening record is immutable and errors use approved append-only corrections.
- D-094 requires exact provenance, regression evidence, and approved-difference records for copied legacy modules; they evolve independently and never auto-update.
- D-095 and `docs/DEVELOPMENT-STANDARDS.md` require clear domain organization, narrow documented interfaces, descriptive names/units, explanations of non-obvious business intent, decision links, tests, and maintained developer/operational handoff guidance.
- D-096 approves D-090 through D-095 as the consolidated legacy-independence, offline-migration, copied-code, and future-developer maintainability baseline.
- D-097 selects the Operational Inventory MVP first: Suite identity/permission/audit foundation, responsive bilingual shell, substrates/Lak & Lim inventory, orders/email/QR/history/counts/corrections, action dashboard, and guided offline import; calculators and Die Cut Designer/Die Library follow later.
- D-098 excludes calculators, Die Cut Designer/Library, their dashboard content, coming-soon placeholders, fake/simulated production data, and every legacy-app link/handoff from MVP; navigation shows only completed inventory functionality.
- D-099 requires evidence across five-user/device access, identity/permissions, complete inventory/QR/order/email/dashboard/history/import workflows, concurrency safety, bilingual/responsive/accessibility behavior, backup restoration, and an explicit owner end-to-end go-live approval.
- D-100 blocks known stock-integrity, duplicate, authorization, audit/history, restore, credential/data-exposure, and core-workflow defects; minor issues require documented safe workarounds and owner acceptance; normal targets are three-second interactions, 60-second dashboard refresh, and five-minute immediate-email provider handoff.
- D-101 approves D-097 through D-100 as the consolidated Operational Inventory MVP scope and release-readiness baseline; architecture, implementation evidence, owner acceptance, and explicit go-live approval remain required.
- D-102 selects one responsive browser-based desktop/mobile web application; no native client or required PWA installation, with phone QR camera access through HTTPS browser permission.
- D-103 permits offline Receive/Pick capture only, using a visible browser-local idempotent queue and server-side atomic validation/conflict results; corrections, counts, imports, QR replacement, orders, identity/permissions, recipients, and configuration remain online-only.
- D-104 selects React, TypeScript, and Vite for a portable client-side responsive frontend that builds to static assets, can use compatible Simply.com HTTPS hosting, has no SSR/persistent Node frontend server, and supports service-worker/IndexedDB offline behavior without required installation.
- D-105 selects managed Supabase initially for PostgreSQL, Auth/TOTP, protected storage, and trusted functions; requires RLS/least privilege, atomic stock workflows, versioned migrations/tests, independent recovery evidence, and provider adapters for later migration.
- D-126 supersedes D-106's environment assignment: the existing blank hosted `PrintLab Suite` project is reserved untouched for production, while a separate hosted `PrintLab Suite Development` project in the same organization/Frankfurt region holds fake development and policy-test data because Docker cannot be installed on the current Windows computer.
- Production remains unlinked and unconfigured until a separate explicitly approved release. Version-controlled migrations, grants, policies, tests, types, and fixtures remain the source of truth for both environments.
- D-107 preserves username/password login through a trusted replaceable adapter to a hidden Supabase Auth identity; optional email is separate, passwords are never stored/logged by Suite, registration stays closed, and TOTP/recovery/revocation/audit rules remain.
- D-108 permits offline capture only after approved online session establishment, records named/shared and device/session attribution, keeps actions provisional, reauthorizes everything on sync, and flags revoked/conflicting work without bypassing MFA or silently losing it.
- D-109 selects Brevo behind a replaceable trusted adapter, with a Suite-owned deterministic outbox, validated delivery webhooks/status, safe retries, a separate authenticated sender domain, staging allowlist, and no browser/Git secrets.
- D-110 selects Vercel for initial static frontend hosting, with portable output, staging-safe previews, environment separation, explicit promotion of the exact tested production build, and independent frontend rollback.
- D-111 narrows Vercel use to the official 14-day Pro trial after local validation, excludes Hobby for company use, adds no payment method, and requires migration to the company host before expiry or a new decision.
- D-112 selects free company-controlled local logical/database and Storage backups rather than paid Supabase backup/PITR; final implementation/runbook evidence remains required before production.
- D-113 makes the project owner responsible for manually starting the documented backup tool after each working day with operational changes and before risky imports/migrations/configuration or platform moves; each complete database/authentication plus Storage set must report explicit success/failure.
- D-114 retains four complete weekly-separated local backup sets per month for six rolling months, capped at 24, and permits oldest-month expiry only after a successful current backup and retained-set check.
- D-115 keeps retained backup sets only on a designated removable USB drive, verifies the complete set before removing temporary PC files, disconnects it for storage, and explicitly retains the single-drive failure/loss risk.
- D-116 encrypts USB backup content, keeps password/recovery material separately under company custody and outside USB/Suite/Git/Supabase/backup-PC retained files, and requires encrypted recovery verification.
- D-117 requires a successful isolated full restore before go-live and every six months afterward, covering database/auth/Storage/application recovery with recorded non-secret evidence and corrective retesting after failure.
- D-118 preserves every prior valid set after backup-run failure, shows safe corrective guidance, requires retry, forbids silent destination/encryption weakening, and keeps Suite operational while the recovery task remains unresolved.
- D-119 checks both an owner-assigned USB label and stable unique device/volume identity, fails safely on mismatch, and keeps the exact secure physical location and custody secrets outside Git/Suite/committed records.
- D-120 uses a free protected Supabase technical-event store with bilingual reference-ID errors, strict secret/content exclusions, separation from immutable audit/history, and deduplicated Brevo alerts for critical failures.
- D-121 retains technical events for 90 days under a 10,000-event hard cap, cleans oldest noncritical entries first, and never applies that cleanup to audit, operational history, outbox, backup, or restore evidence.
- D-122 defines Warning, Error, and Critical technical severities; trusted rules classify them, isolated Errors do not email, Critical integrity/security/availability/recovery risks alert immediately, and repeated events require grouping rather than email storms.
- D-123 gives ordinary users only safe reference messages, limits sanitized read-only technical-log view/export to Technical integrations permission, audits protected access, and preserves independent protected permissions.
- D-124 immediately alerts the first Critical incident, groups identical repeats for 30 minutes, sends one four-hour unresolved reminder plus one confirmed-recovery notice, and prevents duplicate logical messages through deterministic outbox identity.
- D-125 requires every implementation task to reread and follow the plan/governing records, prohibits invented material behavior and silent deviations, and requires owner approval plus documentation updates before implementing uncovered material cases.

## Last completed action

On 2026-12-04, the owner reported printing and scanning the synthetic Receive
QR with their phone and seeing the correct TEST ONLY Receive form. The scan was
not independently observed and no additional stock confirmation was reported;
broader device acceptance and tasks 34–38 remain open.

On 2026-12-04, a second owner-reported phone offline Receive synchronized once:
movement 193 recorded a synthetic 4,000 m roll, stock seven to eight, and one
operation-linked history row. The verification was read-only; task 36 remains open.

On 2026-12-04, the owner reported completing the phone offline Receive workflow.
Read-only Development checks confirmed a synced offline result linked to exactly
one synthetic 4,000 m receipt, stock six to seven. The account and movement
remain; the owner's offline steps were not independently observed and task 36
remains unchecked.

On 2026-12-04, the owner reported a synthetic phone Pick. Development movement
191 recorded one 4,000 m Pick from 7 to 6 rolls; an earlier distinct Pick 190
from 8 to 7 also remains. The read-only check did not independently observe
camera input or confirmation. No stock or production data was changed.

On 2026-12-04, prepared and locally decoded a synthetic Pick QR for the active
fake-Development TEST ONLY product. Seven 4,000 m rolls were recorded at the
read-only check. The owner has not yet performed the phone Pick test; no stock
or production data was changed in preparation.

On 2026-12-04 the owner reported that the published Pick form and bottom
navigation look good on their phone. This is a layout confirmation, not a new
Pick movement or full device acceptance; tasks 34–38 remain unchecked.

On 2026-12-04, the owner-approved Pick and navigation layout update was published
as preview commit `b42b40a2ec414738c5c6e999d3db36a32f1bf551`. All 11 served
files matched and a 375-pixel mocked browser check passed. Main, Development
settings, synthetic data and production were unchanged; phone retest remains.

On 2026-12-04, an unpublished Pick/navigation phone layout preview and complete
diff were prepared and tested at phone widths, in both languages and with the
project-path offline shell. Publication remains unapproved; existing `main`,
Development settings, synthetic data and production were not changed.

On 2026-12-04 the owner confirmed the published Receive layout looked much
better. Locally fixed the related Pick selector and insufficient mobile bottom
navigation spacing. Synthetic phone-width browser tests, English/Danish nav
checks, Receive/Pick regressions and lint passed. The new fixes are unpublished;
the synthetic account and movement remain and task 36 remains unchecked.

On 2026-12-04, the approved phone Receive layout fix was published as preview
commit `c2373c3b5c461eccc3b6c38701df312843d14d4c`; all 11 served app files
matched the reviewed artifact and the 375-pixel mocked browser check passed.
The owner's phone retest remains open; main, Development settings, synthetic
data and production were not changed.

On 2026-12-04, a new unpublished phone preview artifact and complete staged
diff were prepared for the Receive form layout fix. The exact build passed
synthetic 375/320-pixel workflow and project-path offline/branding tests. It
would replace the two old hashed asset paths and rotate the worker cache;
publication remains unapproved and tasks 34–38 remain unchecked.

On 2026-12-04, locally fixed the cramped phone Receive form by stacking its
labels and controls. Mocked headless Receive/Pick layout tests passed at 375 and
320 pixels after correcting the test's asynchronous wait; Receive regression and
lint passed. The preview has not been republished or tested on the owner's phone.
The synthetic account and movement remain; task 36 is still unchecked.

On 2026-12-04, the owner reported a phone scan and confirmed a synthetic Receive;
Development history recorded one 4,000 m roll and stock moved from 5 to 6.
The phone image shows cramped form labels/inputs; this remains to fix and retest.
The test account and movement remain; task 36 and other release gates remain open.

On 2026-12-04, prepared an active fake-Development Receive QR image and a
private-password phone-test account setup with no protected permissions. QR
decoding, script syntax, lint and password-mismatch rejection passed. Account
creation and phone camera have not yet been tested; no cleanup was performed.

On 2026-12-04, D-158 approved and published the fake-Development phone preview
on `codex/phone-preview` at https://printlab26.github.io/PrintLab-Suite/ and
added its host origin while retaining four local origins. HTTPS artifact hashes,
CORS and a headless mobile sign-in screen passed; phone camera and authenticated
preview remain unverified. `main`, production and email settings were unchanged.

On 2026-12-04, a 12-file preview candidate was staged in a separate local
scratch index without committing; `tmp/phone-preview-commit-diff.patch` is its
complete binary-capable diff. Its files matched the reviewed artifact. A live
fake-Development preflight rejected the candidate Pages origin and public signup
and anonymous sign-in remained disabled. Pages publishing and the exact shared
allowed-origins setting remain separately unapproved; no external changes made.

On 2026-12-04, reviewed the public GitHub Pages preview: a 12-file local
artifact and hashes were prepared, and exact-artifact offline/brand checks
passed. The candidate is a separate preview-only branch, not a source commit;
Development origin configuration and publication remain unapproved. Local
tracked diff and untracked path inventory are in ignored `tmp` review files.

On 2026-12-04, a local fake-Development phone-preview build was prepared for a
GitHub Pages project path. The private repository's plan/Pages settings remain
unknown; no custom Development allowed-origins setting exists. Publication,
the exact origin and Development CORS change need separate review and approval.
No deployment, production change or cleanup occurred.

On 2026-12-04, a preservation-safe normal USB backup test was prepared: recheck
the designated drive and retention candidates in a later empty slot, pause all
Development writes and other backup activity, and reverify the inventory after
the owner-run backup. The precheck is not a lock. The current occupied slot
cannot be tested by the unmodified normal runner without replacing a set; no
retention change, backup deletion or production action was authorized.

On 2026-12-04, a new labelled fake-Development USB staging verification set
passed database, permissions, manifest and synthetic Storage-fixture checks;
the existing retained set remained verified and unchanged. No retention or
cleanup ran. Cross-service write freeze and normal owner-run backup remain
unverified; tasks 34–38 remain unchecked.

On 2026-12-04, the USB backup guide's status was updated to acknowledge partial
synthetic restore, authentication and app verification while retaining the
normal backup and full recovery gates. No backup or production data was changed;
tasks 34–38 remain unchecked.

On 2026-12-04, the owner import guide was corrected to reflect D-154: USB backup
files may be unencrypted and must be kept in controlled company custody. Backup
and full restore remain unverified; tasks 34–38 remain unchecked.

On 2026-12-03, a review-only Operational Inventory release draft recorded the
dirty checkout, migration/function inventory and remaining recovery, acceptance,
hosting and production approval gates. It is not a release candidate; no
production action or cleanup occurred and tasks 34–38 remain unchecked.

On 2026-12-03, a local production-mode preview against the isolated restore
queued a synthetic offline receipt, survived offline reload and synchronized
exactly once after reconnect. The account, movement and test build remain;
physical-device and full acceptance work remains, with tasks 34–38 unchecked.

On 2026-12-03, the headless restored app successfully reviewed and confirmed a
synthetic Receive and Pick. Both matching movements remain and stock returned
to its starting value; tasks 34–38 remain unchecked pending full acceptance.

On 2026-12-03, a headless local app against the isolated restore signed in and
confirmed one labelled synthetic receipt, with matching stock and history. Two
earlier disallowed-origin attempts failed before movement and their retained
accounts had none; the allowed-origin rerun passed. Tasks 34–38 remain open.

On 2026-12-03, a retained synthetic user exercised Receive and Pick against the
isolated restore; duplicate requests produced one stock and history change each.
The pair returned stock to its starting count, and both movements remain. This
API check does not complete tasks 34–38, which remain unchecked.

On 2026-12-03, an isolated restored-project synthetic user successfully signed in
and received a roll; replaying the same request produced one stock change and
one history record. The labelled account and movement remain under the no-cleanup
instruction. This does not complete restore or full acceptance; tasks 34–38 stay
unchecked.

On 2026-12-03, after the project-path fix, the full local application suite
passed (43 files, 103 tests) and full ESLint passed. Owner-led acceptance,
normal backup and restore, hosting review and release remain outstanding;
tasks 34–38 remain unchecked.

On 2026-12-03, a read-only restore comparison found matching row-security flags
on 31 public tables and zero Storage-schema policies in both fake Development
and the isolated restore. Named-user Storage access and production configuration
remain unverified. Tasks 34–38 remain unchecked.

On 2026-12-03, read-only fingerprints of 101 public function definitions,
43 row-access policies and 21 triggers matched fake Development and the
isolated authentication restore target. This checks definitions only, not
runtime behavior or external integrations; tasks 34–38 remain unchecked.

On 2026-12-03, the local app's service worker and brand image URLs were corrected
to use Vite's configured base. A `/PrintLab-Suite/` build, desktop/mobile
headless offline navigation and reload, six app tests, TypeScript and lint passed.
This verifies a local synthetic shell, not production hosting or authenticated
offline movements. No publication or cleanup occurred; tasks 34–38 remain open.

On 2026-12-03, a local GitHub Pages project-subpath build succeeded, but its
service-worker registration and two brand image URLs remained rooted at `/`.
Record this as a hosting review issue; the intended hosting path is undecided
and no deployment or path change was made. The local build remains in
`.codex-hosting-check` under the no-cleanup instruction. Tasks 34–38 stay open.

On 2026-12-03, the production readiness checklist was updated to reflect the
Docker-free synthetic backup/restore evidence and GitHub's current Pages guidance
on password transactions and public sites. Hosting suitability remains a review
gate; no hosting decision or release was made. Tasks 34–38 remain open.

On 2026-12-03, the isolated fake restore target passed synthetic managed-account,
password-recovery and one- and two-factor recovery checks. Fourteen deployed
function names and JWT settings matched Development. Labelled test accounts and
evidence remain under the no-cleanup instruction; no email was sent. The normal
owner-run USB backup remains unverified because its current weekly slot contains
an existing set the owner requires preserved; tasks 34 and 35 remain unchecked.

The restored outbox also passed a labelled synthetic fake-provider and simulated
webhook integration, with nine local email tests passing. No email was sent;
real provider configuration and delivery remain unverified. Read-only catalog
checks found no pg_cron, pg_net, or matching public HTTP webhook trigger in
Development or the restore target; external scheduling was not ruled out.
The preserved synthetic verification manifest and restored Storage bytes were
rechecked read-only, and anonymous download was denied. Named-user Storage
permissions and real operational files were not verified by that check.

Task 28: D-148 approves separate technical-alert recipients managed with `system.configure`; technical event viewing and incident review require `technical.integrations`. Both migrations, rollback database tests, and an MFA headless browser check passed in fake-data Development. The temporary tester was disabled and stripped of access; no email sender or schedule was enabled.

Implemented and development-verified Slice 3R-1. The provider-neutral recovery module defines the approved kinds, unfinished/terminal states, expiry behavior, purposes, and forward transitions. The additive migration adds non-secret recovery cases, digest-only capabilities and break-glass packs, one-unfinished-case and one-active-pack concurrency invariants, recovery-only session purpose/binding, direct-access denial, narrowly held trusted transitions, and an ordinary-access gate that denies users with unfinished recovery. Lint/build and all 31 TypeScript tests pass. After a successful rollback-only proof, the owner approved durable application only to `PrintLab Suite Development`; hosted migration `20261118114007_slice3r_recovery_state_and_gates` and the installed SQL regression passed. Security advisors reported the existing intentional protected-RPC/D-128 warnings but no exposed recovery helper; performance reported expected unused-index information in the nearly empty database; health was clear. Production remains blank at zero migrations/zero public tables.

## Next recommended action

Review the final Slice 3R-1 diff and development evidence, then request explicit commit/push approval. Do not start Slice 3R-2 until the checkpoint is accepted and the owner separately approves the next slice. Every completion handoff must recommend the next action without waiting for the project owner to ask.

## Repository and deployment references

- Local repository: `C:\Users\Printlab\Documents\MD\PrintLab Suite`
- GitHub repository: `https://github.com/PrintLab26/PrintLab-Suite.git`
- Protected review build: `https://printlab-suite-mockup.multimarketi-6480.chatgpt.site`
- Hosting configuration: `.openai/hosting.json`
- Static prototype: `dist/`
- Original brand archive: `brand/source/PrintLab-Brand-Kit-v1.1.zip`
- No external hosting project, production deployment, or backup automation has been configured.
## Slot-2 restore sign-in preparation (8 December 2026)

Owner confirmed an unchanged synthetic Task 18 stock count in fake Development. The owner-attributed retained entry has expected 3, actual 3 and no movement; stock stayed at three 4,000 m rolls, entries rose one to two and movements remained one. An initial read-only query used the wrong timestamp column and was corrected. Task 36 remains open.

Owner reported the synthetic import reconciliation preview correctly showed source 3, pretend physical count 2 and difference -1. A read-only Development check found no matching synthetic products. No import was applied; full import acceptance remains open.

Owner's fake-Development import preview screenshot showed the prepared valid synthetic substrate row ready for review and the nonnumeric quantity flagged invalid. A read-only check found no matching products created. No import was approved; task 36 remains open.

Prepared `tmp/task36-synthetic-import-preview.csv` for an owner-led fake-Development preview only. Local parser validation found one valid substrate row and one invalid whole-roll quantity; a read-only Development lookup found no matching synthetic product names or supplier codes. No import was approved or applied; task 36 remains open.

Owner checked the fake-Development Operational attention dashboard and reported Refresh worked without an error. Screenshot showed demo order and variance items and an unrecorded-stock warning. This is local desktop evidence; live timing and full acceptance remain open.

Owner reported that guided English/Danish switching and keyboard navigation on the local fake-Development stock and history pages worked as expected. Task 36 remains open; this is not a full accessibility or device audit.

Owner completed a local fake-Development history CSV download for the Task 19 QR synthetic product. The downloaded file had 44 rows, all for that product, and the matching successful export audit was attributed to the Development owner. Task 36 remains open for its remaining acceptance checks.

Final task 34/35 review: marked both complete for the verified fake-data backup and isolated restore rehearsal. The normal owner-run set, updated guarded restore, independent 242-object permission and synthetic Storage checks, and representative usable-app/security workflows across two same-backup test targets provide the evidence. All 26 focused backup/restore tests passed. Real production recovery target/method, production owner recovery, real email and go-live remain separately gated; no occupied-slot USB replacement was performed.

Owner approved closing signup and restoring the fake-Development slot-2 set on isolated `jpzkpgmdzuynibsfooya` with the updated plan-and-confirm tool. Restore passed; independent permission comparison matched 242 objects and one synthetic Storage file matched USB bytes. Target counts: 103 Auth users, 103 profiles, 14 products, 81 movements; both USB sets reverified. No functions were deployed or email sent. App use on this new target and complete operational recovery remain unverified; tasks 34/35 stay open.

For completion of tasks 34/35, paused guarded restore target `asfaxplgqwslmmqbcvtl` and created empty Frankfurt test project `jpzkpgmdzuynibsfooya`. The updated tool's first read-only plan failed closed because the CLI wraps its project list; updated the parser and regression test, and all 11 restore tests and lint passed. The corrected read-only plan verified slot-2 backup and target identity; no restore or signup configuration occurred. Both retained USB sets were verified. The new target's signup must be checked and closed before restoring fake accounts; preserve all projects and USB sets.

Implemented locally the reviewed guarded restore planning changes: provider project identity/organization/region/status checks, backup and plan digests, exact confirmation and human safety acknowledgement, rechecked signup/anonymous settings, and explicit uncertain-database/partial-Storage failure reporting. Eleven local restore tests, scoped lint and PowerShell syntax passed. The new path has not been rehearsed live; external schedule isolation, source provenance and exclusive access remain human checks. No remote project, email or USB change occurred; tasks 34/35 remain unchecked.

Owner approved the empty replacement target approach in principle. Prepared `docs/operations/RECOVERY-TOOL-CHANGE-REVIEW.md` describing proposed read-only plan, independent provider identity checks, explicit confirmation, partial-restore handling, local tests and runbook changes. No operational tool changes or remote actions were made; tasks 34/35 remain open.

Prepared `docs/operations/OPERATIONAL-RECOVERY-PROPOSAL.md`: propose an explicitly approved empty replacement project, retaining existing target denials and a separate reviewed switch. The earlier same-set workflow checks plus guarded restore sign-in/stock evidence support task 35's representative usable-app criterion, but do not prove all integrations or production recovery; task 35 depends on still-open task 34. No implementation or target changes were approved by the proposal.

Prepared `docs/operations/OWNER-RECOVERY-RUNBOOK.md` and an evidence assessment in the slot-2 restore record, distinguishing the guarded target from the earlier workflow/recovery target and clearly marking the production recovery path unverified. Tasks 34 and 35 remain unchecked.

Owner confirmed restored Task 19 QR stock and history displayed correctly in the guarded preview; the target independently showed eight 4,000 m rolls, 44 movements and latest Receive from seven to eight. No stock changed.

Updated the backup guide and guarded-restore rehearsal record to distinguish the successful owner-run empty-slot backup and new guarded restore from unverified occupied-slot replacement and full operational recovery. Read-only guarded-target stock baseline: Task 19 QR has eight 4,000 m rolls and 44 movements; its latest movement is Receive from seven to eight. Browser stock/history confirmation is pending.

Owner reported signing in and completing MFA on guarded restore target `asfaxplgqwslmmqbcvtl`. Independent read-only checks confirmed a new successful `dev.owner.47599414` sign-in audit at 09:35 UTC and an `aal2` session created at that time. The guarded restore's remaining application and integration recovery checks are still open; tasks 34/35 remain unchecked.

With owner approval, deployed only fake-Development `username-login` (JWT verification off) to guarded restore target `asfaxplgqwslmmqbcvtl`. Local preview at `127.0.0.1:5173` serves that target; sign-in preflight allows its origin. Restored password and MFA use remain untested pending private owner sign-in. No other function, email, USB backup or production change occurred.

With owner approval, disabled public signup and restored normal fake-Development slot-2 set using the guarded tool to `PrintLab Suite Guarded Restore TEST ONLY` (`asfaxplgqwslmmqbcvtl`). The guarded run succeeded; independent permission capture matched the backup for 242 objects, the one synthetic Storage object independently matched USB bytes, and restored counts were 103 Auth users, 103 profiles, 14 products and 81 movements. Both retained USB sets reverified; no functions were deployed. Public signup and anonymous sign-in remain disabled. Application sign-in and full recovery on this target remain unverified; tasks 34/35 stay open. No cleanup, email or production change occurred.

Owner approved pausing slot-2 and creating a new empty isolated target without restoration. Pause request for `odrbsxryocpyuolrrejs` succeeded; last observed status PAUSING. New Frankfurt project `PrintLab Suite Guarded Restore TEST ONLY` (`asfaxplgqwslmmqbcvtl`) is active; read-only preflight found no app relations/functions, Auth users, Storage buckets/objects or Edge Functions. Public signup is enabled and anonymous sign-in disabled; signup requires separate review before restored data. Both USB sets reverified. `--no-psqlrc` was added to the guarded restore; eight local tests and lint passed. No restore, email, cleanup or production change occurred.

Added an isolated-test guarded restore prototype and synthetic local safeguards tests. It rejects known Development/reserved production targets, checks version-2 manifests, permissions and empty-target preflight, and refuses existing Storage bytes. Source identity is not attested by the backup manifest; Storage absence and upsert are not atomic, so exclusive target access is necessary. A live end-to-end rehearsal and provider-setting checks remain outstanding. No USB, remote target, deployment or cleanup was changed.

Owner confirmed that fake-Development writes were stopped throughout the 8 December backup. All 15 backup component tests passed outside the sandbox after two subprocess tests hit sandbox EPERM; scoped backup/rehearsal lint passed and both December USB sets reverified. The guide now records the restore sequence and identifies the existing restore scripts as disabled, target-pinned rehearsal drafts. Full reusable recovery and integration coverage remain open; tasks 34/35 stay unchecked.

Owner-approved fake-provider slot-2 outbox integration passed without email; the labelled synthetic delivered item and attempt records remain. Preflight found no pending outbox work, deployed email worker, email secret names, pg_cron/pg_net or matching public HTTP trigger; external schedulers were not independently ruled out. Real delivery and deployed worker remain unverified.

With explicit approval, slot-2 owner recovery functions and a synthetic-only key were configured; a synthetic owner replaced the restored owner binding on that test target. Full synthetic break-glass password/MFA recovery, pack replay and fresh sign-in passed, with audit evidence. One initial MFA-ready fixture was retained after its test process lost stdin; a second synthetic owner completed the test. Its binding and records remain, and the original restored owner's active pack record still exists. Synthetic secrets were not retained; keep the target quarantined. No Development, production, USB or email change occurred.

Owner approved deployment of four MFA-recovery functions and a retained three-account synthetic slot-2 test. One- and two-factor recovery, audit-gate and invalid/wrong-user denials, concurrent completion, replay denial and fresh sign-in passed; two completion audit events were confirmed. The designated-owner ID and username remained unchanged. Owner break-glass and broader restore acceptance remain open.

Owner approved deployment of three password/account functions and a retained synthetic test on slot 2. Managed user creation, AAL1 denial, password reset and replacement login, weak-password denial and capability replay denial passed; account and reset audit events were confirmed. Two labelled test accounts remain; the designated owner stayed `dev.owner.47599414`. MFA recovery and broader restore acceptance remain open.

After the owner clicked Sync now a second time for the restored synthetic offline receipt, the target remained at nine rolls, version 48, 47 movements and one synced result. This checks repeat sync of a completed item, not replay of an interrupted request.

Owner completed the approved isolated Task 19 QR Pick and offline Receive. Pick returned nine to eight rolls; while the offline receipt was pending, server stock stayed at eight and 46 movements. After owner reconnected, the receipt showed Synced; server showed nine rolls and 47 movements, with one linked synced offline result. Repeat Sync now remains untested; all three synthetic movements were retained.

Owner completed the approved isolated synthetic Receive for Task 19 QR. Verified stock increased from eight to nine 4,000 m rolls and product history from 44 to 45 movements, with one new Receive; Pick and offline sync remain to be tested.

Six rollback-only slot-2 security tests passed for history immutability, protected mutation, session isolation, technical events, outbox and notification recipients; test Auth users and history fixture were absent afterward. The Task 19 QR synthetic stock baseline is eight 4,000 m rolls, version 45, 44 movements. No persistent stock test was performed.

Owner screenshots confirmed restored synthetic substrate stock and movement history, including a latest Receive ending at eight rolls matching the stock card. A rollback-only immutable-history security test on the slot-2 target passed, and its synthetic product and movement were absent afterward. Broader restore requirements remain open.

The owner reported signing in with the restored Development owner password and authenticator code and provided a screenshot of the restored access-management user list. Read-only target checks found 103 Auth users, 103 profiles, four verified MFA factors and one Storage object; only username-login is deployed. Both retained USB backup sets passed manifest verification again. Full application/integration and recovery-function restoration remains open; no production change or cleanup was performed.

The owner approved adding `http://127.0.0.1:5188` to the isolated restore project's username-login origin list after its preview was blocked. The four original local origins were retained and all five passed preflight checks. Password and MFA verification still require the owner's private sign-in.

In fake-data `PrintLab Suite Slot2 Restore TEST ONLY`, public signup was disabled and only the Development-matching `username-login` function was deployed. Anonymous sign-in remains disabled; the email authentication provider was left unchanged. The restored `dev.owner.47599414` profile is active, is the designated owner, and has one verified MFA factor; actual restored password and MFA sign-in remain untested. `scripts/preview-slot2-restore.ps1` prepares a separate localhost preview for that test. The two existing USB backup sets were rechecked and preserved; no production release or cleanup was performed.

# 2026-12-11 — Local HERMA sign-out

- Added a bilingual sign-out control to the local HERMA Receive page for switching accounts without developer-console code. A confirmation explains that saved device drafts remain and unfinished forms are lost. Only the current browser session is signed out; an unconfirmed server sign-out is reported separately.
- Local checks: full Vitest suite 175 passed; focused HERMA page tests 7 passed; TypeScript check passed. The local preview responded on port 5174. Real-browser account switching remains for owner verification; no production or existing operational app was changed.

# 2026-12-11 — HERMA over-delivery denial

- Owner reported the fake-Development tester's synthetic over-delivery was denied. Read-only verification found the one-roll order still received 0 and remaining 1; stock remained 2 × 4,000 m and 1 × 3,500 m, with only the two previous movements, and no undelivered outbox records. The precise denial reason and receipt-batch count were not independently checked. Preserve any local draft and don't retry without a separate plan.

# 2026-12-14 — HERMA denial reason and next test

- The owner's screenshot confirmed the existing over-delivery draft is in review with `PRINTLAB_HERMA_OVERDELIVERY_REVIEW_REQUIRED`. A separate authenticated stale-mapping submission test is prepared for review in `docs/operations/HERMA-FAKE-DEVELOPMENT-REHEARSAL.md`; it has not been run. Preserve the existing review draft.

# 2026-12-14 — Stale-mapping submission verified

- A separate-profile fake-Development tester submission after synthetic mapping version 5 changed to 6 showed `PRINTLAB_HERMA_MAPPING_CHANGED` in review. Server stock stayed at 3 × 4,000 m and 1 × 3,500 m, with movements 220–222, two batches and no undelivered outbox records. The first attempt had already produced movement 222 before the mapping update through a shared-profile session; retain that evidence and both browser profiles' drafts.

# 2026-12-14 — New-width permission denial proposed

- Prepared a fake-Development 335 mm synthetic new-width denial test for owner review. The tester lacked `inventory.products_manage` on read-only check, mapping version 6 had no 335 mm member, and the proposed TEST ONLY product name did not exist. The test has not been run; retain existing drafts and evidence.

# 2026-12-14 — New-width permission denial verified

- The fake-Development tester reported `PRINTLAB_PERMISSION_DENIED` for a 335 mm synthetic new-width receipt. Read-only checks found no proposed product, 335 mm mapping or new-width result; mapping version 6, existing stock, movements 220–222, two batches and outbox were unchanged. Retain local review drafts and evidence.

# 2026-12-14 — Replacement receipt proposed

- Prepared a fake-Development replacement receipt after cancellation `fadda8fb-c54c-4fb9-8c19-ccf677802453`, verified with no receipt under that draft ID. Proposed fresh synthetic 1 × 4,000 m no-order receipt would increase existing 4,000 m stock from 3 to 4, retaining all evidence. This plan has not been run.

# 2026-12-14 — Replacement receipt verified

- Fake-Development synthetic replacement draft `6d50297c-0499-4d9e-b7c7-a9d43be83592` created one receipt and movement 223, +1 × 4,000 m, by `dev.inventory.receive`; stock is 4 × 4,000 m and 1 × 3,500 m. Successful audit, original cancellation and unchanged outbox verified. The association to the cancellation is procedural and retry idempotency for this receipt remains untested. Retain all evidence.

# 2026-12-14 — Replacement retry proposed

- Prepared a rollback-only fake-Development retry of replacement draft `6d50297c-0499-4d9e-b7c7-a9d43be83592`, using its exact server-retained capture and simulated original-session claims; expected original movement 223 and unchanged stock/evidence/outbox. It has not been run and does not purport to test a live browser authentication session.

# 2026-12-14 — Replacement retry verified

- The approved rollback-only fake-Development retry used the exact server-retained replacement capture with simulated original-session claims. The server returned synced with existing movement 223; in-transaction assertions and post-rollback reads confirmed unchanged stock, movements, batches, cancellation and outbox. This does not verify a live-browser authentication or retry flow.

# 2026-12-14 — Changed-order receipt test proposed

- Prepared a fake-Development offline order-conflict test for review: new synthetic two-roll order, offline one-roll draft, separate-manager notes edit and expected `PRINTLAB_OFFLINE_ORDER_CHANGED` without stock movement. The new order, notes edit, history, audit and local draft would persist. The test has not been run.

# 2026-12-14 — Changed-order denial verified

- Fake-Development offline order-linked draft showed `PRINTLAB_OFFLINE_ORDER_CHANGED` after synthetic order `fc444361-46b9-4bd0-a8db-254fd4aa5b51` was edited from version 1 to 2 in a separate manager profile. Order stayed 0 received/2 remaining, no linked receipt, stock and movements 220–223 unchanged, and no undelivered outbox records. Preserve the local review draft and evidence.

# 2026-12-14 — Operation-ID conflict proposed

- Prepared a rollback-only fake-Development conflict test for review: use replacement draft `6d50297c-0499-4d9e-b7c7-a9d43be83592`, alter only the first roll count in an in-memory copy, and expect `PRINTLAB_OPERATION_CONFLICT` with no persistent changes. Simulated session claims do not establish live-browser behavior. Not yet run.

# 2026-12-14 — Operation-ID conflict verified

- Approved rollback-only fake-Development test submitted an in-memory altered count with the existing replacement draft ID and simulated original-session claims. The server returned `PRINTLAB_OPERATION_CONFLICT` (22023); scoped records were unchanged inside the transaction and post-rollback checks confirmed the baseline. This was not a live-browser authentication check.

# 2026-12-14 — Mixed-length validation test proposed

- Prepared a rollback-only fake-Development mixed-length invalid-row test for owner review. A new synthetic draft ID and in-memory capture would use 1 × 4,000 m followed by invalid 0 × 3,500 m; expected `PRINTLAB_INVALID_HERMA_BATCH` and no changes. The implementation validates every row before writing, so this tests prevalidation rather than a failure after the first write. Not yet run.

# 2026-12-14 — Mixed-length prevalidation verified

- Approved rollback-only fake-Development invalid-row test used a new synthetic draft ID, a valid 1 × 4,000 m row, invalid 0 × 3,500 m row and simulated tester/session claims. The server returned `PRINTLAB_INVALID_HERMA_BATCH` (22023); scoped records remained unchanged inside and after rollback. This verifies prevalidation, not a mid-write rollback or live browser.

# 2026-12-14 — HERMA Pages phone preview published

- At the owner's request published fake-Development static build commit `28e6d26d38685445e46068900a4fc5dce4335217` to public `codex/phone-preview`. All 11 served files matched the build, Pages returned 200 and Development sign-in CORS preflight accepted the Pages origin; 175 local tests passed. GitHub `main` and production were not changed. Workspace source changes are not synced; physical-phone sign-in and barcode scan remain unverified. Preserve browser drafts.

# 2026-12-14 — HERMA phone scan verified

- Owner reported the public fake-Development Pages preview on their phone scanned physical HERMA EAN `4016289176899` and displayed the mapped TEST ONLY HERMA PP product at 333 mm. Read-only server check found no product movements since 10 December; stock was 4 × 3,900 m and 1 × 3,450 m. No receipt was confirmed. This is one scan and lookup, not broad phone or offline acceptance.

# 2026-12-14 — Phone offline receipt test proposed

- Prepared a fake-Development phone offline/reload/sync test for owner review using physical-label mapping `4016289176899` to the 333 mm TEST ONLY product. Proposed +1 × 3,900 m would change that group from 4 to 5; stock, batch, movement, audit and phone draft evidence would be retained. No receipt has been submitted under this plan.

# 2026-12-14 — Phone offline HERMA sync verified

- Owner reported the approved phone receipt remained pending through offline reload and showed synced after reconnection. Server baseline was unchanged offline; afterward batch `865ecb67-a6a1-467b-b79b-2f04c2c7e4e5` and movement 224 added 1 × 3,900 m, giving 5 × 3,900 m and 1 × 3,450 m. The batch and successful audit were attributed to Development owner `dev.owner.47599414`; outbox unchanged. Preserve phone draft and evidence. Phone receipt replay was not tested.

# 2026-12-14 — Phone handoff test skipped by owner

- Owner chose to skip a separate phone manager-handoff test, crediting the successful PC manager handoff and phone offline save/reload/sync. Phone account-switching and phone handoff were not directly tested; preserve that limitation.

# 2026-12-14 — Phone barcode repeatability

- Owner reported five phone scans of the same physical HERMA label all produced `4016289176899` and the correct TEST ONLY 333 mm product. Read-only checks found stock 5 × 3,900 m and 1 × 3,450 m, movements 208–211 and 224, four batches and unchanged outbox; no receipt was confirmed during scans. This evidence is limited to that phone and label.

# 2026-12-14 — HERMA session-security test proposed

- Reviewed the installed fake-Development Suite session guard and prepared a rollback-only test for review: assert the existing synthetic tester session is authorized, insert a transaction-local Suite revocation, then expect a new in-memory HERMA receipt to fail with `PRINTLAB_PERMISSION_DENIED`; rollback and verify all evidence and revocation state. Simulated claims do not prove actual provider token expiry or revocation; those remain separate gaps. Not yet run.

# 2026-12-14 — Suite revoked-session HERMA guard verified

- Approved rollback-only fake-Development test verified synthetic tester/session claims authorized before a transaction-local Suite revocation, then denied the new in-memory HERMA receipt with `PRINTLAB_PERMISSION_DENIED` (42501). Scoped records stayed unchanged and post-rollback checks found no persisted revocation. Simulated claims do not verify actual provider token expiry or provider revocation.

# 2026-12-14 — Real expired-token check proposed

- Prepared a fake-Development real-provider expired access-token check for review. Proposed separate browser profile/session for existing synthetic tester, no-write positive control, transient-only capture of actual signed token, wait past its genuine expiry, then direct invalid-payload HERMA RPC expecting gateway HTTP 401; retain session/context and non-secret evidence. No account, token setting, existing draft or production change is proposed. Exact helper and compatibility still require review; the test has not run and does not establish provider revocation behavior.

# 2026-12-14 — Expired-token helper prepared

- Owner approved the real-provider expired-token plan. Prepared `tmp/herma-expired-token-check.js`; local simulated expiry, wrong-account and ambiguous-401 checks passed without token logging. Fake-Development stock and outbox baseline unchanged. Awaiting owner sign-in to a new isolated browser profile; no real expired-token request has been made.

# 2026-12-14 — Local HERMA interface polish

- Using the installed Impeccable and PrintLab brand-compliance guidance, reviewed the existing HERMA Receive screen and applied scoped local styling for clearer primary actions, labels and form fields, 44 px controls, keyboard focus, draft wrapping and small-screen spacing. Receipt and authorization behavior were not intentionally changed. Focused HERMA interaction tests passed (3 files, 12 tests); app TypeScript, lint and a temporary project-path Vite build passed. Rendered desktop/phone visual inspection remains outstanding because computer use was not used. No deployment, production or existing operational app change.

# 2026-12-14 — Local app-wide interface consistency pass

- At the owner's request, used Impeccable and PrintLab brand guidance to add shared screen-only operational control styling across inventory, dashboard, access and management pages: consistent buttons, inputs, labels, focus, wrapping and touch sizes. The existing graphite/cyan tokens, module-specific styles and print layouts remain in place. Corrected shell page titles for routes that previously displayed Home, including English/Danish order title regression coverage, and allowed the desktop sidebar to scroll on short screens.
- Full Vitest suite passed (56 files, 176 tests), app TypeScript, lint and temporary project-path Vite build passed; Vite reported its existing large-bundle warning. No browser/computer-use visual inspection was performed, so screen-by-screen visual and responsive acceptance remains open. No deployment, production or existing operational app change. Existing unrelated workspace changes were preserved.

# 2026-12-14 — Inventory catalogue dialogs

- At the owner's request, replaced the below-list Add/Edit forms for substrates and coatings with native modal dialogs. Dialogs autofocus a field, provide cancel/Escape and focus restoration, keep save errors inside, prevent dismissal while saving, and use viewport-bounded scrolling and the existing PrintLab theme. Catalogue Receive/Pick forms now also open as dialogs; after an uncertain attempted movement, Escape cannot dismiss the retry state. QR and other existing inline uses retain their existing behavior.
- Full Vitest suite passed (56 files, 178 tests), including dialog focus, cancellation, save-error placement and uncertain receipt retry; TypeScript, lint and temporary project-path Vite build passed. Real desktop/mobile visual and native-dialog checks remain unverified because computer use was not used. No deployment, production or operational-app changes; existing user changes and browser drafts preserved.

# 2026-12-14 — Long-list action navigation

- Continued the local Impeccable review: choosing an order, notification recipient, technical recipient or label preset now brings its existing editor or review panel into view and moves keyboard focus to it. Panels retain their current confirmation, permission and uncertain-retry behavior, with a scroll margin for small and large screens. Catalogue dialogs remain as previously recorded.
- Full Vitest suite passed (56 files, 178 tests), including focus checks for order and preset editing; the local production build passed with a large-bundle warning. Rendered desktop/mobile inspection remains outstanding; no computer use, deployment or production changes.

# 2026-12-14 — Label Calculator navigation

- At the owner's request, exposed the existing Label Calculator route in the local desktop and mobile navigation, with English and Danish labels. Preset management remains protected by its existing permission gate. Focused shell tests and the local build passed; rendered mobile and desktop checks remain outstanding. No deployment or production change.

# 2026-12-14 — Label preset pop-up

- At the owner's request, moved new and edited label preset forms into the existing local modal pattern, with focus return, cancellation and save-error visibility. Existing protected access and versioned save behavior are retained. The 18 focused calculator tests and local build passed; visual desktop and mobile checks remain outstanding. No deployment or production change.

# 2026-12-14 — Pop-up review and expired-token result

- The owner confirmed the label preset pop-up works. A source review identified purchase-order editing and notification/technical-recipient editing as remaining long-list actions that currently focus inline forms and could benefit from dialogs. Their review and uncertain-result retry states need to remain intact. Stock count and HERMA receive are multi-step workflows rather than simple list-item editors; no further UI code was changed in this review.
- The owner supplied a screenshot of the real expired-token helper: the read-only positive control passed, then the delayed request returned HTTP 400 and the helper reported INCONCLUSIVE. The response body was not shown. This does not establish gateway expiry enforcement or successful receipt; the earlier rollback-only Suite-revocation result remains separate.

# 2026-12-14 — Order and recipient edit dialogs

- At the owner's request, existing purchase-order, inventory-recipient and technical-recipient editing now opens in local dialogs. Review and confirmation remain within the edit dialog; attempted uncertain saves remain available for retry and cannot be dismissed with Escape. Creation and order closing retain their existing inline workflows and protected access.
- Full Vitest suite passed (56 files, 182 tests), including recipient cancellation and uncertain order/recipient retries. Local TypeScript/build and lint passed; rendered desktop and mobile checks remain outstanding. No deployment, production changes or email activation.

# 2026-12-14 — Order dialog spacing

- Owner screenshots showed the recipient edit dialog with spacing and the order edit dialog with fields against its edges. Applied the existing form container styling to the order dialog locally; the three focused order tests and local build passed. Owner visual recheck, including mobile, remains outstanding. No deployment or production change.

# 2026-12-14 — Order dialog mobile visual check

- The owner confirmed the corrected order edit pop-up looks good at mobile size. This is owner-reported visual evidence; saving and desktop or physical-device checks are not inferred from that report. Next check: inspect the recipient edit pop-ups at mobile size without saving. No deployment or production change.

# 2026-12-14 — First production roadmap

- Prepared `docs/operations/FIRST-PRODUCTION-ROADMAP.md` as a six-phase owner-facing tracker. It credits existing synthetic evidence, identifies the Die Cut Designer / Die Library implementation and data reconciliation assessment as the largest known planning uncertainty, and retains separate real-data and production-release approvals. No release date is committed; no production changes or deployment.

# 2026-12-14 — Die integration assessment

- Reviewed D-040/D-053/D-054/D-055/D-165, the characterized legacy designer and Papirlager interface inventory against the Suite router and feature tree. The local legacy PrintLab-App checkout reports approved revision `3d4ca9b`; no Suite die designer/library route or feature was found in the inspected source. Papirlager export format, record identifiers, count, quality and file availability remain unverified. Updated the first-production roadmap with implementation, reconciliation, acceptance and explicit authority/cutover gates; no application, data, production or deployment changes.

# 2026-12-14 — Cross-device developer handover

- Prepared `docs/operations/DEVELOPER-HANDOVER.md` and updated the README and empty environment-variable example for a fresh clone. Release and real-data approval gates remain unchanged. Review validation and the Git state at handover time; ignored credentials, browser drafts, databases and backup media are not transferable through Git.

# 2026-12-15 — Proposed die integration and reconciliation

- Prepared `docs/operations/DIE-INTEGRATION-REVIEW.md` for owner review using D-040 and the legacy designer contract. Proposed shared persistence, security boundaries, synthetic matching and tests; permissions, offline behavior, profiles, files and import policy remain open and unapproved. No implementation, source data, deployment or production change.

# 2026-12-15 — Die records created from scratch

- D-176 records the owner's decision to create die records from scratch and not import legacy die records, designer data or files, superseding the earlier die-import/reconciliation plan. The owner approved the recommended access, offline-draft, profile and file direction; exact security, permissions, file limits and implementation remain to be reviewed. Requested die-plate association with label presets; cardinality and calculation behavior remain undecided. Prepared `docs/operations/DIE-IMPLEMENTATION-SCOPE.md` with options, slices and tests; no implementation, deployment or production changes.

# 2026-12-15 — Active plate per label preset

- D-177 records the owner's choice of one active die plate per label preset. Optionality, sharing the same plate across presets, permission and replacement rules, and any effect on calculations remain undecided. No implementation or production changes.

- The owner subsequently confirmed that the association is optional, a plate cannot be active on multiple presets, and it has no effect on calculator values or calculations. D-177 and the scope have been updated; assignment permissions and replacement/archiving behavior remain open.

- The owner further specified that ordinary operators may remove an active plate and activate a replacement without administrator permission. D-177 and the implementation scope record this; the combined damaged-plate discard/quantity workflow and archived/unavailable handling remain undecided. No implementation or production changes.

- The owner confirmed that replacing a damaged plate must record its discard and reduce its usable quantity. D-177 and the implementation scope now record this; the exact replacement flow, same-type spare handling and failure safeguards remain to be specified. No implementation or production changes.

- D-178 records the owner's approval of the no-replacement discard, atomic link removal, stale/error/idempotent-retry safeguards and authorized online operation. The owner also requires an in-app purchase alert when usable quantity drops from one to zero. The implementation scope and test matrix are updated; no implementation or production changes.

- D-179 records approval of the same-type spare replacement flow and requires a persistent in-app purchase alert also on 2→1, independent of the configured threshold. Alert acknowledgement/resolution/repeat behavior remains to be designed. Scope and tests updated; no implementation or production changes.

- D-180 records approval of the die purchase-alert lifecycle and the owner's requirement to follow the affected plate's own threshold. Purchase alerts resolve on receipt of the ordered quantity while a low-stock warning remains at or below that die's threshold. Ordering/receipt permissions and cancelled-order handling remain open. No implementation or production changes.

- D-181 records owner approval of separate die-purchasing and die-receipt access, named status viewing, reviewed/audited order edits, reasoned cancellation or remainder closure, preserved partial receipts and safe concurrent/retry handling. Exact permission codes and MFA remain for implementation design. Scope and tests updated; no implementation or production changes.

# 2026-12-15 — Expert developer handoff

- Updated `docs/operations/DEVELOPER-HANDOVER.md` to reflect D-176–D-181, no die-data import, critical plate/order/alert rules, open architecture and security decisions, and the fact that the new die documents are local uncommitted changes beyond the previously pushed `86171ed` checkpoint. No commit, push, deployment or production change is authorized by this handoff.
