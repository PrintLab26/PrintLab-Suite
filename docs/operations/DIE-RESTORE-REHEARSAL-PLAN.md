# Die restore rehearsal plan (proposed)

**Run 2026-12-21 with owner approval of each step; all steps done.** The
results are in `DIE-ACCEPTANCE-CHECKLIST.md`, "Die restore rehearsal —
2026-12-21".
Each step marked *owner approval* needs its own explicit approval at the time.
Use fake Development data only. Production (`xztpwmxluqtuvglnswoc`) stays
paused and untouched, and existing USB sets must be preserved.

## Purpose

Prove on a hosted test project that a normal fake-Development USB backup can be
restored with the die module working, including the D-204 step that
re-creates the die file read policy. The rehearsal should show:

1. The guarded restore commits, including the reviewed Storage policy step, the
   permission snapshot check and the Storage byte checks.
2. Die records, profiles, plate history, orders, file records and file bytes
   from the backup are present on the target.
3. A signed-in synthetic user can open a die and download its file, and a
   signed-out visitor cannot. Under D-182 and D-184 every signed-in user may
   view the library and download die files, so a signed-in user without die
   permissions is expected to download too; what that user must not be able
   to do is change anything.

It does not prove production readiness, the D-133 break-glass rehearsal or
complete application recovery.

## Current state (read-only, 2026-12-17)

- Only `PrintLab Suite Development` (`wfthuzatvwvcfyszyogu`) is active. The six
  earlier `TEST ONLY` projects and the reserved production project are paused,
  so one Free-plan active slot is available. All projects are in
  `eu-central-1`.
- Development has the die module (D-203) and the published machine profiles.
  The real die entered by mistake was removed on 2026-12-17. *Update
  2026-12-21:* the made-up run data for step 1 now exists and was checked
  read-only (see `DIE-ACCEPTANCE-CHECKLIST.md`, "Run on fake Development —
  2026-12-21").
- The guarded restore (`scripts/run-guarded-restore.ps1`,
  `scripts/restore-guarded.mjs`) refuses Development and the reserved project
  as targets, requires an empty target, requires public signup and anonymous
  sign-in disabled, and checks the plan digest and USB hashes.

## Sequence

### 1. Create die test data on Development (owner)

The owner chose to create this data during the owner-led die run
(`DIE-ACCEPTANCE-CHECKLIST.md`), so the backup follows that run. Make sure the
run leaves at least:

- two labelled made-up dies, `TEST die 1` and `TEST die 2`, one archived;
- a machine profile, a plate assignment and one discarded plate;
- one supplier order with a partial receipt;
- one PDF and one PNG attached to a die, one of them archived;
- one synthetic user with die permissions and one without (existing synthetic
  accounts can be used).

Record the die ids, file names and expected counts without credentials.

*Done 2026-12-21:* `TEST die 1` (active, on a preset, one discard, order 1 of
2 received and open) and `TEST die 2` (archived, alert resolved); "TEST
dieline" PDF (active, 580 bytes) and "TEST sketch" PNG (archived, 274 bytes)
on `TEST die 1`; `dev.inventory.receive` holds three die permissions and
`dev.catalogue` none. Expected counts after restore: 2 dies, 5 quantity
movements, 1 preset assignment, 2 alerts, 2 orders, 2 receipts, 2 file rows
and 2 `die-attachments` objects.

### 2. Take a normal backup (owner)

Stop writes on Development, then run the normal owner-initiated USB backup
(`USB-BACKUP-GUIDE.md`). Keep every existing set. Before going further,
confirm read-only that the new set's Storage index lists the die files in the
`die-attachments` bucket and that the set and its permission snapshot verify.

*Done 2026-12-21:* `backup-407650b8-5e11-43e1-8047-23e541740227` (December
slot 3) verifies, lists both die files, and its permission snapshot covers
1,458 grants. It replaced `backup-4da4f4ec-…`, whose snapshot was wrong for
the die sequences (checklist finding 6).

### 3. Create an empty target (*owner approval*)

Create `PrintLab Suite Die Restore TEST ONLY` in the PrintLab organization,
region `eu-central-1`. With the free slot this needs no pause of another
project. Before anything else on the target:

- read-only baseline: zero application relations and functions, Auth users,
  Storage buckets and objects, and Edge Functions;
- disable public signup and keep anonymous sign-in disabled (*owner approval*;
  the guarded restore refuses otherwise).

*Done 2026-12-21:* the first target (`vytbxksoffhzfaaxhvop`) failed the
restore twice (checklist findings 6 and 7) and was paused by the owner. The
rehearsal finished on `PrintLab Suite Die Restore 2 TEST ONLY`
(`svtuprupkfyljyxcdusv`), created empty with signup and anonymous sign-in
disabled.

### 4. Plan the restore (read-only)

Write the private restore configuration outside Git (drive letter, volume id,
label, source `wfthuzatvwvcfyszyogu`, the new target, organization, region,
backup id, `pgBin`). Run `node scripts/restore-guarded.mjs plan <config>` and
review the printed plan with the owner.

### 5. Run the restore (*owner approval of the exact plan*)

Run `scripts/run-guarded-restore.ps1 -ConfigPath <config>`. The owner types the
exact plan confirmation and the safety acknowledgement. The tool restores the
database in one transaction (data, grants, then the reviewed Storage policy
and its check) and then the Storage bytes. Stop and keep the target on any
error; do not retry without review.

*Done 2026-12-21:* plan digest `3f345846…9d45954dd`; finished "Database and 3
Storage objects restored and verified".

### 6. Verify the database (read-only)

On the target, compare with the backup and with Development:

- `die_attachments_read` exists on `storage.objects`, `SELECT`, permissive,
  role `authenticated`, with the same condition as Development;
- the `die-attachments` bucket is private with the 20 MB limit and the four
  file types;
- die, profile, plate assignment, order, file and die audit event counts match
  the backup;
- the six die permissions exist and the users' die permissions match;
- the target's migration history is empty; the exports leave out
  `supabase_migrations`, so this is expected. Record it, because later
  migrations to a restored project must be applied by file, not `db push`;
- the guarded tool's permission snapshot check passed (step 5 output).

*Done 2026-12-21:* every item matches; the migration history is empty, as
expected.

### 7. Verify the app (*owner approval for deployments*)

Deploy only `username-login` and `die-attachment-upload` to the target, and
set `PRINTLAB_ALLOWED_ORIGINS` there to the local test origin only. Point a
local app build at the target through a private, uncommitted configuration.
Then:

- the synthetic user with die access signs in with MFA, opens each test die,
  sees its files and downloads the active one; the bytes match the original;
- the archived file shows as archived and its history is intact;
- a signed-out visitor cannot create a download link or read a die file;
- if a signed-in synthetic user without die permissions is available, they
  can view and download (D-182, D-184) but see no upload, archive, plate,
  order or receipt actions;
- optionally, one new upload succeeds on the target (a signed-in upload was
  already proven on Development on 2026-12-21).

*Done 2026-12-21:* deployed and checked as planned with the owner signed in;
the downloaded PDF matched the original and a signed-out visitor was
refused. A user without die permissions and a new upload were not tried on
the target.

### 8. Finish (*owner approval*)

Record the evidence in `DIE-ACCEPTANCE-CHECKLIST.md`, `docs/MEMORY.md` and the
restore rehearsal records. Then pause the target to free the slot. Deleting
it is a separate decision. Reverify all retained USB sets.

*Done 2026-12-21:* records written, all three USB sets reverified, and the
owner paused `svtuprupkfyljyxcdusv` (confirmed inactive).

## Stop conditions

Stop, keep the target as it is, and report if:

- any guarded-tool check fails or the plan digest changes;
- the target is not empty, or signup cannot be disabled;
- the policy step reports `Storage policy prerequisite missing` or
  `Storage policy not restored`;
- any count, grant, setting or file byte differs from the backup;
- a signed-out visitor can read a die file, or a user without die
  permissions can change die data.

## Open questions for the owner

1. Pause the target after the rehearsal (recommended) or keep it active for
   further checks?

Answered: the step 1 test data comes from the owner-led die run (2026-12-17).
