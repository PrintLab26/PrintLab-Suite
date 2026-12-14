# Owner recovery runbook — draft

This guide prepares you to coordinate recovery. The current restore tool has
only been rehearsed with fake data in an isolated project. **Do not use it to
restore production yet.** The exact production recovery target, its access and
the release of a recovered application still need review and approval.

## If Suite data is lost or damaged

1. Stop changes in Suite, including uploads and background jobs. Tell staff not
   to enter or synchronize movements while the recovery point is being chosen.
   Keep the existing project and all backups intact; do not reset or delete them.
2. Obtain the designated USB through the company's approved custody process.
   Its backup files are readable without encryption and include account data.
   Do not share the drive or paste passwords, keys or authenticator codes into
   chat, screenshots or documents.
3. With technical help, identify the latest **complete verified** backup and
   record its identifier and date. Check the drive label and saved device identity,
   then verify the set and prior retained sets. If a set fails verification,
   preserve it and check an earlier set; never treat a partial export as valid.
4. Choose a separate, empty recovery project in the approved organization and
   region. Verify its identity, access, cost and availability before making any
   changes. Do not select the current live project for a rehearsal. Keep access
   exclusive and public signup, email delivery and external schedules controlled.
   Database and Storage backups do not include all provider settings, Edge
   Functions, integration credentials or scheduled work.
5. Have the reviewed restore operator verify the backup source independently:
   the manifest checks file integrity but does not attest the source project.
   Use the approved restore procedure only after target and restore actions are
   authorized. Restore database roles, schema, data and permissions, then
   Storage files from the same set. Verify restored permissions and file bytes.
   The prototype launcher, read-only plan and required configuration are described
   in `USB-BACKUP-GUIDE.md`; the new plan-and-restore path has only local tests
   and is not an approved production restore method.
6. If any stage fails, stop and preserve both the target and USB. A database may
   already be committed when a Storage step fails. Do not rerun or overwrite
   existing files until the target is inspected and a recovery plan is reviewed.
   Storage absence checks and uploads are not atomic; exclusive access matters.
7. Restore the separately managed Auth settings and required application
   functions from reviewed sources. Test sign-in and MFA privately, permissions,
   representative stock and history, and the required operational workflows.
   Configure external integrations only through their separately reviewed process.
8. Record the backup ID, date, operator, target, checks, result, problems and
   retest without credentials or the physical storage location. Reverify the
   USB sets and return the drive to approved custody. Resume real work or switch
   the app to a recovered project only after the owner separately approves it.

## Regular rehearsal

Perform an isolated restore before go-live and at least every six months after
go-live. Alongside that rehearsal, check that the sealed owner recovery pack is
present, undamaged and labelled with the active non-secret identifier without
opening it. A full owner break-glass exercise has its own schedule and approval;
never consume the real pack for a synthetic test. A failed or incomplete initial
rehearsal blocks go-live and needs a corrective retest.
