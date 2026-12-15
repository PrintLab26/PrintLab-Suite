# Roadmap to the first production version

**Last reviewed:** 14 December 2026

**Status:** In progress. No release date is committed. This roadmap is a planning and tracking aid; it does not authorize deployment, production changes, importing real data, or altering existing PrintLab or Papirlager applications.

## What the first version includes

The approved phased release direction includes stock viewing, online and offline Receive/Pick, Label Calculator, and Die Cut Designer / Die Library. D-176 supersedes the D-165 die-record import approach: the owner will create all die records from scratch, with no imported legacy die data or files. Physical verification and the source-of-truth transition remain to be planned. The approved HERMA phone-camera Receive work and in-app notifications are being assessed as part of the current integration work. Email delivery and handheld-scanner integration are not required for this release under the owner's current choices.

## At a glance

| Phase | Goal | Current status |
| --- | --- | --- |
| 1 | Agree scope and establish the foundations | **Substantially complete**; release boundaries still need a final check |
| 2 | Finish the included features | **In progress**; inventory, HERMA and Label Calculator have evidence; Die Cut Designer / Die Library integration and manual setup remain open |
| 3 | Complete real-world acceptance with synthetic data | **In progress**; task 36 has useful evidence but remains open |
| 4 | Prepare the production environment and recovery | **Open**; Development backup/restore evidence exists, production readiness remains to be verified |
| 5 | Reconcile data and approve the release | **Open**; owner approval required before real data and production release |
| 6 | Start production and support the first days | **Not started**; follows separate release approval |

Phases can overlap where safe. A phase is only complete when its relevant evidence has been checked and any blocking issues have been resolved.

## Phase 1 — Scope and foundations

- [x] Record the intended first-release direction and protect the existing applications.
- [x] Establish the application shell, Development environment and access foundation.
- [x] Collect Development evidence for named access, permissions, MFA and recovery workflows.
- [ ] Reconcile the current release checklist and any older statements that predate D-165 and the in-app-only notification decision.

**Exit:** We have one agreed list of included workflows, outstanding decisions and acceptance gates.

## Phase 2 — Finish the included features

- [x] Build inventory stock viewing, Receive/Pick, orders, stock counts, corrections, history, import and offline workflows; synthetic checks exist, with final acceptance in phase 3.
- [x] Implement the Label Calculator locally and collect calculation regression evidence; confirm its release readiness in phase 3.
- [ ] Complete the HERMA Receive evidence and resolve any remaining integration, accessibility or security gaps. Existing synthetic tests include phone scanning and offline sync, order allocation, manager handoff and conflict handling; review their precise coverage before sign-off.
- [x] **Assess Die Cut Designer / Die Library:** compare the approved legacy baseline with the Suite source and documented Papirlager evidence. Findings and limitations are below; this does not establish a release date or complete the integration.
- [ ] Complete the Die Cut Designer / Die Library integration, manual-record setup plan and parity tests, preserving established calculations and workflows. Die-to-label-preset behavior requires a separate decision.
- [ ] Finish blocking local usability fixes and regression-test changes on desktop and mobile.

**Exit:** Each included feature is implemented and has appropriate local/Development evidence. The Die assessment is the largest known planning uncertainty.

### Die Cut Designer / Die Library assessment — 14 December 2026

**15 December update:** D-176 replaces the legacy die-import approach described in the historical assessment below. No legacy die records, designer data or files will be imported; the owner will create records from scratch. The [implementation scope](DIE-IMPLEMENTATION-SCOPE.md) supersedes the earlier import proposal. Physical verification and the cutover plan remain open.

**What exists:** The approved PrintLab-App baseline is commit `3d4ca9bf7181d08f15926e3b471812799d481cbc` (D-040); the local legacy checkout reports that revision. The designer includes geometry, a browser-local library, machine profiles and purchase specification. Eight characterized cases (DD-01–DD-08) and library, persistence, purchase and phone workflows form the baseline. The existing Suite has a Label Calculator route, but the inspected Suite router and feature tree have no Die Cut Designer / Die Library module or route. This is a source review, not proof about every environment.

**What remains for Suite:**

1. Prepare an owner-reviewable integration design and plan, including how the legacy browser-local data and machine profiles fit Suite's shared, authorized data model. Preserve the approved designer behavior, calculations, units, limits, purchase-readiness distinctions and manual supplier review; do not silently rewrite the formulas or change the legacy app.
2. Integrate the designer into Suite locally, with navigation and the approved central account/permission boundaries. Resolve data contracts, storage, files, audit, concurrency and failure/rollback behavior in an explicitly approved design before implementing new architecture.
3. Implement the shared Die Library's approved usable whole-number quantity per die type, WINK/technical details, audited damage/discard adjustment, protected per-die reorder threshold and persistent in-app low-stock visibility. Individual-die identities, per-die QR and maintenance tracking are excluded from the initial scope. Email stays disabled under the current in-app-only decision.
4. Run DD-01–DD-08 and the approved library, persistence, purchase/export and phone workflows against the pinned legacy baseline, plus Suite permission, audit, multi-user, backup/restore and failure tests. Owner acceptance remains required.

**What remains for Papirlager reconciliation:** The documented inspection saw die name, dimensions/description, usable count, minimum and optional WINK number. It did **not** establish a source export, schema, stable identifiers, attachment availability, record count, data quality or current physical-stock agreement. No source records were inspected or imported in this assessment.

1. Agree and review a safe owner-provided offline sample/export and its fields; identify available design files and any PrintLab-App local library data separately. Do not establish a live Papirlager runtime connection or change the source.
2. Design a field mapping and matching process for names, dimensions, WINK numbers, quantities and thresholds; identify duplicates, missing values, ambiguous matches and conflicts between source systems. Do not silently merge uncertain records.
3. Rehearse an import and reconciliation using synthetic data, with owner review, retained evidence, validation, audit and repeat/rollback handling. Define how files and legacy history are handled where available.
4. At a separately approved time, compare the copied real records against Papirlager and a physical count, resolve discrepancies with the owner, and prepare a final freeze/export/reconciliation and rollback plan. Papirlager stays unchanged and authoritative until explicit owner approval; retirement of its die section is a separate approved step (D-053/D-165).

**Sizing:** This is a substantial unimplemented integration and data-migration workstream, not a configuration-only task. No dependable duration can yet be given: the legacy-to-Suite persistence design, source export, record count/quality, files and reconciliation effort are unknown. The earlier 4–12 week overall range remains an unvalidated rough estimate. The next deliverable is an exact integration design and synthetic rehearsal plan, after which a more useful estimate can be made.

## Phase 3 — Owner-led acceptance

Use the [task 36 owner checklist](TASK-36-OWNER-CHECKLIST.md) and existing evidence. Credit completed checks where their environment and scope match; avoid repeating an isolated test unnecessarily.

- [ ] Finish a connected synthetic end-to-end run covering the included stock, order, import, alerts and history workflows.
- [ ] Complete the approved shared/personal PC, phone, onsite and remote coverage, including English/Danish, accessibility and mobile layouts.
- [ ] Verify permissions, MFA, protected actions, sessions, audit and registration in the relevant environments. The expired-token attempt returned HTTP 400 and was inconclusive; decide and complete the appropriate follow-up.
- [ ] Complete QR replacement, import exceptions, representative concurrency and offline retry coverage, using existing evidence where applicable.
- [ ] Verify in-app incident and inventory alerts, including reopening and refresh, and measure common actions and dashboard responsiveness against the agreed targets.
- [ ] Fix and retest blocking defects; record the owner’s acceptance and outstanding non-blocking issues.

**Exit:** The owner can follow the agreed workflows, results match the acceptance criteria, and blocking defects are resolved.

## Phase 4 — Production environment and recovery

- [ ] Review hosting, production sign-in, closed registration, configuration, permissions and operational security.
- [ ] Review the existing Development backup and isolated-restore evidence against production needs; verify a production backup, restore and recovery plan before relying on real data. Preserve existing USB backup sets.
- [ ] Complete the required owner recovery and break-glass preparations and rehearsal.
- [ ] Review deployment contents, migrations, rollback/recovery procedure, monitoring and the company-host migration checklist (task 37).

**Exit:** The target environment and recovery arrangements have been checked, documented and are ready for a separate release decision.

## Phase 5 — Data and go-live decision

- [ ] Prepare the reviewed inventory import/cutover plan and a separate plan for manually creating and physically verifying die records. No legacy die-data import is planned under D-176.
- [ ] Review outstanding defects, acceptance results, operational responsibilities and the final change set.
- [ ] Obtain explicit owner approval for real-data work and cutover, and separate approval for production release (task 38). No approval is implied by this roadmap.

**Exit:** The owner has reviewed the evidence and specifically authorized the proposed real-data and production actions.

## Phase 6 — Start production

- [ ] Carry out the specifically approved release and data cutover using the reviewed plan.
- [ ] Verify real sign-in, permissions, stock, core workflows, in-app alerts and backup/recovery according to the approved checks.
- [ ] Monitor the first days of use, record issues and agree follow-up fixes.

**Exit:** The owner confirms that daily use is working and outstanding issues have named follow-up actions.

## Next actions

1. Review the [die implementation scope and one-active-plate direction](DIE-IMPLEMENTATION-SCOPE.md). Finalize the open link behavior, permission, offline-security and file details before implementation; do not import legacy die data.
2. Update the task 36 checklist to credit the completed HERMA, incident, import, order and offline evidence accurately while retaining genuinely open checks.
3. Use those findings to estimate the remaining work and agree a realistic release schedule. The earlier 4–12 week range was a rough planning estimate, not a commitment or verified forecast.

## How to maintain this roadmap

Update status and checkboxes only when supported by evidence. Link significant test results or decisions to the relevant project records, note blockers and dates, and keep production approvals separate. Do not infer completion from a local test alone.
