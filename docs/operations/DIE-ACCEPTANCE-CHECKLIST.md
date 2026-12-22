# Die Library acceptance checklist (slice 7)

Prepared 2026-12-17 under D-202. This tracks what has been proven for the Die
Cut Designer and Die Library and what still needs an owner-led run. It is not
authorization to apply migrations, deploy the upload function, use real data or
release. Use only labelled synthetic dies, presets and files.

## Evidence already collected (local only)

- [x] **Database rules.** The slice 3–6 tests plus the lifecycle story pass
  together on the local synthetic PostgreSQL in one rolled-back transaction:
  `scripts/test-herma-local-postgres.ps1 -Action die-acceptance`. Each slice
  had deliberately broken rules that made its tests fail.
- [x] **Lifecycle and audit.** `die_lifecycle.test.sql` takes one die through
  profile entry, creation, mounting on a preset, a damaged plate with the
  spare, the purchase alert, a supplier order, two partial receipts, a design
  save, a file upload and archive, plate removal and archiving. It checks
  stock, alert and order state at every step, the complete die history and the
  exact 13 audit events in order. Swapping the file archive/restore audit codes
  made it fail.
- [x] **Concurrency.** `scripts/test-die-races-local.ps1` runs seven two-session
  races against a disposable copy of the local synthetic database (dropped
  after a pass). The second session always starts while the first is still
  uncommitted:

  | Race | Result |
  | --- | --- |
  | Same receipt retried (same request id) | Both calls return the same receipt; plates added once |
  | Two receipts for the same order | One succeeds; the other gets “changed by someone else”; plates added once |
  | Two plates mounted on one preset | One succeeds; the other gets “already assigned” |
  | Two damaged-plate reports | One succeeds; quantity drops once |
  | Two orders on one alert | One order; the other gets “changed by someone else” |
  | Two same-name file uploads | Both kept, as versions 1 and 2 |
  | Design save against archive | One succeeds; the other gets “changed by someone else” |

  Eight succeeded audit events and none for refused attempts. Removing the
  order row lock made the double-receipt race fail (the database constraint
  then stopped over-receipt with an unexplained error).
- [x] **Backup coverage.** The die tables live in `app_private`, which the
  backup and permission checks already cover. The Storage export enumerates
  every bucket and folder; a new test proves the private `die-attachments`
  bucket and its `<die>/<operation>.<ext>` files are exported (27 backup and
  restore script tests pass). No USB set was touched and no restore was run.
- [x] **Screens.** Library, die details (alerts, order, files), new die,
  machine profiles, record designer and My drafts show no horizontal overflow
  at 375 px; English and Danish text checked; unit tests cover permissions,
  stale saves, uploads, drafts and the stale-draft review.

## Fake Development rollout — 2026-12-17 (D-203)

- [x] The four die migrations are applied to `PrintLab Suite Development`
  (`wfthuzatvwvcfyszyogu`) one at a time, each in a transaction, recorded in
  its migration history under the file versions `20261217090000`,
  `20261217140000`, `20261217180000` and `20261217220000`. Preflight found no
  die objects; afterwards the six die permissions, the private
  `die-attachments` bucket (20 MB; PDF, PNG, JPEG, WebP) and the
  `die_attachments_read` Storage policy exist.
- [x] All five die test suites, including the lifecycle story, pass against
  Development in one rolled-back transaction; afterwards no dies, profiles,
  files, objects, test users or die audit events remain.
- [x] `die-attachment-upload` is deployed (server-side bundling, JWT
  verification on, existing allowed-origins secret unchanged). Probes with no
  user session: the anon key is refused with `PERMISSION_DENIED` (401), a
  foreign origin gets 403, GET gets 405, no token is stopped at the gateway.
  This shows the function boots; an authenticated upload is still unproven.
- [x] Security and performance advisors list no die-related warnings; the 16
  remaining warnings are the existing intentional protected functions and the
  D-128 password-screening setting.
- Before the 2026-12-21 run (below), Development held no die records or
  files; it now holds that run's made-up data. On 2026-12-17 the owner
  published the machine profiles (press "HP Indigo WS6600" v1, finisher
  "DC330 MINI" v2); these are real machine values, not customer data, and
  stay in place. The one real die entered by mistake that day was removed
  (see `docs/MEMORY.md`).

## Open findings

1. **Storage read policy is not restored — resolved 2026-12-21.** *The
   hosted die restore rehearsal re-created and verified the policy on
   `PrintLab Suite Die Restore 2 TEST ONLY`; a signed-in owner downloaded a
   die file there and a signed-out visitor was refused. See "Die restore
   rehearsal — 2026-12-21" below.* Original finding (confirmed 2026-12-17): The pinned
   Supabase CLI 3.2.0 export templates (hashes unchanged) were read from fake
   Development without their connection lines. The schema export passes
   `--exclude-schema` with `storage`, so the `die_attachments_read` policy on
   `storage.objects`, the project's only Storage policy, is not backed up. The
   data export does include `storage`, so the bucket row (private, 20 MB,
   allowed types) and object metadata return, and the guarded restore
   re-uploads the files; `app_private.die_has_session()` is in the schema
   export. After a restore, signed-in users could not create download links
   until the policy statement from `20261217220000_die_attachments.sql` is
   applied again. **Fix built (D-204), hosted proof pending:** the guarded
   restore now re-creates and verifies the reviewed policy inside its
   database transaction. Local synthetic checks pass; the next owner-approved
   test restore must confirm it on a hosted target and that a signed-in user
   can create a die file download link there. The proposed steps are in
   `DIE-RESTORE-REHEARSAL-PLAN.md` (not yet approved).
2. **Authenticated upload — resolved 2026-12-21.** A signed-in owner session
   on `http://localhost:5173` uploaded a made-up PDF and PNG to fake
   Development through `die-attachment-upload`; both were registered with
   matching sizes and types and audited, and a text file renamed to `.pdf`
   was refused. See the run below.
3. **Machine-profile values.** Every press, finisher and cylinder value is
   entered by hand. Before production use, compare them with the D-040
   baseline (317 mm / 980 mm; 200Z 635.0 mm; 190.5–520.7 mm; 558.8 mm).
4. **Physical quantities (D-176).** Opening quantities of real dies must be
   counted physically; the transition from Papirlager's die section needs a
   separately agreed plan.
5. **Wording.** Danish and English alert, conflict, file and draft messages are
   provisional until the owner approves them.

## Starting the owner-led run

1. Serve the app at `http://localhost:5173` or `http://127.0.0.1:5173` (launch
   configuration `printlab-suite-dev-5173`). Development's upload function
   only accepts the origins in its existing `PRINTLAB_ALLOWED_ORIGINS` secret;
   a probe on 2026-12-17 showed port 5173 accepted and port 5175 refused, so
   uploads from the 5175 dev server would fail. The secret was not changed.
2. Sign in as the Development owner with MFA. The owner account already holds
   all six `dies.*` permissions; no other account holds any (read-only check
   2026-12-21).
3. In Access management, give a second made-up account die access and leave
   a third without any, for the access checks and the restore test. Each
   change is audited; removing the last account manager stays blocked.
4. The machine profiles are already published; do not change them for the
   run. Create dies with **New die** (design-first, D-205): design the plate,
   then enter the name, WINK number, opening quantity and threshold. Use
   made-up names (`TEST die 1`, `TEST die 2`) and made-up WINK numbers only.

## Remaining owner-led acceptance

Use made-up dies, WINK numbers and files only. On 2026-12-17 the first run
entered one real die with real files; with the owner's approval it was
permanently removed from fake Development (see `docs/MEMORY.md`), so the run
starts again from made-up dies.

Leave the run's synthetic data in place afterwards: it becomes the backup for
the die restore rehearsal. Before finishing, check it covers the list in step 1
of `DIE-RESTORE-REHEARSAL-PLAN.md` (two labelled test dies, one archived; a
machine profile; a plate assignment and a discarded plate; an order with a
partial receipt; a PDF and a PNG with one archived; a user with die read access
and one without).

The die migrations and upload function are on fake Development (D-203). Use
synthetic users and data only; creating persistent synthetic accounts or
fixtures there follows the usual owner approval.

- [ ] Sign in as differently permitted synthetic users on a desktop PC and a
  phone; confirm each sees and can do only what D-182 allows, and that MFA is
  required for records, settings and orders. *Partly done 2026-12-21: owner
  and `dev.inventory.receive` on desktop (screens only); phone, the
  no-permission account and the MFA prompts remain.*
- [x] Create a synthetic die, mount it on a synthetic preset, report a damaged
  plate, order and receive replacements; check the Label Calculator shows the
  plate and the alert moves through Needs ordering, Ordered and Resolved.
  *Done 2026-12-21 (run below).*
- [ ] Upload a real-looking PDF and image, a renamed non-image and a file over
  20 MB; confirm only the valid files are accepted, versions are kept and the
  download link works and expires. *Partly done 2026-12-21: PDF and PNG
  accepted, renamed text file refused, link issued; the over-20 MB file,
  opening the downloaded file and link expiry remain.*
- [ ] Save a personal draft on one device, change the record on another, and
  confirm the stale review appears before submitting.
- [ ] Try two people receiving the same order at the same time from two
  devices.
- [x] Run the normal backup on fake Development, confirm the die tables and
  files are in the set, and resolve open finding 1. *Done 2026-12-21: see
  "Die restore rehearsal — 2026-12-21".*
- [ ] Review the audit and history views for the session. *The die history
  views and a read-only audit count were checked on 2026-12-21; the owner's
  review of the audit view remains.*

## Run on fake Development — 2026-12-21

Driven by Claude in the browser pane at `http://localhost:5173`, with made-up
data only. The owner signed in each account (with MFA) and typed no other
values; Claude did not handle any password or code. The owner's own
acceptance of the screens still remains.

1. **Accounts.** `dev.inventory.receive` was given `dies.designs_edit`,
   `dies.plates_operate` and `dies.receive` (its two other permissions
   unchanged; no MFA prompt, since the owner session was already verified).
   `dev.catalogue` keeps no die permissions.
2. **`TEST die 1`** (`TEST-0001`) created with the design-first New die: a
   made-up 50 × 30 mm label, 2 across × 4 around, on the published profiles;
   Continue showed the details step with the design summary; opening quantity
   2, threshold 1. Assigned to the preset "TEST ONLY - Standard Label". A
   damaged plate with the spare kept took it from 2 to 1 and opened the
   purchase alert (Needs ordering, Low stock). An order for 2 plates
   (`TEST-ORDER-1`, expected 15/01/2027) showed Ordered; a receipt of 1 took
   it to 2, above the threshold, so the alert shows No longer needed with 1
   plate outstanding and the order open (D-193, D-197). The Label Calculator
   shows "Die plate: TEST die 1 (WINK TEST-0001)" for that preset.
3. **Files on `TEST die 1`.** A made-up PDF ("TEST dieline", 580 bytes) and
   PNG ("TEST sketch", 274 bytes) were uploaded as version 1 each; the PNG
   was archived with a reason. A text file renamed to `.pdf` was refused
   ("the file must really be the type its name says"). Download issued a
   signed link to Development Storage; the browser pane blocks the window it
   opens, so opening the file was not checked.
4. **`TEST die 2`** (`TEST-0002`), opening quantity 1, threshold 1: the alert
   opened at creation; an order for 1 (`TEST-ORDER-2`) and its full receipt
   took it to 2 and resolved the alert; then the die was archived with a
   reason.
5. **Access, `dev.inventory.receive` (screens only).** Sees Remove from
   preset, Damaged plate, Archive, Add file, Download, Archive file and
   Confirm receipt. No New die or Machine profiles links; `#/dies/new` and
   `#/dies/profiles` show the protected-function sign-in message; Correct
   quantity, Change threshold, Change order and Close remainder are hidden;
   the free designer has no "Create die from this design". No change was made
   as this account. `dev.catalogue` was not checked (no password available;
   the owner considers it a test account only).
6. **Read-only database check afterwards.** Two dies (`TEST die 1` active, 2
   plates, preset assigned; `TEST die 2` archived, 2 plates); movements:
   opening, discard and receipt for die 1, opening and receipt for die 2;
   alerts: die 1 `no_longer_needed`, die 2 `resolved`; orders: die 1 1 of 2
   `open`, die 2 1 of 1 `received`; two receipts; two file rows (PDF active,
   PNG archived) and two Storage objects with matching types and sizes;
   `dies.*` held only by the owner (6) and `dev.inventory.receive` (3); 14 of
   14 die triggers enabled; audit total 962 (from 948): one sign-in, one
   permission change and twelve die actions, all `succeeded`. This covers the
   restore data list in `DIE-RESTORE-REHEARSAL-PLAN.md` step 1.

## Die restore rehearsal — 2026-12-21

Owner-approved, step by step, following `DIE-RESTORE-REHEARSAL-PLAN.md`. Made-up
data only; the owner ran the backup and restore commands, typed every
confirmation and entered the Storage service key and MFA code; Claude handled
no password, key or code. Production stayed paused and untouched.

1. **Backup.** The owner's backup settings file from 2026-12-08 could not be
   found, so a new one (no secrets) was written outside the repository and
   bound to the `PRINTLAB` drive the owner confirmed. The first backup
   (`backup-4da4f4ec-…`) verified and held all die rows and both die files
   byte-for-byte, but see finding 6. After the fix, the owner's backup
   `backup-407650b8-5e11-43e1-8047-23e541740227` replaced it in December
   slot 3; slots 1 and 2 were kept and all three sets verify.
2. **First target.** `PrintLab Suite Die Restore TEST ONLY`
   (`vytbxksoffhzfaaxhvop`) was created empty with signup disabled. The first
   restore stopped at the permission snapshot check and rolled back
   (finding 6); a rolled-back diagnostic located the cause. The second
   restore committed the database but stopped at the Storage step with one of
   three files uploaded (finding 7). The owner paused this project; it keeps
   that partial state for reference.
3. **Second target.** `PrintLab Suite Die Restore 2 TEST ONLY`
   (`svtuprupkfyljyxcdusv`, `eu-central-1`) was created empty, signup and
   anonymous sign-in disabled. A rolled-back full database run passed, the
   read-only plan passed, and the owner's restore of `backup-407650b8-…`
   finished "Database and 3 Storage objects restored and verified".
4. **Database check (read-only, target compared with Development).** Equal:
   85 relations, 277 functions, 33 tables with row security, 14 of 14 die
   triggers enabled; 103 users, 4 MFA factors, 964 audit events (24 die);
   2 dies (1 archived), 3 die history rows, 5 movements, 1 assignment (2
   history), 2 alerts (6 events), 2 orders (4 history), 2 receipts, 2 files
   (1 archived, 3 events), 2 machine profiles (3 versions); the six die
   permission definitions and who holds them. `die_attachments_read` exists:
   `SELECT`, permissive, `authenticated`, same condition as Development. The
   `die-attachments` bucket is private with the 20 MB limit and four types.
   All 1,458 grants equal the backup's snapshot. The target's migration
   history is empty, as expected: later migrations to a restored project must
   be applied by file, not `db push`.
5. **Files.** All three restored objects are byte-identical to the backup;
   the die PDF and PNG keep `application/pdf` and `image/png`. With only the
   public key, a download link and a direct read of each die file are
   refused.
6. **App check.** With the owner's approval only `username-login` (JWT
   verification off) and `die-attachment-upload` (on) were deployed, as on
   Development, and `PRINTLAB_ALLOWED_ORIGINS` set to `http://127.0.0.1:5173`
   only. The first deploy failed to bundle because `supabase-js` 2.121.0 had
   been published seconds earlier; the unchanged code deployed four minutes
   later. Probes: upload refused without a sign-in, with only the public key,
   as `GET` and from a foreign origin; login answers only the local origin.
   A local build in a private, uncommitted mode pointed at the target. The
   owner signed in; `TEST die 1` showed its plates, preset, alert, open order
   and its full 15-entry history; Download created a link on the target and
   returned the 580-byte PDF with the original SHA-256; the sketch shows as
   archived and `TEST die 2` as archived with 2 plates. After sign-out the
   library shows only the sign-in message. The target's audit log gained one
   event, the owner's sign-in. A signed-in user without die permissions was
   not tried on the target (optional in the plan).
7. **Paused.** The owner paused `svtuprupkfyljyxcdusv` afterwards (confirmed
   inactive read-only); Development is the only active project.

### Findings from the rehearsal

6. **Backup recorded die sequence rights wrongly — fixed locally.** The
   permission snapshot query used `acldefault('S', …)` (a foreign server) for
   sequences that never had explicit rights, so the 7 die history sequences
   were recorded with `postgres` USAGE only instead of SELECT, UPDATE and
   USAGE. The restore's final check correctly refused. Fixed to `'s'` in
   `scripts/backup-permissions.mjs`, with a regression test. Backups taken
   since the die module (2026-12-17) with the old code cannot pass the
   restore check; the only one, `backup-4da4f4ec-…`, was replaced.
7. **Restore uploads lost their file type — fixed locally.** The restore
   passed the type as an option but sent each file as an untyped `Blob`;
   `storage-js` sends a `Blob` as form data and ignores that option, so files
   arrived as `application/octet-stream` and the `die-attachments` bucket
   refused them. The `Blob` now carries the recorded type in
   `scripts/restore-guarded.mjs`, with a test.
8. **Side observation — fixed 2026-12-22 (D-206).** On Development,
   `public.inventory_order_history_id_seq` also grants `anon` and
   `authenticated` SELECT, UPDATE and USAGE, unlike the other sequences. It
   only allows drawing or resetting a counter value, not reading or changing
   data. Migration `20261222090000_revoke_order_history_sequence_rights.sql`
   removes them, and `sequence_client_rights.test.sql` guards all sequences.
   Applied to Development with owner approval; the sequence now grants only
   `postgres` and `service_role`.
9. **Test runner quirk (pre-existing).** `npm test` reports
   `scripts/restore-storage-policies.test.mjs` as failed because it uses
   Node's test runner, so vitest finds no suite and the die-legacy tests are
   skipped; run directly, its tests pass.
