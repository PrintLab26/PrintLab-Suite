# Die Cut Designer and Die Library — proposed integration

**15 December decision update:** D-176 approves the recommended direction with detailed safeguards still to specify, and replaces the import/reconciliation proposal below: the owner will create all die records from scratch and will not import legacy die data or files. See [the updated scope](DIE-IMPLEMENTATION-SCOPE.md). Historical import examples below are not an active plan.

**15 December 2026 — proposal for owner review; not approved for implementation.** This plan does not authorize source copying, migrations, deployment, production changes, real-data import or changes to the existing applications.

## What users would do

Open Die Cut Designer from Suite, create or load a shared die design, calculate its layout and review the purchase specification. Save changes explicitly to the shared library, where authorized users can search records, see usable quantities and reorder thresholds, and record a reasoned discard. A supplier specification remains for human review and manual sending; no email is sent. Calculations, limits, Simple/Advanced readiness, export behavior and legacy recovery rules are preserved under D-040. Suite stock is not affected by designing a die.

## Proposed boundaries

1. Copy the approved legacy designer at `3d4ca9bf7181d08f15926e3b471812799d481cbc` into an isolated Suite feature only after the integration architecture is approved. Characterize before adapting. Its existing contract accepts initial state and machine profiles and reports changes, saves and exports; its current local-storage behavior and corrupt-data recovery must not be silently lost.
2. Keep geometry and purchase calculations in the isolated legacy domain. Put Suite identity, authorization, persistence, audit and data conversion behind a narrow adapter. Define versioned records and reject incompatible or invalid states without overwriting the original. Store design data and physical usable quantity as related but distinct information; edits to geometry cannot change stock.
3. Use Suite's named sessions and protected server operations, with row versions checked on save. A stale edit is rejected with a clear reload/review path; no silent last-writer-wins. Permission codes and the precise read/edit/quantity/file access matrix require owner approval. Audit protected configuration, quantity adjustments and imports with actor, time, before/after and reason where required.
4. One library record represents a die type with an integer usable count; damaged dies are discarded through a reasoned audited adjustment. A protected editable threshold triggers persistent in-app attention at or below the threshold. No per-die QR, maintenance records or individual asset tracking are added. Email remains disabled.
5. Treat files as a separate versioned attachment capability with approved size/type and access controls; reject invalid files and preserve reference metadata. Do not promise existing files are available until their source and import process are known. Shared storage, backup/restore and export require tests and an approved implementation design.
6. Machine-profile governance, browser-local draft behavior, offline editing and synchronization require explicit decisions. Until then, do not claim cross-device or offline shared editing. Reuse existing Suite providers only where their permissions, migrations and rollback boundaries have been reviewed.

## Synthetic reconciliation proposal

Papirlager remains authoritative throughout rehearsal. No live connection to it is proposed. Begin with a fabricated offline input representing name, description/dimensions, optional WINK, whole usable quantity and threshold, and a separate fabricated designer JSON export. Their real formats and stable identifiers are currently unknown.

| Case | Example | Expected review result |
| --- | --- | --- |
| Clear match | Same synthetic WINK and compatible dimensions | Suggest match; owner reviews before accepting |
| Ambiguous | Two plausible designs or duplicate WINK | Block automatic matching; require explicit decision |
| Missing design details | Stock record with quantity but no verified geometry | Retain source information; mark incomplete and do not invent dimensions |
| Count mismatch | Source count 2; pretend physical count 1 | Show difference and require a reasoned owner decision |
| Invalid row | Negative or non-integer quantity | Reject/flag the row; do not silently coerce it |
| No match | Designer record without stock record | Keep separate for review; do not assume stock quantity |
| Repeated input | Same reviewed synthetic import submitted twice | No duplicate records or stock changes; retain result/evidence |

Proposed workflow: validate the file in memory; show field mappings, unmatched and invalid rows; let an authorized owner resolve conflicts and enter physical counts; present a complete review; then use an approved atomic, idempotent server operation to retain input/evidence and create reviewed records. If any row fails at commit, preserve the pre-import state and report the failure. File retention, exact schema, versioning, withdrawal and partial-versus-whole-import policy must be approved before implementation. This is a proposed all-or-none policy, not an existing approved die-import rule.

After synthetic testing, a separately approved owner-provided export can be assessed for source format, identities, missing fields, files and record counts. Real reconciliation, freeze, cutover, Suite authority and eventual retirement of Papirlager's die section each require the applicable separate owner approval and rollback readiness.

## Required tests

- Baseline parity: DD-01–DD-08, Simple/Advanced readiness, blocked and draft exports, human-review boundary, library duplication/archive/restore, persistence/recovery, machine profiles and phone layout.
- Data: version conflicts, simultaneous edits and adjustments, integer/nonnegative counts, discard reason and audit, threshold authorization, in-app alert persistence, file validation, restore and recovery.
- Reconciliation: every synthetic case above, unauthorized access, unchanged source, whole-operation rollback on failure, repeated requests, retained evidence and owner review.
- Security: named session, required permissions and MFA for protected actions, database enforcement, private file access and disabled email. Run first locally in a synthetic environment; any hosted migration or retained fixture requires separate approval.

## Decisions for owner review

1. Which roles may view, create/edit designs, change quantity, discard a die, edit thresholds, manage profiles and import/approve data? Which actions require MFA?
2. Should offline designer changes be allowed, and if so are they personal drafts requiring online review before shared save? What happens on a shared device or conflicting edit?
3. Who controls machine profiles and how should shared changes interact with existing designs and the legacy baseline?
4. What file types, limits and retention are needed, and which legacy files are available?
5. Approve or change the proposed all-or-none import, matching/reconciliation workflow and retained evidence. Confirm withdrawal and correction rules before implementation.

## Smallest next step

Review the behavior and decisions with the owner, then produce an exact implementation slice and tests. No records have been imported and no architecture, permission or migration in this proposal is approved merely by writing it.
