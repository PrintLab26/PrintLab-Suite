# USB backup guide — draft

**Development draft: do not rely on this tool for real data yet.** An owner-run
fake-Development backup passed destination manifest verification on 8 December
2026. The owner confirmed that fake-Development writes were stopped throughout
that backup. Its database, recorded permissions and synthetic Storage file were
restored to an isolated project, and the recovered application passed synthetic
stock, offline, sign-in and recovery checks. Complete reusable
operational recovery remains unverified. Production configuration and release
require separate approval.

A synthetic USB set passed verification and retention checks. The draft runner
now uses portable PostgreSQL 17 and Git Bash with pinned Supabase CLI 3.2.0
dry-run templates. A fake-Development USB export passed destination hash and
inventory checks, with zero Storage buckets/objects. A later separate version-2
verification set included one synthetic Storage file; its database, permissions
and file were restored to an isolated project. Synthetic authentication, MFA,
owner recovery, stock and offline receipt checks have also passed. On 8 December
the normal owner-run backup created the empty weekly slot and preserved the
previous set; actual replacement of an occupied weekly slot remains unverified.
Full operational recovery remains unverified;
see `SYNTHETIC-AUTH-RESTORE-PLAN.md` for the detailed evidence and limitations.

New backup sets require a hashed `permissions.json` snapshot. The draft restore
reapplies application object grants and refuses to commit if the recorded object,
schema or default grants do not match. Unsupported custom owners, grantors,
grantees or column grants stop the backup rather than being silently omitted.
Older version-1 backup sets remain readable but lack this snapshot and cannot
pass the permissions-aware restore. A guarded fake-data restore has been run;
full operational recovery still needs verification before real use.

The owner starts a backup after each working day when Suite data may have
changed and immediately before imports, migrations, or major changes. Each
complete set must include the database roles, schema, data and authentication
records, Storage files, and verification information. A failed or partial run
is not a backup and must never delete earlier valid sets.

Use only the designated company removable drive, verified by its volume
identity and label. Under D-154 backup files may be unencrypted and can be read
by anyone with the drive; protect it in approved company custody. Disconnect and
secure the drive after a verified run. A single drive is not redundant.

## Prepare a fake-data test

1. Use the designated spare, unlocked removable USB drive. Do not
   format a drive or put production data on the test drive. The tool requires
   Windows to report it as removable and healthy.
2. Use the existing project dependencies, reviewed portable PostgreSQL 17
   tools and Git Bash. Link the checkout to the approved fake-data Development
   project. The project reference and Storage endpoint must match the linked
   project. CLI template changes stop the backup until reviewed.
3. In an administrator PowerShell window, inspect `Get-Volume` and identify
   the drive by its letter and label. Record its `UniqueId` in a private local
   configuration file outside the repository. The file contains no password:

   ```json
   { "driveLetter": "E", "volumeId": "REPLACE WITH THE COMPLETE VOLUME UNIQUE ID", "label": "REPLACE WITH THE DRIVE LABEL", "projectRef": "REPLACE WITH THE DEVELOPMENT PROJECT REFERENCE", "pgBin": "REPLACE WITH THE PORTABLE POSTGRES BIN DIRECTORY", "gitBin": "REPLACE WITH THE GIT USR BIN DIRECTORY" }
   ```

   In JSON, backslashes in the volume ID must be doubled. Keep this identity
   file on the backup computer; it binds the designated label and volume ID.
   Do not include an encryption key, password, service key, or physical storage
   location. If replacing the drive, deliberately create a new binding.
4. Ensure the Supabase CLI is signed in to the authorized Development account.
   Have the fake-data Development Storage service key available privately. Never
   paste it into configuration, Git, screenshots, or chat. The script asks for
   it without displaying it. The CLI obtains temporary database access.

## Run a backup

Stop Suite changes for the duration of the export, including uploads and
background work, so the separate database and file exports can describe the
same point in time. From the project folder run, replacing the path with your
local configuration file:

```powershell
.\scripts\run-usb-backup.ps1 -ConfigPath 'C:\path\outside\the\repo\backup-config.json'
```

Confirm `BACKUP`, then enter the Development Storage key privately. The
tool checks the drive, exports roles, schema, data and Storage files onto the
drive, checks the file hashes, and reports the backup identifier.
It verifies the prior inventory before removing the old current-slot set and
sets older than the rolling six months. Days 1–7, 8–14, 15–21 and 22 through
month-end use slots one through four; a fifth week updates the fourth slot.

If the run fails, keep the previous sets and staging directory secure,
correct the reported problem and retry. A retention cleanup warning needs
owner attention; do not manually delete anything until the retained sets have
been checked. Disconnect and securely store the drive after a verified run.
The tool cannot prove that other users actually stopped changes; the owner must
coordinate that pause.

Before real data or go-live, an isolated restore must demonstrate recovery of
the database, authentication, Storage files and a usable application. Repeat
that rehearsal at least every six months. Never restore a rehearsal over the
live project. These steps remain outstanding; the first real backup and restore
require separate owner guidance and the production release gate.

## Restore rehearsal procedure and current limitation

1. Select the intended backup and check the designated USB identity and every
   retained-set manifest. Preserve the USB and choose a new empty isolated
   Supabase test project; never use the live project as a rehearsal target.
2. Record the test target and confirm that public signup, external delivery and
   scheduling are controlled. Obtain temporary target database and Storage
   access privately; do not place credentials or recovery secrets in the guide,
   scripts, Git or backup. Keep the source database and Storage quiescent for a
   coordinated backup, as their exports are separate snapshots.
3. Check that the selected set has a version-2 manifest, roles, schema, data,
   permissions snapshot and Storage index. Verify all hashes before using it.
   Restore database roles/schema/data in a single transaction with errors
   stopping the transaction, then apply and verify recorded permissions before
   committing. Provider-managed omissions must be explicitly checked for data;
   do not silently discard nonempty tables.
4. Restore each indexed Storage object from the same verified set. Check the
   existing target state before choosing an upload method, and verify downloaded
   bytes against the set. Do not overwrite any existing object without a
   separately reviewed decision.
5. Restore the separately managed application functions and safe target Auth
   settings from reviewed sources; database and Storage exports do not contain
   Edge Functions, provider configuration, integration credentials or schedules.
   Keep real email and outside integrations disabled during synthetic rehearsal.
6. Verify permissions, authentication and MFA, protected operations, inventory,
   offline synchronization and recovery using synthetic accounts. Record the
   set, date, operator, target, results and any failures without credentials or
   physical custody details. Reverify the retained USB sets afterward.

The tested scripts `scripts/restore-slot2-database-draft.mjs` and
`scripts/restore-slot2-storage-draft.mjs` remain disabled and pinned to one
completed fake-data rehearsal. A new local prototype,
`scripts/run-guarded-restore.ps1` and `scripts/restore-guarded.mjs`, accepts a
private JSON configuration containing `driveLetter`, `volumeId`, `label`,
`sourceRef`, `targetRef`, `organizationId`, `region`, `backupId` and `pgBin`.
From the project directory, `node scripts/restore-guarded.mjs plan <config-path>`
produces a read-only plan. `powershell -File scripts/run-guarded-restore.ps1
-ConfigPath <config-path>` shows the plan and asks for safety and exact-plan
confirmation before restoration. The restore rechecks target identity, signup,
anonymous access, backup hashes and plan digest. Source provenance, exclusive
target access and external schedules require independent human verification;
acknowledging them is not proof. It checks the USB and version-2 hashes and permissions,
rejects the known Development and reserved production targets, and performs an
empty-target database preflight inside the restore transaction. It checks every
Storage object for absent bytes before upload and checks the downloaded bytes.
It also disables `psql` startup files and stops on SQL errors.
The pinned schema export does not include Storage policies, so inside the same
database transaction the restore re-creates the reviewed policies in
`scripts/restore-storage-policies.mjs` (currently the die file read policy)
and verifies each one before commit; a set taken before a policy's migration
skips it, and a set with the die bucket but without its function stops the
restore (D-204). This step has passed local synthetic tests only; it has not
yet run in a hosted test restore.

On 8 December, an owner-approved fake-data run using the earlier guarded tool restored the slot-2 database and
one synthetic Storage object to a new isolated target. Independent checks matched
the 242-object permission snapshot and Storage bytes; the owner signed in with
restored credentials and MFA, with an AAL2 session and audit confirmed. Full
application and integration recovery on that target remains unverified. The new
two-stage planning changes subsequently restored the same fake-data backup to a
separate isolated target; independent permission and Storage-byte checks passed.
Application use on that new target remains unverified.
Do not use the prototype for
production or assume it proves a complete recovery. The backup manifest
does not attest its source project; verify source and target independently. The
target must be exclusively controlled throughout the restore: the Storage
absence check and upsert are not atomic, and a failure after database commit can
leave a partial restore. Verify public signup, deployed functions, external
delivery and schedules separately; the database emptiness check cannot verify
those provider settings. Future target selection and live rehearsals need explicit review.
