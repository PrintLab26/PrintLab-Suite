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
- Development holds no die records or files. On 2026-12-17 the owner
  published the machine profiles (press "HP Indigo WS6600" v1, finisher
  "DC330 MINI" v2); these are real machine values, not customer data, and
  stay in place. The one real die entered by mistake that day was removed
  (see `docs/MEMORY.md`).

## Open findings

1. **Storage read policy is not restored (confirmed 2026-12-17).** The pinned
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
2. **Authenticated upload unproven.** `die-attachment-upload` is deployed
   to fake Development and its denial paths answer correctly, but no signed-in
   upload has run yet. It is part of the owner-led run below.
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
  required for records, settings and orders.
- [ ] Create a synthetic die, mount it on a synthetic preset, report a damaged
  plate, order and receive replacements; check the Label Calculator shows the
  plate and the alert moves through Needs ordering, Ordered and Resolved.
- [ ] Upload a real-looking PDF and image, a renamed non-image and a file over
  20 MB; confirm only the valid files are accepted, versions are kept and the
  download link works and expires.
- [ ] Save a personal draft on one device, change the record on another, and
  confirm the stale review appears before submitting.
- [ ] Try two people receiving the same order at the same time from two
  devices.
- [ ] Run the normal backup on fake Development, confirm the die tables and
  files are in the set, and resolve open finding 1.
- [ ] Review the audit and history views for the session.
