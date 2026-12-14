# Replacement-project recovery changes — review draft

Status: design for review only. No operational restore is authorized by this
document. The existing guarded tool remains an isolated-test prototype.

## Proposed tool changes

1. Split execution into `plan` and `restore` operations in
   `scripts/restore-guarded.mjs`, with PowerShell guidance in
   `scripts/run-guarded-restore.ps1`. Planning is read-only. It verifies the
   designated drive, the complete version-2 set and permissions, then prints the
   backup identifier, file-manifest digest, source reference supplied by the
   operator, destination reference, organization, region and verification result.
   Never display the drive's unique identity, credentials or backup contents.
2. Before planning and again immediately before restore, call the installed
   Supabase CLI `projects list --output-format json` using the operator's private
   authenticated session. Match exactly one result by `id`/`ref`, and compare
   `organization_id`, `region` and `status` against the plan; require
   `ACTIVE_HEALTHY`. The local CLI help identifies `projects_read` as required;
   a read-only check confirmed these fields are present. Stop on CLI failure,
   ambiguous/missing result, or mismatch. Do not infer ownership from a typed
   reference or print the CLI's full response or management credential.
3. Retain the existing unconditional Development and reserved-production
   reference blocks, source-equals-target denial, empty database preflight,
   transaction, permissions verification, drive checks and `--no-psqlrc`.
   Reject non-empty targets; no reset, deletion or overwrite-live mode is added.
4. Require the operator to confirm the displayed exact backup, target,
   organization and manifest digest. Recompute the digest immediately before
   restore; stop if it changes. The manifest does not prove backup provenance:
   separately require recorded owner/operator confirmation of the source and
   quiescent backup, without claiming cryptographic source authentication.
5. Add explicit preflight acknowledgements for exclusive target access, closed
   signup and disabled external delivery/schedules; where provider checks can
   verify these settings, check them independently. An acknowledgement is not
   proof that external systems are disabled. The tool must stop on failed or
   unavailable required checks; identify any checks that still require human
   confirmation before implementation.
6. Preserve current no-overwrite checks and byte verification. The existing
   Storage metadata requires upsert and the absence check is not atomic; document
   that exclusive access is a prerequisite. Stop on failure and report whether
   database commit or any Storage upload may have happened. Do not retry, remove
   evidence or declare the application recovered automatically.
7. Leave separate function deployment, Auth configuration, integrations and the
   GitHub Pages switch outside the restore command. Emit only a non-secret
   result summary; the owner keeps the selected set and prior USB sets intact.

## Proposed local tests

- Block known Development/reserved production references and source-equals-target;
  reject malformed or changed target, organization, region, backup or digest.
- Simulate provider lookup failure, wrong organization/region, inactive target,
  non-empty target, unsafe signup/delivery settings and missing attestations;
  assert no restore or upload is called.
- Reject changed backup contents, mismatched manifest, unsupported permissions,
  nonempty provider vector data and an unverified source acknowledgement.
- Confirm the database command keeps `--no-psqlrc`, one transaction, SQL error
  stopping and permission verification. Simulate failure before and after commit
  and check the reported partial-state warning and absence of cleanup/retry.
- Simulate Storage objects already present, denied access, an object appearing
  after preflight, upload failure and byte mismatch. Confirm no overwrite when
  detected and that partial-state errors are visible.
- Confirm the local plan and test output exclude credentials, storage contents
  and device identity; no test writes to USB or a remote project.

These are proposed tests, not evidence that the operational implementation
exists or passed. After implementation and local verification, a separately
approved isolated fake-data rehearsal must exercise the complete selected path.

## Proposed runbook changes

Update `OWNER-RECOVERY-RUNBOOK.md` and `USB-BACKUP-GUIDE.md` with the exact
two-stage command and configuration only once implemented and tested. Guide the
owner through choosing a new empty replacement project, separately checking its
organization, region, cost, identity and external integrations, reviewing the
plan, confirming the exact target and backup, watching for partial-restore
warnings, and checking restored data and app behavior. Retain the warning that
production cutover and provider/integration setup require separate decisions.
Do not instruct the owner to place a password, token, service key or physical
custody location in the configuration, plan or chat.
