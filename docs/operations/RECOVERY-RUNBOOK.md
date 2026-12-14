# Recovery and provider-administrator runbook — Development

Do not use this Development procedure for a real owner or production.
Development is the fake-data project `wfthuzatvwvcfyszyogu`; verify the project
name and reference before any action. Production release and rehearsal require
separate approval.

## Owner pack

While signed in as the designated owner at AAL2, open `/owner-security`,
generate a pack, print it once, seal it, store it separately from the backup
and confirm only after physical custody is secure. Never put the readable key,
password, authenticator secret or code, provider credential, or storage
location in Git, email, Suite evidence, logs, screenshots, or backup media.
Starting a replacement immediately invalidates the old pack and any older
unconfirmed pack. If printing or confirmation is abandoned, there is no active
pack: start again while the owner retains AAL2 access. If the pack is missing,
damaged, or compromised, replace it immediately.
If a replacement response is lost or fails, its result may be uncertain: refresh
the status rather than assuming the previous pack is still usable.

To recover with a usable pack, open `/owner-emergency-recovery`, enter the
owner username, pack identifier and key, then choose a new screened password.
Sign in again, enroll and verify a new TOTP authenticator, generate the
replacement pack and confirm only after printing, sealing and secure storage.
Sign in freshly. The old pack and revoked sessions cannot be restored.

## Inspection and rehearsal

Every six months check that the sealed envelope is present, undamaged, and
labelled with the active non-secret identifier; do not open it. Before go-live,
annually thereafter, and after an authentication provider or material recovery
change, rehearse the complete flow during planned downtime and finish with a
new sealed replacement. A failed initial rehearsal blocks go-live. A later
failure is a Critical recovery issue requiring correction and successful retest.

Record only date, environment, non-secret pack identifier, operator, checks,
result, problems, corrective action, retest, and replacement confirmation.
Do not record secrets or physical storage location.

## Provider administrator escalation — Development only

If the owner cannot sign in and has no usable pack, use company-controlled
provider administrator access after verifying the project and designated owner.
There is no application bypass. The intended process denies ordinary access
first, revokes owner sessions and factors, records a safe incident reference,
and permits only a screened new password, verified TOTP and replacement pack.
The following Development-only script has been rehearsed with a disposable
fake owner. It is not a production procedure:

1. Sign in to the Supabase CLI with company-controlled administrator access.
   Verify the Development project name and reference above, the designated fake
   owner identity, and the safe incident reference. The following read-only
   command shows the bound fake username and UUID; confirm both independently:

   `npx supabase db query --remote=wfthuzatvwvcfyszyogu --read-only "select p.user_id, p.username from public.designated_owner_account d join public.user_profiles p on p.user_id=d.owner_user_id"`

   Ensure no other recovery operator or earlier provider operation is running.
2. In a private interactive terminal in the Suite folder, run
   `node scripts/provider-admin-recovery-development.mjs <fake-owner-uuid> <incident-reference>`.
   The reference is 8–64 letters, digits, underscores or hyphens and contains
   no secrets or personal information. Never place a password on the command line.
3. The fake owner enters and confirms the new password at the hidden prompts.
   If screening rejects it, choose another when prompted. The tool reports a
   non-secret case reference and directs the owner to sign in.
4. Sign in, enroll and verify a new TOTP, print and seal a replacement pack,
   confirm it in Suite, and sign in freshly. Verify the old pack and old session
   are denied and record only the permitted evidence above.

For an unfinished administrator case after a failure, first verify that the
earlier process and all provider operations have stopped, inspect the safe case
reference and affected owner, and preserve the incident evidence. Run the same
command with the exact unfinished case UUID as a third argument. The retry
supersedes that specific case and starts a new denied case in one transaction.
Never retry a completed case or a case belonging to another owner. A failed
or uncertain retry needs administrator investigation; do not restore a pack
or bypass the gates.

On an uncertain response or provider failure, stop retries, preserve the safe
case reference and keep the owner locked; a consumed or invalidated pack,
revoked session or deleted factor must not be restored. Escalate to the
company-controlled provider administrator for trusted repair. If administrator
access is unavailable, use the provider/company ownership-support process.
Never write directly to provider-owned Auth tables.

For a future company-server migration, demonstrate equivalent identity
verification, deny-first revocation, audited administrator access, recovery-only
password/TOTP and replacement-pack gates, failure repair and fresh sign-in;
rehearse the equivalent procedure before relying on it.

## Development rehearsal record

On 2026-11-20 the automated operator used a disposable designated fake owner:
normal pack recovery and the interactive administrator recovery both reached a
fresh sign-in after new TOTP and replacement-pack confirmation. A simulated
provider-cleanup failure was followed by an interactive retry. Database checks
also verified wrong-case and replay denial, Critical failure evidence and
continued access denial when the technical-event store was made to fail.
The synthetic owner was deactivated, banned and cleared of permissions,
factors, sessions, usable packs and unfinished cases after the rehearsal.

This is development evidence, not an owner-led physical-envelope rehearsal.
Before go-live, the owner must separately approve production release and conduct
the D-133 rehearsal with the actual first pack. In particular, the development
Critical-event configuration hardcodes the development environment and must
be reviewed for the production environment before any release.
