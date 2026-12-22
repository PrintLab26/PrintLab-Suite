# Decision Log

## D-209 — Owner recovery pack link for the owner only; finish session 1

- Date: 2026-12-22. The owner approved showing **Manage owner recovery pack** only to the designated owner. This adds one database function, `public.am_i_designated_owner()`: security definer, callable by signed-in users only, and it answers only whether the caller's own authorized session belongs to the designated owner. The pack function still checks for itself with MFA. It is the 16th intended security-definer RPC warning. The owner also approved:
  - rebuilding the phone build from `main`;
  - finishing all open session 1 items (vanishing-session logs, the restore test wrongly collected by vitest, the retest of the D-208 fixes);
  - then starting session 2.

## D-208 — Session 1 defect fixes approved

- Date: 2026-12-22. The owner approved `docs/operations/SESSION-1-DEFECT-FIX-PROPOSAL.md` as written. Screen changes only:
  - a top-bar account menu with **My sessions**, **Sign out on this device** and **Sign out everywhere**, replacing the sidebar **Sign in** item;
  - a "your session has ended" notice driven by the existing access context;
  - Access management with search, an Active/Inactive/All filter (Active by default), compact rows, a detail panel that stays in view, confirmations naming display name and username, an always-available **Revoke all sessions** for active accounts, refreshed counts, and errors placed next to the action;
  - links and buttons shown only to users who can use them.

  Viewing and ending your own sessions needs no MFA. No database, permission, password, MFA or calculation change. Also approved: a read-only investigation of `dev.inventory.receive` Auth sessions disappearing after later sign-ins. Build and test locally; commit, phone rebuild and hosted changes need separate approval.

## D-207 — Acceptance run plan approved

- Date: 2026-12-22. The owner approved `docs/operations/ACCEPTANCE-RUN-PLAN.md` as proposed: six owner-led sessions on fake Development cover the open task 36 and die checks, crediting earlier evidence where environment and scope match. Fake Development is the acceptance environment, with the local build on `http://127.0.0.1:5173` for desktop and the published phone build for phones; the existing synthetic accounts are used; timings on fake Development over the office connection count toward the speed targets. Rebuilding the phone build from `main`, any change to the upload function's allowed origins, and any new or changed account still need the owner's approval when they come up. The owner then answered the open points: there is no shared PC, so the shared-PC checks are not applicable; one computer and one phone are used, both also for remote access; `dev.catalogue` is left out because the owner cannot sign in to it, and the catalogue permission is checked with the owner account; the prepared HERMA expired-token check is included in session 1. Production stays paused and untouched.

## D-206 — Sequences grant no client rights

- Date: 2026-12-22. The owner approved the narrow fix for the order-history sequence: migration `20261222090000_revoke_order_history_sequence_rights.sql` removes all rights on `public.inventory_order_history_id_seq` from `public`, `anon` and `authenticated`. The 2026-11-17 revoke covered only the sequences that existed then; this one came on 2026-11-30 and kept Supabase's default rights. History rows are written only by the security-definer trigger, so no client role needs them. The test `sequence_client_rights.test.sql` now fails if any sequence in `public` or `app_private` grants client rights. The owner chose not to change Supabase's default rights for new sequences; the test guards instead. With separate owner approval it was applied to fake Development on 2026-12-22; production is untouched.

## D-205 — Dies are created design-first

- Date: 2026-12-18. The owner corrected the create workflow: the user designs the die plate first and the rest follows. **New die** (`/dies/new`, `dies.records_manage` with MFA as before) opens the full Die Cut Designer using the published machine profiles (D-185); a final step then asks for the die name, WINK number, opening quantity and low-stock threshold and creates the record with the unchanged `create_die_type` operation, pinned to the profile versions the design used. The short create form is removed. The free designer (`/dies/designer`) becomes the same designer on published profiles for any signed-in user; users with `dies.records_manage` also get **Create die from this design**, which carries the design to New die. The owner stated that the designer's built-in machine values are real values, and chose to design from the published profiles only; the built-in values are no longer used by the Suite designer. D-201 stands: there are no drafts of dies that do not exist yet; instead the page warns before leaving an unfinished design (closing or reloading the tab, and links inside the app). The database, permissions and calculations are unchanged.

## D-204 — Guarded restore re-creates reviewed Storage policies

- Date: 2026-12-17. The pinned Supabase CLI 3.2.0 schema export excludes the `storage` schema, so the die file read policy on `storage.objects` is not in backups and downloads would fail after a restore. The owner chose to fix this in the restore script rather than by a manual runbook step, a backup-format change or a new download function. `scripts/restore-storage-policies.mjs` holds each reviewed Storage policy statement copied exactly from its migration; tests fail if a migration adds a Storage policy that is not listed or if a statement drifts. `scripts/restore-guarded.mjs` appends one block per policy after the data and grants in the same single-transaction database stage: it creates the policy, verifies name, command, permissive mode and roles, and stops the whole database stage on any mismatch. A backup set without the policy's function and bucket (taken before the die module) skips the policy; one with the bucket but without the function stops the restore. The backup format, manifest and existing sets are unchanged. Supabase's `supautils.policy_grants` on Development lets the restore's `postgres` role create policies on `storage.objects`; the step still needs a hosted owner-approved test restore before it is relied on.

## D-203 — Die modules on fake Development

- Date: 2026-12-17. The die plan ends at slice 7 and the main plan's slice 8 is complete, so the owner chose the next step: apply the four die migrations (slices 3–6) to the fake-data `PrintLab Suite Development` project only, deploy `die-attachment-upload` there with JWT verification on and the existing allowed-origins secret, and prepare the owner-led die checklist run. Each migration is applied on its own in a transaction with its file version recorded in the migration history, because `db push` would try to reapply older migrations whose remote versions differ. The die tests may run there only inside rolled-back transactions. No persistent fixtures, secret changes, production project, existing applications or USB backups are involved, and this is not release approval.

## D-202 — Die slice 7 acceptance runs locally first

- Date: 2026-12-17. The owner chose to build die slice 7 (synthetic acceptance) locally first: two-session concurrency tests, a lifecycle and audit test, desktop and phone browser checks with a temporary fake provider, and an owner-led acceptance checklist. Applying the slice 3–6 die migrations to fake Development and deploying `die-attachment-upload` remain a later, separately approved step. Recovery evidence is limited to confirming that the existing backup and restore tooling covers the die tables and the `die-attachments` bucket, with tests; no USB set is touched and no restore is run. Concurrency tests use a disposable, labelled synthetic database on the local test cluster, created and dropped by its runner; `herma_synthetic` and `herma_race_77851bd92fd1` are untouched. This authorizes no hosted change, deployment or production use.

## D-201 — Personal die drafts only for existing dies

- Date: 2026-12-17. The owner chose: a personal offline draft (D-183) is an edit of an existing die's design and is submitted with the online save-design operation (`dies.designs_edit`). New die records are still created online by a holder of `dies.records_manage` with MFA, WINK number and opening quantity; there are no drafts of dies that do not exist yet.

## D-200 — Die attachments checked by a server upload function

- Date: 2026-12-17. The owner approved adding a Supabase Edge Function for die attachment uploads. It checks the signed-in caller's `dies.designs_edit` permission, the file's extension, its signature bytes (PDF, PNG, JPEG, WebP) and the 20 MB limit before storing the file in the private bucket, as architecture §9 and D-184 require; the bucket itself has no upload access for signed-in users. This is a new server component limited to that purpose. Deploying it to hosted Development needs separate approval.

## D-199 — Die slice 6 includes drafts and attachments

- Date: 2026-12-17. The owner chose to build personal offline drafts (D-183) and die file attachments (D-184) together in die slice 6, and approved creating the private `die-attachments` Storage bucket in a migration and extending the local synthetic test harness with a minimal Storage stub for testing. The existing USB backup enumerates every Storage bucket, so the bucket falls within backup scope without changing backup tooling; existing USB sets are not modified. Slice 6 is tested locally only; applying the migration or deploying the function to hosted Development needs separate approval.

## D-198 — Die receipts only against a recorded order

- Date: 2026-12-17. The owner chose: a holder of `dies.receive` (no MFA, D-182) confirms an actual die-plate receipt only against an open recorded order (D-181). A delivery with no recorded order is added by a manager's reasoned quantity correction (`dies.records_manage`, MFA). Retries of the same receipt never add plates twice (D-180).

## D-197 — Fully received order with the threshold still reached

- Date: 2026-12-17. The owner chose: when an order is fully received but the die's usable quantity is still at or below its low-stock threshold, the order is completed and the purchase alert returns to Needs ordering with its acknowledgment cleared, so another order can be recorded. When the full receipt lifts the quantity above the threshold, the alert is resolved (D-180). This applies D-180's resolution rule together with the threshold rule of D-193.

## D-196 — Die orders recorded against an open alert, one open order per die

- Date: 2026-12-17. The owner chose: die slice 5 lets a holder of `dies.orders_manage` (MFA, D-182) record an externally placed supplier order only against a die's open purchase alert in Needs ordering, which then shows Ordered (D-180). A die has at most one open order at a time; to order more, the purchaser edits the open order's quantity, never below what was already received (D-181). Orders are never sent to suppliers and no email is sent (D-166). Slice 5 is tested locally only; applying it to hosted Development needs separate approval.

## D-195 — Die plate actions live on the die record

- Date: 2026-12-17. The owner chose: assigning a die plate to a label preset, removing it and the damaged-plate flows are performed from the die's record in the Die Library. The Label Calculator shows each preset's active plate, or "No active plate", read-only; its values and calculations are unchanged (D-177).

## D-194 — No-longer-needed alerts closable in die slice 4

- Date: 2026-12-17. The owner chose to add the `dies.orders_manage` permission (MFA, D-182) in die slice 4, used there only to close a No longer needed purchase alert with a reason (D-187). Recording and managing supplier orders remain in slice 5.

## D-193 — Die purchase alert follows the low-stock threshold

- Date: 2026-12-17. The owner chose that a die purchase alert is driven only by the die's configurable low-stock threshold, superseding the fixed 2→1 and 1→0 transition alerts in D-178/D-179 and the independent-warning wording in D-180. The need exists while an active die's usable quantity is at or below its threshold. An alert opens when the need appears, whether by a quantity drop, a threshold change or restoring an archived die; implementation detail confirmed for review: a die created with an opening quantity at or below its threshold also opens one. While an alert is open, a further drop updates it and clears any acknowledgment (D-187). The need disappears when quantity is above the threshold again or the die is archived; the alert then shows No longer needed until closed with a reason (D-194), and reopens if the need returns before closure. A die with threshold 0 alerts only on reaching 0. The derived low-stock warning (quantity ≤ threshold) remains shown. No email or automatic order (D-166).

## D-192 — Die slice 4 scope

- Date: 2026-12-17. The owner approved starting die slice 4 (plates and alerts) after merging slice 3: preset assignments, damaged-plate flows, alert evaluation and lifecycle, acknowledgment, plus the reasoned quantity correction (`dies.records_manage`, MFA) deferred from slice 3, because alerts must react to it. Tested locally on the synthetic PostgreSQL in rolled-back transactions and in the browser; hosted Development migration, deployment and production each still require separate approval.

## D-191 — Die slice 3 delivered as one change

- Date: 2026-12-17. The owner chose to deliver die slice 3 (library foundation: database migrations, permissions, server operations, protected profile entry, and create/save/archive screens) as one pull request instead of separate database and interface steps. It is tested only locally, on the synthetic PostgreSQL harness inside transactions that roll back, and in the browser. Applying the migration to the hosted Development project, deployment and production changes each still require separate approval.

## D-190 — Die names unique among active records

- Date: 2026-12-17. The owner chose: two non-archived die records may not share a name, compared without regard to letter case and surrounding spaces. An archived die's name may be reused; restoring an archived die whose name is taken by an active die is refused until one is renamed.

## D-189 — Die WINK number required and unique

- Date: 2026-12-17. The owner chose: every die record has a WINK number, which is required and unique among non-archived die records (compared after trimming spaces, without regard to letter case). This adds a field the D-182–D-187 architecture omitted, as required by the die-ownership requirement. An archived die's WINK number may be reused; restoring an archived die whose WINK number is taken by an active die is refused.

## D-188 — Where shared die designs are validated

- Date: 2026-12-17. The owner chose: before a shared design save, the browser validates the design with the unchanged legacy normalization code (D-040). The database independently enforces structural rules (required fields, allowed values, numeric ranges and whole numbers) and rejects anything outside them. No server function runs the legacy code. A tampered client could still store a structurally valid design that the legacy check would reject; design saves never change quantity. This refines architecture §4, which assumed the legacy normalizer could run on every server save.

## D-187 — Die purchase-alert re-flag and no-longer-needed closure

- Date: 2026-12-15. The owner chose: one open purchase alert per die type remains (D-180). A further qualifying quantity drop while it is open updates that alert and clears any acknowledgment so it shows as new again. When the need disappears (for example quantity restored by correction or the die archived), the alert is marked No longer needed and remains visible until a user with die-purchasing permission closes it with a reason. No email or automatic order. No implementation, deployment or production change is authorized.

## D-186 — Shared die library actions and archiving an assigned plate

- Date: 2026-12-15. The owner chose: the Suite shared library has no library JSON import (consistent with D-176) and no permanent deletion; shared die records are archived/restored with audit. Duplicate, search and the legacy purchase-specification exports (copy, CSV, JSON, print) remain. Personal drafts may be deleted by their author. Archiving a die that is the active plate on a label preset clears that assignment in the same audited operation after the affected preset has been shown; the preset remains usable with no active plate. This is an approved difference from the legacy designer's import/delete actions. No implementation, deployment or production change is authorized.

## D-185 — Versioned machine profiles entered manually

- Date: 2026-12-15. The owner chose: each machine-profile change creates a new immutable version; a saved design keeps calculating with the version it was saved with and shows when a newer version exists; an authorized editor previews and re-saves to adopt it. Calculation formulas remain unchanged (D-040); only the supplied profile values are versioned. This is an approved difference from the legacy live-reference behavior. Suite starts with no machine profiles; the owner or authorized manager enters press, finisher and cylinder values manually with MFA; the legacy built-in profiles are not preloaded. Entered values must be checked against the D-040 baseline before production use. No implementation, deployment or production change is authorized.

## D-184 — Die attachments

- Date: 2026-12-15. The owner chose PDF, PNG, JPEG and WebP attachments up to 20 MB each. Replacing a file keeps earlier versions. Signed-in users may download through private, short-lived links; users with die-design edit permission upload or archive. Files are never public and must be included in backup/restore scope. Vector formats (AI, EPS, DXF, SVG) are excluded for now. The legacy reference-file text and purchase-readiness behavior remain unchanged. Changing backup tooling and creating storage require separate approval; no implementation, deployment or production change is authorized.

## D-183 — Personal die design drafts on shared devices

- Date: 2026-12-15. The owner chose: personal offline design drafts stay on the device after sign-out, but only their author's signed-in session can list, open, submit or delete them; other users do not see them in the app. Drafts are deleted automatically 30 days after their last edit. The app discloses that browser storage is unencrypted and readable by anyone with access to the device (D-145). Shared save requires the author's live authorized online session; stale versions stop for review; revoked or expired sessions cannot submit. No stock, assignment, order or receipt action can be prepared offline, and manager adoption of drafts is not included. No implementation, deployment or production change is authorized.

## D-182 — Die permission and MFA matrix

- Date: 2026-12-15. The owner approved the recommended matrix. Any signed-in named user may view/search the library, use the designer, keep personal drafts, view orders and alerts, and acknowledge an alert. Permissions without MFA: `dies.designs_edit` (save shared designs, upload/archive files, archive/restore dies), `dies.plates_operate` (assign/remove plates and the D-177–D-179 damaged-plate flows) and `dies.receive` (confirm actual receipts). Permissions with MFA: `dies.records_manage` (create die records with opening quantity, free quantity corrections), `dies.settings_manage` (thresholds and machine profiles) and `dies.orders_manage` (record/edit/cancel orders, close no-longer-needed alerts). This resolves the open permission-code and MFA questions in D-176–D-181. No implementation, deployment or production change is authorized.

## D-181 — Die plate order and receipt permissions and changes

- Date: 2026-12-15. The owner approves the recommended die purchasing workflow: the owner or a user with a separately assignable die-purchasing permission records and manages supplier orders after ordering externally; a signed-in operator with a separate die-receipt permission can review and confirm actual receipts without administrator approval. Signed-in users can view order and alert status. Record named actor and time for order changes and receipts, order links and actual receipt differences. No automatic supplier email or order sending.
- An authorized purchaser may review and confirm changes to expected date, reference or ordered quantity, retaining before/after history and actor; the total ordered quantity cannot be reduced below what has already been received. Cancelling an unreceived order or closing an undelivered remainder requires a reason. Partial receipts remain in stock and history. After cancellation or remainder closure, show Needs ordering again if the need remains; the affected die's threshold warning remains independent. Stale changes require fresh review and uncertain retries must not duplicate receipts. Exact permission codes, protected-action/MFA requirements and unresolved-order alert presentation need implementation design review. No implementation, deployment or production change is authorized.

## D-180 — Die purchase-alert lifecycle and threshold

- Date: 2026-12-15. The owner approves the proposed in-app lifecycle: a purchase alert shows needs ordering; after the supplier order is placed externally, a user records it as ordered with expected date and optional reference; it remains visible awaiting delivery and becomes overdue after the expected date. Acknowledgment records the named user and time but does not hide or resolve the need. One open purchase alert per die type is updated instead of duplicating alerts as its quantity changes.
- A confirmed receipt records the actual quantity and updates usable stock. The purchase alert resolves after the ordered replacement quantity is received; partial receipts leave the outstanding balance visible. The affected die's own editable low-stock threshold must also be followed: a low-stock warning remains while usable quantity is at or below that threshold, even if an order's purchase alert is resolved. D-178/D-179's explicit 1→0 and 2→1 purchase alerts remain required. These rules do not automatically send email or place supplier orders.
- Concurrent changes require a fresh review; retries must not duplicate receipts. D-181 records order and receipt permissions and changed/cancelled-order behavior. Exact permission codes, MFA and alert presentation remain to be specified. No implementation, deployment or production change is authorized.

## D-179 — Damaged plate replaced by an identical spare

- Date: 2026-12-15. The owner approves the operator workflow for replacing a damaged active plate with an available spare of the same type. After reviewing the reason and quantity change, the operator confirms without administrator approval; record the reasoned discard and reduce usable quantity by one while the same die type remains active. Identical physical plates remain one shared library record under D-054. The confirmed action must be atomic, audited with named actor, time, reason, before/after, plate and preset, and require an authorized online session. No calculator value changes.
- In addition to the 1→0 purchase alert under D-178, a decrease from 2 usable plates to 1 must show a persistent in-app alert to purchase a replacement. This transition alert is required even if an independently configured low-stock threshold would not otherwise alert; configurable thresholds remain in place. The alert does not itself create or send a purchase order; no email. D-180 records the approved lifecycle and threshold interaction.
- A stale simultaneous quantity or assignment change stops and requires fresh review; if availability of a spare cannot be confirmed, do not activate it. A known rejection leaves quantity and association unchanged; an uncertain result retains the same request for result checking/idempotent retry without duplicate discard. No implementation, deployment or production change is authorized.

## D-178 — Damaged plate with no replacement and purchase alert

- Date: 2026-12-15. The owner approves recording a reasoned damaged-plate discard even when no replacement is available. After review and confirmation, the discard, usable-quantity reduction and removal of the active preset association are saved together; the preset shows no active plate and the label calculator remains usable with unchanged values. A transition from one usable plate to zero must show a persistent in-app alert that a replacement needs to be purchased. Existing configurable die low-stock thresholds also continue to apply. This is an alert, not an instruction to create or send a purchase order; email remains disabled under D-166.
- A stale simultaneous change must stop the action and require fresh review. Known rejection leaves quantity and assignment unchanged. An uncertain result retains the same request for result checking/retry without duplicate discard; shared changes require an authorized online session. Record named actor, time, reason, before/after quantity, affected die and preset. Ordinary operators need no administrator approval for the approved replacement/discard flow. Exact authorization, persistence and recovery implementation remain to be reviewed; no implementation, deployment or production change is authorized.

## D-177 — One active die plate per label preset

- Date: 2026-12-15. A label preset may optionally have one active die plate. A preset without a plate remains valid. The same plate may not be actively assigned to multiple presets. The association has no effect on label-calculator values or calculations. Ordinary operators working with the plates may remove an assignment and activate a replacement without administrator permission. When an operator replaces a damaged plate, the app must record its discard and reduce its usable quantity. D-054's reason and audit requirements still apply. Named-user access and the exact review, operation, audit, concurrency and failure safeguards need specification. Archiving, unavailability and historical association behavior remain undecided. No implementation, production change or deployment is authorized.

## D-176 — Die Library starts from manually created records

- Date: 2026-12-15. The owner will create Die Library records from scratch; no existing die records, designer data or files are to be imported from Papirlager or the legacy designer. This supersedes the copy/import and reconciliation approach in D-053 and D-165 for establishing the Suite die library. Papirlager and the legacy applications remain unchanged; operational authority, any comparison against physical dies, and cutover/retirement still require a separately agreed plan and explicit approval. It does not remove the need to verify usable physical quantities before production use.
- The owner approves the recommended direction for named access, separate design/quantity permissions, protected threshold/profile settings and MFA; personal offline drafts with online review before shared save, conflict checks, versioned manager-controlled profiles, and a reviewed file capability starting with PDF and common images. Exact permission codes, file formats/limits, offline security, profile versioning, and the implementation architecture and tests require detailed specification and review. Email remains disabled.
- The owner requests the ability to assign a die plate to a label preset. Relationship cardinality, selection behavior and any effect on calculations remain undecided; presenting options does not authorize implementation. No deployment, production changes, importing records, or modification of legacy applications is authorized.

## D-175 — HERMA new-width receipt and different-width order

- Date: 2026-12-10. When a HERMA delivery requires a new-width product but the purchase order is for a different width, receive the new-width material separately without linking or changing that order. Product creation, barcode mapping and the receipt remain one protected all-or-none transaction under D-171 and D-173. No production change or deployment is authorized by this decision.

## D-174 — HERMA offline cache trust boundary

- Date: 2026-12-10. The owner chose automatic synchronization for a recently prepared HERMA cache, accepting that deliberate edits to unencrypted browser-local drafts or reassociation with a newer preparation cannot be reliably detected. A seven-day-old preparation requires protected online review. Server-side session authorization, product/mapping/order revalidation, atomicity and idempotency remain mandatory. Offline actor and capture-time claims remain unverified. This does not authorize production deployment.

## D-173 — HERMA receipt exception and handoff design

- Date: 2026-12-10. The owner approved the phone-first HERMA Receive design: protected same-phone online manager adoption with MFA, a reason, both actors recorded, server-side linkage and at-most-once receipt; the original offline actor and time are reported, not tamper-proof. Existing product-management authorization still applies.
- Over-deliveries require authorized review and reason. A reviewer may correct the entry or accept the excess as a linked extra receipt in the same atomic batch. For mixed lengths, the reviewer allocates the remaining ordered rolls across the actual-length rows; validate the allocation and retain the original order details and complete variance history.
- App-level shared-device restrictions and retained drafts do not make unencrypted browser data confidential. Seven-day stale caches allow capture but require online review. Phone EAN-13 decoder candidates remain subject to dependency, licence, offline and real-device review; handheld integration remains post-launch. This approval authorizes recording and preparation; production change or deployment is not authorized.

## D-172 — HERMA phone-first offline receipt safeguards

- Date: 2026-12-10. The owner approved explicit manager adoption of another operator's offline draft, with review, both actors recorded and the original draft prevented from later submission. The precise secure handoff and atomic linkage require design review before implementation.
- Over-delivery stops for authorized review; retain actual quantities and a reason. The reviewer's available actions remain to be defined before implementation.
- Warn after seven days without refreshing prepared offline mappings. Older cached data may be used to prepare a draft, but stock changes require online review. Preserve pending drafts on sign-out, restrict their submission to the original operator or an authorized adopting manager, and disclose that browser-local storage is unencrypted.
- Review a maintained, licensed EAN-13 decoder for supported phones and offline use before adding it. Phone-camera integration is first; dedicated handheld integration and device acceptance are deferred until after launch. This decision authorizes documentation and planning, not implementation, dependency installation, deployment or production changes.

## D-171 — HERMA new-width and mixed-length receipt direction

- Date: 2026-12-09. The owner approved the proposed protected new-width product workflow, offline drafts, one all-or-none batch containing actual mixed roll lengths, and order variance review. Product, mapping and receipt must commit together when creation is part of the receipt; no shared stock changes merely from an offline draft.
- The exact session handoff, barcode decoder, test fixtures and schema implementation need review; this approval requests an implementation scope and tests and does not authorize implementation, deployment or production changes.

## D-170 — HERMA Receive width and batch rules

- Date: 2026-12-09. The owner confirmed one width per Receive batch, that the user should be able to create a new product for another width, that a delivery may have mixed roll lengths, and that saving a batch must be all-or-none.
- Product-creation authorization and online/offline behavior, matching, purchase-order variance handling and the detailed batch/synchronization design remain to be reviewed. This does not authorize implementation or production changes.

## D-169 — HERMA Receive workflow choices

- Date: 2026-12-09. The owner chose both phone-camera and handheld-barcode scanning, offline HERMA barcode lookup, a single batch for deliveries with multiple roll lengths, and a width choice with `Standard` selected by default and an `Other` option that reveals a width input. Standard uses a saved default for the mapped product.
- Matching and ambiguity handling, batch atomicity, protected mapping, offline storage/synchronization and device details remain to be specified and reviewed. These choices do not authorize implementation, dependencies, deployment or production changes.

## D-168 — Combined material QR label size

- Date: 2026-12-09. The owner chose one 100 mm wide by 35 mm high physical label containing both the product's Receive and Pick QR codes. Reprinting does not replace the active QR pair. Physical printer fit, readable product identification and phone scanning must be verified before operational use.
- HERMA has indicated that its barcodes are static; the supplier's guide and barcode meaning have not yet been reviewed. No supplier-barcode workflow or mapping is approved by this decision.

## D-167 — Protected in-app critical incidents

- Date: 2026-12-09. The owner approved a Home count for MFA-verified users with `technical.integrations`, paginated open and resolved incidents, return/reconnect/60-second refresh, unavailable-state messaging, and removal of technical email wording and new technical email queueing. Existing evidence and protected resolution auditing are retained. Apply the migration to fake Development only after separate review; production release is not authorized.

## D-166 — In-app operational notifications

- Date: 2026-12-09. The owner chose in-app notifications because the app will be used daily. Operational inventory and technical alerts are to be reviewed in the app rather than delivered by email; email delivery and its acceptance timing are not required for this release. This supersedes conflicting operational-email requirements in earlier decisions, including D-049, D-099, D-100 and D-109, without deleting their history.
- Alerts cannot reach users while the app is closed; verify that relevant information remains visible when they next open the app. Review any gaps in technical-alert visibility before release. This decision does not change account recovery requirements or authorize deployment, production configuration, or removal of existing code and evidence.

## D-165 — Phased first production release

- Date: 2026-12-08. The owner approved a first release containing stock viewing, online and offline Receive/Pick, Label Calculator, Die Cut Designer and Die Library, including migration of existing Papirlager die records. This supersedes D-097/D-098's exclusion of calculator and die modules from the first release; other features may follow in separately approved increments.
- Preserve existing PrintLab and Papirlager applications. Copy and reconcile die records with Papirlager and physical stock; Papirlager stays authoritative until owner approval and rollback readiness. Offline movements retain the approved named-session, synchronization and conflict safeguards.
- Continue using GitHub Pages as the planned frontend and fake-data preview; review GitHub's sensitive-transaction guidance and the production sign-in setup with the owner before release. Never include secrets or operational records in published static files.
- Complete and verify backup and isolated restore, access/security, feature-specific acceptance, production environment review, owner recovery and data cutover before real operational use. The reserved project was used for an approved rehearsal; inspect it and separately approve cleanup or replacement. Review the exact release and obtain explicit commit/publish and separate production-release approvals. Later features receive their own reviews and release approvals.
- This decision approves planning and revised scope, not deployment, production configuration, data import or deletion. Tasks 34–38 remain open until their requirements pass.

## D-164 — Complete label designs before showing results

- Date: 2026-12-07. The owner directed Suite to withhold the job result when any started design has labels without lanes or lanes without labels. An untouched empty design may remain; designs whose requested lanes are unavailable also block results.

## D-163 — Whole-number label quantities

- Date: 2026-12-07. The owner confirmed label quantities must be whole numbers. Suite rejects fractional quantities and displays no partial job result; zero remains an empty design quantity.

## D-162 — Equal output across label lanes

- Date: 2026-12-07. The owner confirmed all lanes on a label product have the same output and approved requiring labels per click to divide evenly by maximum lanes. Invalid existing preset records are preserved but cannot be used for calculation until corrected.

## D-161 — Whole-number label lane counts

- Date: 2026-12-07. The owner confirmed label calculator lane counts must be whole numbers. Suite rejects fractional lane inputs and does not display a partial calculation; zero remains an empty design input.

## D-160 — Fixed label output per occupied lane

- Date: 2026-12-07. The owner confirmed fixed output per lane applies to every label product, with total clicks based on the largest required quantity on any occupied lane and excess per occupied lane shown as waste.
- Suite uses preset labels per click divided by maximum lanes as the fixed per-lane rate, adds the preset's setup clicks to the largest lane requirement divided by that rate, then rounds clicks up to the next ten. Split design quantities are rounded up per lane to avoid underproduction. This supersedes legacy L-01/L-02 outputs and D-159's prior Standard formula in Suite; the legacy application and historical evidence are unchanged.
- Penta-Petit example: 24 labels per click across six lanes, 18 setup clicks and 1,820 labels on one lane or each of six lanes produce 480 clicks and 1,920 labels per occupied lane, with 100 waste each. With a second lane needing 1,000, its waste is 920.

## D-159 — Standard Label Calculator logic for Penta-Petit

- Date: 2026-12-07. The owner directed Suite to use Standard logic for Penta-Petit and supplied a six-design example: 1,820 labels on each of six lanes, 24 labels per click across all lanes, and 18 extra clicks gives 473 raw clicks, 480 rounded clicks, 1,920 produced and 100 waste per lane.
- This supersedes the legacy Penta-Petit special path in D-029 for Suite only; L-04 remains historical evidence. Existing preset records are preserved and both stored types use the Standard logic. The legacy app is unchanged.

## D-158 — Public fake-Development phone preview

- Date: 2026-12-04
- Status: approved by the owner for a synthetic phone preview only.
- Publish the reviewed 12-file static preview on a dedicated GitHub Pages branch
  without changing `main`, production or email settings. Public hosting and
  GitHub's advice against sensitive transactions were disclosed before approval.
- Add `https://printlab26.github.io` to fake Development's shared allowed-origin
  setting, preserving its four local defaults. The origin covers that host and
  applies to every function using the setting; it does not authorize real data.
- This approval does not authorize production release, cleanup, real accounts,
  email delivery or a change to the USB retention policy.

## D-157 — Synthetic authentication restore and recovery rehearsal

- Date: 2026-12-03
- Status: approved by the owner for a separate fake-data target.
- Pause the prior isolated rehearsal project and create a new fake-data target in PrintLab; preserve all USB backups and existing rehearsal artifacts. No cleanup or production release is authorized.
- The owner approved disabling public signup, setting a synthetic-only recovery rate-limiting key, and deploying only `username-login` and the five previously reviewed owner-recovery functions to the new isolated target for the planned tests.
- The owner later approved deploying the eight remaining Development password/MFA recovery and account-management functions to that isolated target for verification, without email delivery, cleanup or production release.
- The owner separately approved replacing the isolated target's designated-owner binding with labelled synthetic account `test.owner.recovery.bc72776b`; the changed binding and recovery artifacts are to remain until separately approved cleanup.

## D-156 — Separate synthetic restore target

- Date: 2026-12-03
- Status: approved by the owner for a fake-data restore rehearsal.
- Pause the quarantined `PrintLab Suite` project and create a separate fake-data restore target in the PrintLab organization. Preserve the existing USB backup and do not clean up or release to production under this authorization.
- The owner also approved disabling public signup and deploying only `username-login` to that isolated target to test the recovered app with synthetic data.
- The owner subsequently approved deploying five owner-recovery functions to the isolated test target for limited synthetic endpoint checks, without cleanup or production release.
- The owner separately approved a synthetic-only recovery rate-limiting key and invalid-request checks. Retain the key and test artifacts until separately approved cleanup; do not change the owner binding or release to production under this approval.

## D-155 — Synthetic restore rehearsal in the reserved project

- Date: 2026-12-03
- Status: approved by the owner for a synthetic restore rehearsal only.
- Permit the verified fake Development USB database backup and separately labelled synthetic Storage fixture to be restored to the reserved `PrintLab Suite` project. This is a narrow temporary exception to D-126's untouched-project boundary.
- Keep the target quarantined with fake data; do not clean it up, reset it, release it or use real operational data without separately reviewed explicit owner approval. Do not change the Development source during restoration.
- The owner subsequently approved disabling public signup, deploying only `username-login` and creating a labelled synthetic account for an app recovery test on the quarantined target. Retain the rehearsal artifacts; cleanup and production release remain separately gated.
- The owner also approved correcting the restored rehearsal project's permissions to match Development and rerunning security tests. This approval does not authorize cleanup or production release.

## D-154 — Ordinary USB backups without encryption

- Date: 2026-12-03
- Status: approved by the owner after being informed that complete backups include authentication and account data.
- Backup files may be unencrypted on the designated removable USB. This supersedes D-116's encryption requirement and the encrypted-media wording in D-117 and D-118. Keep the drive in controlled physical custody; anyone with it can read its files.
- Drive identity, complete database/authentication and Storage coverage, verification, retention, and an isolated pre-live restore rehearsal remain required. This decision does not approve production release.

## D-153 — Backup retention slot for a fifth week

- Date: 2026-12-02
- Status: approved by the owner for task 34.
- In a five-week month, update the fourth slot. For a deterministic four-slot month, days 1–7, 8–14, 15–21, and 22 through month-end use slots one through four respectively. All other D-114–D-119 safeguards remain in force.

## D-148 — Technical-alert recipient access

- Date: 2026-12-01
- Status: approved by the owner for task 28.
- Technical-alert recipients use a separate list managed with the MFA-protected `system.configure` permission. Technical-event viewing and incident review require `technical.integrations`; alerts contain only approved sanitized summaries.

## D-147 — Uncertain transactional email delivery

- Date: 2026-12-01
- Status: approved by the owner for task 26.
- Keep an uncertain send visible for review and stop automatic resends until delivery is confirmed or a protected reviewer explicitly approves a resend. Clearly confirmed failures may be retried.
- Brevo's idempotency window is limited; a lost response must not be treated as proof that no message was sent.

## D-146 — Offline synchronization and protected conflict review

- Date: 2026-11-30
- Status: approved by the owner for task 23.
- Automatically synchronize only when the recorded capture session matches the currently authorized named session. Retain conflicts and other-session items locally for review; retry with the original operation ID.
- A separately assigned MFA-protected permission is required for review and explicit cancellation, which is recorded on the server. Browser-local capture-session metadata is editable and does not constitute tamper-proof proof of the original session.

## D-145 — Initial offline browser storage boundary

- Status: approved by the owner for task 22.
- The minimum product snapshot and pending movements may be stored unencrypted in the browser profile. Offline capture is limited to the last verified named session; protected actions remain online-only.
- Pending items survive restart and sign-out. Remote revocation cannot be learned while disconnected and must be checked on reconnection before synchronization. Anyone with access to the browser profile may inspect its local data.

## D-144 — Versioned opaque material QR identifiers

- Date: 2026-11-26
- Status: approved for task 19
- Material QR codes carry versioned opaque identifiers resolved by the server to a product and action. Protected replacement atomically retires the old pair, issues a new pair, and audits the replaced identifiers; test scans resolve without changing stock. Movement confirmation remains task 20.

This file records durable product decisions. Add a dated entry when a decision changes project scope, architecture, workflow, data ownership, or the approved experience.

## D-143 — Minimum order foundation for Receive

- Date: 2026-11-24
- Status: approved for task 15
- Add the minimum order data and receipt linkage needed to compare actual receipts against pending orders and retain variance. Order administration and delivery-status screens remain in task 24.

## D-142 — Limited inventory history actor names

- Date: 2026-11-24
- Status: approved for task 14
- Ordinary authorized inventory-history viewers may obtain only the display names of actors associated with requested movement records. This does not grant general access to user profiles or protected security-audit information.
- The lookup is read-only and subject to the existing live-session access gate. Deployment remains separately approved.

## D-001 — Build a new application

- Date: 2026-11-06
- Status: approved
- Decision: Build PrintLab Suite as a new, independent application.
- Reason: Preserve the working PrintLab and Papirlager applications and avoid coupling the new suite to assumptions in either legacy implementation.

## D-002 — Preserve legacy applications

- Date: 2026-11-06
- Status: approved
- Decision: Do not modify or replace PrintLab or Papirlager during branding, discovery, prototyping, or initial suite development.
- Consequence: Any source-code reuse or offline-file migration must be planned as a separate, reversible phase without connecting to or editing either legacy application.

## D-003 — Product identity

- Date: 2026-11-06
- Status: approved
- Decision: Use the name PrintLab Suite and the supporting line “Calculate. Prepare. Produce.”

## D-004 — Brand source of truth

- Date: 2026-11-06
- Status: approved
- Decision: Use PrintLab Brand Kit v1.1 instead of the earlier exploratory brand concepts.

## D-005 — Interface direction

- Date: 2026-11-06
- Status: approved with functional flexibility
- Decision: Use the published HTML mockup as the visual foundation.
- Boundary: The look is approved; functions, calculations, records, fields, and workflows will be adjusted during requirements discovery and implementation.

## D-006 — Language and device priorities

- Date: 2026-11-06
- Status: approved
- Decision: The application will be bilingual in English and Danish. Desktop is the primary experience; responsive support remains required.

## D-007 — Implementation gate

- Date: 2026-11-06
- Status: approved
- Decision: Do not begin production application coding until branding and application style are approved and the relevant functional requirements have been reviewed.
- Current state: Branding and style are approved. Functional discovery remains in progress.

## D-008 — Two-level Codex skills and safe adaptation

- Date: 2026-11-09
- Status: approved
- Decision: Use reviewed general-purpose skills from the user-level `.agents/skills/` directory and narrowly scoped PrintLab-specific skills from the repository `.agents/skills/` directory.
- Safety boundary: Third-party binaries, hooks, telemetry, automatic downloads, unsafe shell helpers, and unapproved external integrations are excluded. Adapted skills must document removed or restricted capabilities.
- Project scope: Project skills cover architecture and module integration, Brand Kit v1.1 compliance, and workflow/regression testing. They do not invent production calculations or manufacturing specifications.

## D-009 — Preserve imported production behaviour

- Date: 2026-11-09
- Status: approved
- Decision: Existing operational calculations and functional modules will be migrated with their established behaviour intact, using existing implementations and verified outputs as characterization and regression baselines.
- Boundary: Do not rewrite or optimise proven formulas without explicit approval. Isolate copied functionality where practical, report migration or behavior mismatches without silent logic changes, and do not connect to or modify the running PrintLab or Papirlager applications.

## D-010 — Open operational access with protected administration

- Date: 2026-11-09
- Status: approved
- Decision: All users may access all ordinary operational features; routine operational work will not be divided into operator and manager permission tiers.
- Identity: A shared/general user identity is acceptable. Saved calculations, stock corrections, and configuration changes do not require attribution to an individual employee.
- Access experience: Ordinary operational use opens without sign-in on company workstations. Protected administration requires separate access.
- User administration: The project owner can create users and assign their permissions.
- Named-account scope: Named users can sign in for both ordinary operational features and protected functions. Sign-in is optional for ordinary operations and required for protected functions, which are available only when the project owner has granted the relevant permission.
- Granularity: Protected permissions are assigned separately to support narrow access. Initial categories are user and permission management, system configuration, technical integrations, production-formula management, and audit access.
- Formula activation: Formula editing and formula approval/activation are separate permissions and explicit actions. Editing a formula cannot make it operational. One trusted user may initially hold both permissions, which remain independently assignable for future two-person control.
- Boundary: Production-formula changes and technical administration remain protected. Other finer-grained permissions, delegation and the owner-account emergency recovery method, authentication implementation details, technical recognition of approved onsite workstations and networks, and remaining audit export, retention and storage-integrity controls remain in discovery.

## D-011 — Initial user and device scope

- Date: 2026-11-11
- Status: approved
- Decision: The initial launch will support up to five users using shared Windows PCs, personal PCs, and phones. Access must work onsite and remotely, and phones must provide the full application rather than a reduced workflow set.
- Boundary: Existing authentication and permission requirements still govern protected functions across all devices and locations. Additional remote-access controls, device-management expectations, supported browsers and operating-system versions, and technical recognition of approved onsite workstations and networks remain in discovery.

## D-012 — Named-user sign-in for remote access

- Date: 2026-11-11
- Status: approved
- Decision: Unsigned ordinary operational access is limited to eligible onsite company workstations. Every remote session requires a named-user sign-in, including access to ordinary operational features.
- Boundary: Protected functions continue to require both sign-in and the relevant assigned permission. Authentication implementation details, technical recognition of approved onsite workstations and networks, and any additional remote-access controls remain in discovery.

## D-013 — Suite-managed credentials and migration-ready authentication

- Date: 2026-11-11
- Status: approved requirement; implementation pending architecture review
- Decision: PrintLab Suite will manage its own named usernames and passwords rather than depend on an existing company identity provider. Supabase is the preferred initial authentication provider.
- Portability: The authentication design must support a future migration to a company-managed server without making Supabase-specific identity behavior part of unrelated application modules.
- Boundary: Supabase is not yet approved as implemented production architecture. Provider configuration, data contracts, credential migration, reset delivery and recovery, security controls, deployment, and rollback must be reviewed during the technical architecture phase before implementation.

## D-014 — Closed account registration and owner-managed lifecycle

- Date: 2026-11-11
- Status: approved
- Decision: PrintLab Suite will not offer public self-registration. The project owner creates and deactivates named-user accounts, assigns their permissions, and can initiate password resets. Signed-in users can change their own passwords.
- Boundary: D-129 through D-133 later resolve temporary-password delivery/expiry, TOTP recovery, break-glass operations, and rehearsal. Username-change rules, password rate limiting, production workstation/network recognition, remaining session metadata, and further unapproved sign-in protections remain for operating policy or later architecture review.

## D-015 — Multi-factor authentication boundary

- Date: 2026-11-11
- Status: approved
- Decision: Multi-factor authentication enrollment is mandatory for every named account used remotely and every named account holding one or more protected permissions. Unsigned ordinary access on an eligible onsite company workstation does not require MFA.
- Boundary: D-130 through D-133 later resolve TOTP recovery and emergency owner-recovery behavior. Remaining session-identification fields, production revocation propagation evidence, and unapproved event-driven reauthentication details remain for architecture review.

## D-016 — Eligible onsite workstation boundary

- Date: 2026-11-11
- Status: approved
- Decision: Unsigned ordinary operational access is allowed only from a company-owned or explicitly company-approved Windows PC connected to the onsite company network. Personal PCs and phones always require named-user sign-in, including when used onsite.
- Boundary: The technical method for recognizing an approved workstation and trusted onsite network remains for architecture and security review. Protected functions still require named-user sign-in and the relevant permission on every device.

## D-017 — Username-based sign-in with optional email

- Date: 2026-11-11
- Status: approved
- Decision: Named users sign in with a unique username assigned by the project owner, not with an email address. Email is optional account metadata for recovery or contact purposes.
- Boundary: D-129 later resolves temporary-password delivery without requiring email, and D-107/D-128 resolve the initial provider mapping/account-creation boundary. Username-change rules remain in discovery.

## D-018 — Password policy

- Date: 2026-11-11
- Status: approved
- Decision: Passwords require at least 15 characters; the system supports at least 64 characters, spaces, and passphrases. Character-composition formulas are not required. New and changed passwords are screened against common, expected, and known-compromised values.
- Lifecycle: Passwords do not expire on a routine schedule. A change is required after suspected compromise or a project-owner-initiated reset.
- Basis: The policy follows the password guidance in NIST SP 800-63B-4: https://pages.nist.gov/800-63-4/sp800-63b.html
- Boundary: D-128 later resolves the initial local blocklist/update approach and D-129 resolves reset delivery. Rate limiting and production provider verifier configuration remain for architecture and security review.

## D-019 — Password and MFA recovery

- Date: 2026-11-11
- Status: approved
- Decision: Before a password or MFA reset, the project owner verifies the user's identity directly. Password recovery uses a single-use temporary password delivered through a separate trusted channel and forces replacement at the next sign-in. A lost MFA factor may be revoked only after identity verification, and the user must enroll a replacement factor before resuming access that requires MFA.
- Audit: Password-reset and MFA-recovery events are recorded in the security audit history.
- Boundary: D-129 through D-133 later resolve temporary-password expiry/delivery, identity-verification procedure, TOTP recovery, and emergency owner recovery. Security-audit retention/export/storage remains for operating policy and architecture review.

## D-020 — Security and administrative audit boundary

- Date: 2026-11-11
- Status: approved
- Decision: Named, timestamped audit records are required for successful and failed sign-in attempts; account and permission changes; password and MFA recovery; formula edits and approval or activation; system-configuration changes; and technical-integration changes.
- Record content: Each event records the timestamp, action, result, affected target, and named actor or attempted account identifier where available.
- Operational boundary: Ordinary operational work may continue under the shared/general identity without attribution to an individual employee.
- Boundary: Audit export format, retention duration, system-level archival and deletion processes, storage-level integrity and tamper-resistance controls, privacy handling, and emergency access remain in discovery and architecture review.

## D-021 — Protected audit access and immutable events

- Date: 2026-11-11
- Status: approved
- Decision: Audit access is a separately assignable protected permission. It permits viewing and exporting audit records but does not permit editing or deleting individual audit events.
- Initial ownership: The project owner initially holds audit access and may assign it independently to another named user.
- Integrity: Individual audit events are immutable through the application for every user, including the project owner.
- Boundary: Export format, retention duration, system-level archival and deletion processes, storage-level integrity controls, privacy handling, and emergency access remain in discovery and architecture review.

## D-022 — Initial protected-permission ownership

- Date: 2026-11-11
- Status: approved
- Decision: At initial launch, the project owner holds every protected permission: user and permission management, system configuration, technical integrations, formula editing, formula approval/activation, and audit access.
- Granularity: Every protected permission remains independently assignable to other named users. Initial ownership does not merge permissions or remove the separate formula editing and approval/activation actions.
- Boundary: D-127 and D-129 through D-133 later resolve the initial owner lifecycle/recovery and temporary recovery access. Periodic access review and any future delegation procedure remain in discovery.

## D-023 — No second human recovery administrator at launch

- Date: 2026-11-11
- Status: approved
- Decision: No second trusted person will act as a recovery administrator for the initial launch.
- Consequence: Owner-account recovery is a single-person availability risk. The architecture must provide a secure emergency recovery method that does not depend on another PrintLab Suite user.
- Boundary: D-131 through D-133 later resolve pack format/generation/custody/use/replacement, loss escalation, and rehearsal. Technical implementation remains separately gated.

## D-024 — Company-owned break-glass recovery pack

- Date: 2026-11-11
- Status: approved requirement; implementation pending architecture review
- Decision: Owner-account emergency recovery uses a company-owned break-glass recovery pack stored securely outside PrintLab Suite, its application data, and the Git repository. Recovery material is one-time use.
- Recovery effects: Use revokes existing owner sessions, resets the owner password and MFA enrollment, records the incident in the security audit history, and requires immediate generation and secure storage of a replacement recovery pack.
- Secret boundary: Credentials, recovery codes, customer information, and recovery-pack secrets must never be stored in Git.
- Boundary: D-131 through D-133 later resolve pack generation/custody/use/replacement, provider escalation, and testing. Technical implementation and production setup remain separately gated.

## D-025 — No automatic session timeouts

- Date: 2026-11-11
- Status: approved
- Decision: Named sessions do not expire or lock automatically because of inactivity or total elapsed time. A fresh MFA challenge is not required solely because a fixed amount of time has passed within an authenticated session.
- Termination: A session ends through explicit logout, account deactivation, password or MFA recovery, break-glass recovery, administrator-initiated revocation, or another security-driven revocation.
- Risk: This prioritizes continuity and convenience but increases exposure when an authenticated device is left unattended or lost. It intentionally does not follow the automatic timeout approach recommended for higher-assurance sessions in NIST SP 800-63B-4.
- Boundary: Session-identification fields, privacy treatment, revocation propagation time, session-token protection and rotation, and any event-driven reauthentication triggers remain in discovery and architecture review.

## D-026 — Active-session visibility and revocation

- Date: 2026-11-11
- Status: approved
- Decision: Named users can view their active signed-in devices or sessions and revoke one or all of their own sessions. The project owner can view and revoke active sessions for any named user.
- Automatic security revocation: Account deactivation, password reset, MFA reset, and break-glass recovery revoke all affected sessions.
- Lost device: A lost or stolen device triggers immediate manual revocation of its session or, when the session cannot be identified confidently, all sessions for the affected user.
- Audit: Session creation and revocation events are recorded in the security audit history.
- Boundary: Session-identification fields, privacy treatment, session-token protection and rotation, event-driven reauthentication triggers, provider capabilities, and revocation propagation time remain in discovery and architecture review.

## D-027 — Authenticator-app TOTP for MFA

- Date: 2026-11-11
- Status: approved requirement; implementation pending architecture review
- Decision: MFA uses standard authenticator-app TOTP. SMS is not used. A named user may enroll a second authenticator-app factor as an optional backup.
- Recovery: PrintLab Suite does not implement custom MFA recovery codes. Ordinary-user recovery uses the approved project-owner reset process; project-owner recovery uses the approved company-owned break-glass pack.
- Audit: Factor enrollment, removal, and reset events are recorded in the security audit history.
- Portability: The factor model must remain portable enough to support the approved future move from Supabase to a company-managed server.
- Boundary: Enrollment interface, supported authenticator applications, provider configuration, factor limits, secret handling, and migration mechanics remain for Phase 4 architecture review.

## D-028 — Existing calculations are the authoritative migration baseline

- Date: 2026-11-11
- Status: approved
- Authority: The project owner is the operational authority for the existing PrintLab calculations.
- Decision: Existing calculations are running correctly and must be migrated without calculation changes. Preserve formulas, lookup tables, constants, exceptions, units, tolerances, rounding, warnings, outputs, and edge-case behaviour.
- Validation: Approved real examples provide characterization and regression evidence that the migrated implementation matches the current application; they are not an invitation to redesign or optimize the calculation.
- Mismatch handling: Report any mismatch between an example and current application behaviour. Preserve the current implementation unless the project owner explicitly approves a separate correction.

## D-029 — Initial Label Calculator regression baseline

- Date: 2026-11-11
- Status: approved
- Decision: Five cases captured through the deployed Label Calculator's real browser workflow are the initial regression baseline: standard single-design output, multi-design lane distribution, maximum-lane enforcement, the Penta-Petit special path, and zero-label validation.
- Exact evidence: Inputs, displayed totals, per-lane outputs, rounding, validation text, and console observations are recorded in `PRINTLAB-CALCULATOR-INVENTORY.md` as cases L-01 through L-05.
- Existing behaviour: Case L-02 displays `-720` waste on each Design 1 lane. This observed output is part of the approved baseline and must not be silently corrected during migration.
- Boundary: Approval establishes regression evidence, not permission to change formulas. Historical production examples may supplement the baseline later.

## D-030 — Die-cut stop indicator scope and meaning

- Date: 2026-11-11
- Status: approved
- Scope: The die-cut stop indicator is used only in the Flowpack and Candy Jar calculators.
- Decision: The indicator is an operator early-warning point calculated as the final job length minus `15 m`. Reaching it means the job will be finished after another `15 m`; it is not extra printing or waste.
- Display requirement: Wherever Flowpack or Candy Jar labels a value as the die-cut stop, it must show the early-warning distance rather than the final job length. For example, a `94 m` job has a die-cut stop of `79 m`.
- Observed mismatch: The deployed Flowpack design rows currently show the final length in the die-cut-stop column while the overall result shows the correct early-warning distance. The row display is not authoritative and must not be preserved as migration behaviour.
- Boundary: This clarification does not change the established production calculation; it defines the authoritative meaning and presentation of an existing output.

## D-031 — Initial Flowpack Calculator regression baseline

- Date: 2026-11-11
- Status: approved
- Decision: Five cases captured through the deployed Flowpack Calculator's real browser workflow are the initial regression baseline: standard lookup, fractional table basis and rounding, multiple designs using all lanes, maximum-lane enforcement with three-across mode, and zero-kilogram validation.
- Exact evidence: Inputs, adjustments, modes, table bases, totals, rounding, lane enforcement, validation text, and console observations are recorded in `PRINTLAB-CALCULATOR-INVENTORY.md` as cases F-01 through F-05.
- Die-cut stop correction: The authoritative Flowpack die-cut stop follows D-030 and equals final job length minus `15 m`. The deployed row display that repeats final length is explicitly excluded from the approved baseline.
- Boundary: Approval establishes regression evidence and the corrected output meaning; it does not authorize changes to lookup tables, interpolation, adjustments, rounding, or other calculation logic. Historical production examples may supplement the baseline later.

## D-032 — Candy Jar printed-foil capacity output

- Date: 2026-11-11
- Status: approved requirement; implementation deferred
- Decision: Candy Jar must display how many kilograms of candy the foil actually printed is sufficient for. The output is distinct from approximate candy weight and total kilograms used for calculation.
- Calculation: `printed foil capacity kg = total clicks × 45 wrappers per click ÷ 190 pieces per kg`, displayed to one decimal place. It therefore reflects the existing adjustment, Midi or Maxi safety allowance, and complete-click rounding already included in total clicks.
- Wording: The operator-facing result should clearly state `Printed foil enough for: X kg` or an equivalent approved Danish translation.
- Preservation boundary: This adds a derived output only. It must not change jar overrides, wrappers per jar, pieces per kilogram, wrappers per click, the 2 kg adjustment, safety factors, clicks, length, or die-cut stop.

## D-033 — Candy Jar requires whole-jar quantities

- Date: 2026-11-11
- Status: approved
- Decision: Candy Jar accepts only positive whole-number jar quantities because the input unit is pieces. Zero, negative, fractional, blank, and non-numeric values must not produce a calculation.
- Observed mismatch: The deployed calculator currently accepts fractional values such as `1.5` jars because the number input has no integer step. This is not authoritative migration behaviour and must not be preserved.
- Validation: The interface must clearly reject or prevent fractional jar entry without changing any calculation for valid whole-number quantities.

## D-034 — Initial Candy Jar Calculator regression baseline

- Date: 2026-11-11
- Status: approved
- Decision: The complete configured Candy Jar characterization matrix in `PRINTLAB-CALCULATOR-INVENTORY.md` is the initial regression baseline. It covers all 14 Midi and Maxi overrides, both fallback formulas, small-job die-cut-stop boundaries, zero and negative validation, and the approved printed-foil-capacity derivation.
- Verification: Twenty positive live cases matched the current source rules for approximate weight, adjustment, calculation weight, clicks, length, and die-cut stop with zero mismatches and no browser console errors.
- Exclusions: C-17 and C-18 document the deployed fractional-input mismatch and are excluded from behavior to reproduce. Suite must reject them under D-033.
- Existing exception: The Maxi `1,296` override result of `8,041` clicks is authoritative and must be preserved exactly.
- Boundary: Approval does not authorize changes to overrides, constants, adjustment, safety factors, rounding, or valid whole-number calculation behavior. D-032 adds only the derived printed-foil-capacity output.

## D-035 — Roll Length explanatory values use display rounding

- Date: 2026-11-11
- Status: approved
- Decision: Every displayed Roll Length inner-diameter value, including the explanatory formula line, uses the same authoritative two-decimal display rounding as the primary result.
- Observed mismatch: The deployed wall-derived mode can expose a raw floating-point value such as `7.699999999999999 cm` while the primary result correctly displays `7.7 cm`. The raw artifact is not authoritative migration behaviour and must not be preserved.
- Boundary: This is a presentation correction only. It does not alter the stored numeric value, geometry formula, unit conversion, calculated length, or length rounding.

## D-036 — Initial Roll Length Calculator regression baseline

- Date: 2026-11-11
- Status: approved
- Decision: Cases R-01 through R-10 in `PRINTLAB-CALCULATOR-INVENTORY.md` are the initial Roll Length regression baseline. They cover both core-input modes, multiple core sizes, thickness and diameter variations, unit conversion, formula and display rounding, a near-core boundary, validation paths, and reset defaults.
- Generality: The calculation is not limited to the default `9.7 cm` outer core with `1.0 cm` wall. Operators may enter other positive core outer and wall dimensions or a direct positive inner diameter, subject to geometry validation.
- Verification: Six positive live cases matched the current source formula and rounding with zero mismatches and no browser console errors.
- Presentation correction: The explanatory-line raw floating-point artifact is excluded under D-035; every displayed inner diameter uses authoritative two-decimal display rounding.
- Boundary: Approval does not authorize changes to the geometry formula, unit conversion, validation conditions, or result rounding.

## D-037 — Corona & UV speed input is explicit and bounded

- Date: 2026-11-11
- Status: approved
- Decision: Corona & UV speed must be entered explicitly from `0` through `40 m/min`, inclusive, in `0.5 m/min` increments.
- Stopped-web case: An explicit value of `0` remains valid and produces the established stopped-web outputs and warning.
- Rejection boundary: Blank, negative, above-maximum, non-numeric, and off-step values must not produce calculation results.
- Observed mismatch: The deployed calculator advertises `min=0`, `max=40`, and `step=0.5` but still calculates typed negative, above-maximum, and off-step values, and interprets blank as `0`. Those acceptance paths are excluded from migration behavior.
- Calculation boundary: This decision changes input validation only. It does not alter any substrate reference, coating modifier, speed scaling, UV setting, heat cap, dyne rule, corona recommendation, rounding rule, warning, or valid-input result.

## D-038 — Initial Corona & UV Calculator regression baseline

- Date: 2026-11-11
- Status: approved
- Decision: The complete configured Corona & UV characterization in `PRINTLAB-CALCULATOR-INVENTORY.md` is the initial regression baseline. It covers all 99 substrate/coating/surface combinations at `15 m/min`, all 132 substrate/coating combinations at speeds `0`, `0.5`, `15`, and `40 m/min`, and representative cases U-01 through U-06.
- Verification: Every displayed result in the 99-case matrix matched the current source-backed UV and corona rules. The 132-case boundary matrix had zero target-value mismatches and zero configured-output failures. No browser console warnings or errors were observed.
- Preserved behavior: The baseline includes substrate references, coating modifiers, speed scaling, upward rounding, gradient steps and thermal caps, UV minimum and maximum limits, heat and curl warnings, recommended maximum speed, dyne targets, corona recommendations, confidence, notes, and surface warnings.
- Validation correction: Blank, negative, above-maximum, non-numeric, and off-step speeds are excluded under D-037. Explicit `0` remains the valid stopped-web case.
- Boundary: Approval does not authorize changes to any valid-input UV or corona calculation, configured reference, limit, warning, recommendation, or rounding rule.

## D-039 — Die Cut Designer is the approved module name

- Date: 2026-11-11
- Status: approved
- Decision: The user-facing PrintLab Suite module is named **Die Cut Designer**, not Die Cut Calculator.
- Source boundary: Existing implementation identifiers such as `DieCutCalculator`, source paths, component names, and historical code references may remain unchanged where they identify legacy code.
- Functional boundary: This terminology decision does not change the module's established design, validation, visualization, persistence, export, calculation, or production behavior.

## D-040 — Current Die Cut Designer behavior is the migration baseline

- Date: 2026-11-13
- Status: approved
- Decision: The current Die Cut Designer is working correctly as it is and its characterized behavior at PrintLab-App commit `3d4ca9bf7181d08f15926e3b471812799d481cbc` is the authoritative migration baseline.
- Preserved behavior: This includes the current distinction between Simple and Advanced modes, Simple-mode purchase readiness, invalid-geometry blocking and displayed messages, integer normalization of fractional layout counts, fixed 10 mm plate margins, configured machine limits, calculations, validation, visualization, local persistence, library actions, purchase states, and export behavior.
- Regression baseline: Representative cases DD-01 through DD-08 and the characterized library, persistence, purchase, and phone workflows in `PRINTLAB-CALCULATOR-INVENTORY.md` form the initial regression baseline.
- Boundary: Migration must reproduce the existing behavior without functional correction, formula change, refactoring, optimization, or redesign unless the project owner later approves a separate change.

## D-041 — Media stock keeps whole-roll counts and adds standard roll length

- Date: 2026-11-13
- Status: approved for whole-roll counting; the per-media fixed-length assumption is superseded by D-042
- Decision: PrintLab Suite preserves Papirlager's current whole-item media count and adds the full-roll length in metres for each media/substrate type.
- Stock meaning: Rolls represented in available stock are normally full rolls. The quantity remains the number of full rolls available.
- Derived total: Available metres for a media/substrate type are calculated as current full-roll count multiplied by that type's configured full-roll length in metres.
- Boundary: This does not introduce individual roll identities or partial-roll remaining-length tracking. Picking a roll continues to remove one whole roll from available stock.
- Scope: The metre field and derived metre total apply to media/substrates, not to reusable dies or coatings/adhesives unless separately approved.

## D-042 — Full-roll length is specified per media purchase order

- Date: 2026-11-13
- Status: approved
- Decision: Metres per roll are specified by the project owner when purchasing media, rather than being a permanently fixed value on the media/substrate type.
- Purchase example: An order for `12 × 4,000 m PP White` requests twelve full rolls containing 4,000 metres each, and the manufacturer normally supplies the requested configuration.
- Stock model: Received full rolls retain the metres-per-roll value from their purchase order or receipt group. A special order may therefore use a different full-roll length for the same substrate.
- Derived total: Available metres for a substrate are the sum of full-roll count multiplied by metres per roll across its received purchase groups.
- Boundary: This still does not require a unique identity or remaining-length balance for each individual roll.

## D-043 — Different full-roll lengths may coexist for one substrate

- Date: 2026-11-13
- Status: approved
- Decision: Full rolls from multiple purchase or receipt groups with different metres-per-roll values may remain in stock simultaneously for the same media/substrate.
- Grouped stock: Suite must preserve the available whole-roll count and metres per roll for each group rather than merging unlike roll lengths into one count.
- Combined totals: The substrate summary shows total full rolls and total available metres summed across all groups.
- Example: `2 × 4,000 m` plus `12 × 3,000 m` for the same substrate is displayed as two groups and combined as 14 full rolls and 44,000 available metres.
- Transaction boundary: A pick or adjustment must identify the length group whose count changes. The operator-selection or automatic-picking rule remains a separate decision.

## D-044 — Media picking selects the actual full-roll length group

- Date: 2026-11-13
- Status: approved
- Decision: A media pick reduces the stock group matching the full-roll length physically taken by the operator.
- Single group: When only one full-roll length is available for the substrate, Suite uses that group without asking for an additional choice.
- Multiple groups: When multiple full-roll lengths are available, the scanner or pick workflow requires the operator to select the actual length taken before confirming the movement.
- Stock effect: One whole roll is removed from the selected length group and both the substrate's total roll count and total available metres are recalculated.
- History: The movement record retains the substrate, selected metres per roll, one-roll quantity, metre change, before/after group count, and timestamp.

## D-045 — Media receipt confirms actual delivery before adding stock

- Date: 2026-11-13
- Status: approved
- Decision: A media purchase order does not increase available stock until an operator confirms the physical delivery.
- Confirmation: The receiving workflow shows the ordered substrate, roll quantity, and metres per roll and requires confirmation of the actual quantity and actual metres per roll received.
- Matching delivery: When ordered and actual values match, the confirmed full rolls are added to the corresponding stock group.
- Difference handling: When quantity or roll length differs, Suite adds only the confirmed actual delivery and records the ordered values, actual values, and variance rather than silently rewriting the order.
- Example: For an order of `12 × 4,000 m`, receipt of 11 rolls adds `11 × 4,000 m` and records a one-roll shortage; a changed roll length creates or updates the matching actual-length group.
- History: The receipt movement retains the substrate, actual roll quantity, actual metres per roll, metre increase, before/after group count, timestamp, and the associated order context where available.

## D-046 — Media low-stock warnings use editable roll-count thresholds

- Date: 2026-11-13
- Status: approved
- Decision: Media low-stock status is determined by the number of available full rolls, not by total available metres.
- Threshold: Each media/substrate type has an editable low-stock roll count controlled by the project owner.
- Trigger: The warning appears when the combined available full-roll count for the substrate reaches or falls below its configured low-stock count.
- Reason: Consumption differs by substrate, so the project owner sets the reorder point appropriate to each type.
- Metre boundary: Total available metres remain visible for information and planning but do not trigger low-stock status.
- Other categories: Dies and coatings/adhesives continue to use their existing item-count minimums unless separately changed.

## D-047 — Initial media purchasing remains external with Suite order tracking

- Date: 2026-11-13
- Status: approved
- Decision: PrintLab Suite alerts the project owner when media reaches its low-stock count, but it does not create or send a supplier purchase order in the initial version.
- External action: The project owner places the real order through the existing external supplier process.
- Suite action: After ordering, the project owner records the pending order in Suite so quantity, roll length, and expected delivery can be tracked through receipt.
- Current-workflow boundary: Papirlager's present `Bestilt` action records only an expected delivery date. The improved order-record fields and interface remain subject to separate approval.
- Automation boundary: No supplier email, message, portal submission, or other representational communication is sent automatically.

## D-048 — Pending media orders capture quantity, length, dates, and references

- Date: 2026-11-13
- Status: approved
- Decision: Papirlager's current expected-delivery-date-only prompt is replaced in Suite by a structured `Register order` record after the project owner places the supplier order externally.
- Required fields: Substrate is prefilled; number of rolls, metres per roll, and expected delivery date are required; order date defaults to the current date and remains editable.
- Optional fields: Supplier, supplier order/reference number, and notes or special-order details.
- Derived value: Total ordered metres are displayed as number of rolls multiplied by metres per roll.
- Boundary: Saving the record marks the purchase as pending delivery but does not add the ordered rolls to available stock. Stock changes only through the confirmed receipt workflow under D-045.

## D-049 — Operational inventory notifications must be available by email

- Date: 2026-11-13
- Status: approved at capability level; event and delivery policy pending
- Decision: PrintLab Suite must send selected inventory notifications by email because the application will not remain open at all times.
- Recipient boundary: Notification recipients, event triggers, timing, repetition, acknowledgement, and escalation rules require separate approval.
- Architecture boundary: Email provider, sender identity, domain configuration, credentials, delivery monitoring, retry handling, and unsubscribe or administrative controls are deferred to architecture review.
- Security boundary: Credentials and provider secrets must not be stored in Git or exposed to ordinary users.

## D-050 — Initial inventory email event and recipient policy

- Date: 2026-11-13
- Status: approved
- Low-stock event: Send an email immediately when a substrate first reaches or falls below its configured low-stock roll count.
- Suppression: Do not repeat the low-stock email while an active pending order exists for that substrate.
- Delivery reminder: Send a reminder on the expected delivery date.
- Overdue digest: Include unresolved overdue deliveries in one daily email summary until they are received or cancelled.
- Receipt variance: Send an immediate email when actual roll quantity or metres per roll differs from the pending order.
- Normal receipt: Do not email when the delivery matches the order and is received successfully.
- Recipients: Inventory notification recipients must be configurable from the initial release, without a code change or redeployment.
- Permission boundary: Recipient configuration is a protected system-configuration action, initially held by the project owner, and changes must be audited.

## D-051 — Inventory email subscriptions are configurable per recipient and event

- Date: 2026-11-13
- Status: approved
- Decision: Initial notification settings support multiple recipient email addresses with independent event subscriptions for each recipient.
- Event choices: Low-stock alerts, expected-delivery reminders, overdue-delivery summaries, and receipt-variance alerts can each be enabled or disabled per recipient.
- Initial boundary: Recipient routing is not configured separately for individual substrates or inventory categories in the initial version.
- Permission and audit: Adding, editing, removing, enabling, or disabling a recipient or event subscription is a protected system-configuration action and must be audited.

## D-052 — Pending media order lifecycle and actions

- Date: 2026-11-13
- Status: approved
- Awaiting delivery: The order is recorded and no rolls have been received.
- Partially received: Some ordered rolls are confirmed into stock and the remaining quantity stays open.
- Received: The full ordered quantity has been received, or all accepted receipt groups complete the order.
- Overdue: The expected delivery date has passed while a quantity remains open; this is a derived state and drives the approved overdue summary.
- Cancelled: The order will not arrive. Cancellation requires a reason and retains the record.
- Close remainder: An authorized user can close an outstanding partial-delivery balance as `will not be delivered`; a reason is required and the received quantity remains in stock.
- Actions: Authorized users can edit order details, change the expected delivery date, receive a full or partial delivery, cancel the order, or close an undelivered remainder.
- Audit boundary: Edits, date changes, receipts, cancellations, and remainder closure retain who, when, before/after values, and any required reason.

## D-053 — Die cuts are separate from substrate inventory and migrate in stages

- Date: 2026-11-13
- Status: approved
- Module separation: Material Inventory contains substrates and coatings/adhesives. Die cuts do not appear as material products.
- Die ownership: Die cuts, physical quantities, dimensions, WINK numbers, technical compatibility, geometry, supplier specifications, and related files belong to the Die Cut Designer / Die Library.
- Workflow separation: Receiving or picking substrate does not change the die library; adding, adjusting, damaging, maintaining, or retiring a die does not change material inventory.
- Migration sequence: Copy and reconcile Papirlager die records into Suite while Papirlager remains unchanged and authoritative; compare the Suite records with Papirlager and physical stock; require project-owner approval before Suite becomes authoritative.
- Retirement boundary: Users stop operating Papirlager's die section only through a later separately approved migration step after reconciliation and rollback readiness; Suite does not edit or disconnect it.
- No dual authority: Suite and Papirlager must not remain permanent independent sources of truth for the same die records.

## D-054 — Identical physical dies use one usable-quantity record

- Date: 2026-11-13
- Status: approved
- Decision: Each die design/type has one Die Cut Designer / Die Library record with a whole-number quantity of usable physical dies; individual dies do not receive separate asset records in the initial scope.
- Quantity meaning: When quantity is two or more, one is the working die and the additional dies are new spares. A quantity of one is normal for dies used infrequently enough that replacement can be purchased when needed.
- Damage handling: A damaged die is discarded immediately and removed from the usable quantity. It is not retained in damaged stock and does not enter a repair or maintenance workflow.
- Audit: The discard adjustment requires a reason and retains actor, timestamp, before/after quantity, and the die record affected.
- Scope boundary: Individual die IDs, per-die QR codes, per-die location, condition, availability, and maintenance history are excluded initially. Shared technical design, WINK, supplier, compatibility, geometry, file, and quantity information remain on the die record.

## D-055 — Each die has an editable usable-quantity reorder trigger

- Date: 2026-11-13
- Status: approved
- Decision: Each die design/type has an independently editable low-stock trigger expressed as usable physical die quantity.
- Trigger: Low-stock status begins when usable quantity reaches or falls below the configured trigger.
- Frequent-use example: A frequently used die with quantity two and trigger one sends a warning after one damaged die is discarded and quantity becomes one.
- Infrequent-use example: An infrequently used die with quantity one and trigger zero sends a warning only after the die is discarded and quantity becomes zero.
- Notification: Die low-stock status appears in the persistent in-app notification surfaces and uses the approved configurable email recipient/event policy.
- Permission and audit: Changing a die's trigger is a protected configuration action and must be audited.

## D-056 — Lak & Lim stock uses full-container counts plus kilograms per container

- Date: 2026-11-13
- Status: approved
- Decision: Each coating or adhesive product records the number of full containers and kilograms per full container.
- Derived total: Total available kilograms equal full-container count multiplied by kilograms per container.
- Low-stock rule: Each product has an editable low-stock trigger expressed as full-container count; the warning appears at or below that count. Total kilograms remain informational for the warning.
- Example: 15 full containers at 5 kg each display 75 kg total available with a low-stock trigger of 12 containers.
- Scope boundary: Partial contents remaining inside an opened container are not tracked initially.
- Notifications: Lak & Lim low-stock status uses the persistent in-app and configurable email notification policy.

## D-057 — Each Lak & Lim product has one fixed container size

- Date: 2026-11-13
- Status: approved
- Decision: A coating or adhesive product has one fixed kilograms-per-container value; the same product is not stocked simultaneously in different container sizes.
- Data model: Kilograms per container belong to the shared product record, and all full containers in that product's available count use that value.
- Calculation: Total available kilograms remain full-container count multiplied by the product's fixed kilograms per container.
- Boundary: Lak & Lim does not require package-size stock groups like the approved multiple-length media-roll groups.

## D-058 — Substrates and Lak & Lim keep separate receive and pick QR codes

- Date: 2026-11-13
- Status: approved
- Decision: Each substrate and Lak & Lim product may use separate product-level QR codes for receiving and picking, preserving the current Papirlager action separation.
- Substrate receive: Scanning the receive code selects the pending order or roll-length group and requires confirmation of the number of full rolls and actual metres per roll before stock changes.
- Substrate pick: Scanning the pick code removes one full roll after confirmation; when multiple length groups exist, the operator must select the actual length taken.
- Lak & Lim receive: Scanning the receive code requires the number of full containers; total kilograms derive from the product's fixed kg-per-container value.
- Lak & Lim pick: Scanning the pick code removes one full container after confirmation.
- Confirmation: The interface shows the exact product, action, quantity, roll length or container weight, and resulting stock change before committing the movement.
- Die boundary: Die cuts do not use these material receive/pick QR codes.
- History: Confirmed QR movements retain category, product, action, group or package value, quantity, before/after count, derived metre or kilogram change, actor/session context, and timestamp.

## D-059 — Suite includes an embedded material QR generator and replacement lifecycle

- Date: 2026-11-13
- Status: approved
- Embedded generation: Authorized users generate a product's Receive and Pick QR pair from its Material Inventory page without using an external generator.
- Stable identity: QR values reference stable internal product and action identifiers rather than the editable product name, so renaming does not invalidate a code.
- Label distinction: Receive is clearly green and labelled `MODTAG / RECEIVE`; Pick is clearly red and labelled `PLUK / PICK`. Labels include readable product name and category.
- Verification: The generator provides preview and test-scan behavior before printing or download.
- Output: Existing codes can be downloaded as PNG or printed/exported as a formatted PDF label sheet.
- Reprint: Reprinting or downloading an existing code does not replace or invalidate it.
- Replacement: A protected `Replace QR codes` action creates a new pair, invalidates the old pair, and records actor, timestamp, product, and replaced identifiers in the audit history.
- Scan safety: A valid QR code opens the approved receive/pick confirmation workflow and never changes stock immediately upon detection.

## D-060 — Manual material stock corrections are protected append-only movements

- Date: 2026-11-13
- Status: approved
- Decision: Material Inventory provides a `Correct stock` action for discrepancies that cannot be represented as a normal Receive or Pick movement.
- Target: The correction identifies the exact substrate length group or Lak & Lim product and shows current and corrected quantities plus the metre or kilogram effect before confirmation.
- Reasons: A reason is required from `Physical count correction`, `Missed scan`, `Damaged/discarded`, `Incorrect receipt`, or `Other`; `Other` requires a note.
- Validation: A correction cannot produce negative stock.
- History: Saving creates a new correction movement with before/after quantity, derived metre/kg effect, reason, note where required, timestamp, and actor/session context. Original movement records are not edited or deleted.
- Permission: `Inventory correction` is a separately assignable protected permission, held only by the project owner initially.
- Operational boundary: Normal confirmed Receive and Pick QR movements do not require Inventory correction permission.

## D-061 — Inventory movement history is append-only, paginated, and archivable

- Date: 2026-11-13
- Status: approved
- Clear-history removal: Suite does not provide Papirlager's destructive `Clear history` action and does not allow individual movement records to be edited or deleted through the application.
- Storage boundary: Movement history is stored in the approved server-side application database, not in browser local storage or separately on each device. The final database platform remains an architecture decision.
- Access: History is paginated and searchable/filterable by date, product, category, movement type, and reason; authorized users can export CSV without loading the complete history into the browser.
- Data size: History rows contain structured movement metadata and do not embed images or other large files.
- Protection: Movement history is included in the approved automated backup plan.
- Growth handling: Database size is monitored. Older history may later move to an automated archive while remaining searchable or exportable; archiving must not silently destroy records.
- Deferred policy: Exact live retention duration, archive threshold/location, database indexes, backup schedule, and restoration procedure are decided during architecture and operating-policy review.

## D-062 — Operational users may view movement history; export is protected

- Date: 2026-11-13
- Status: approved
- View access: Ordinary operational users may view, search, and filter inventory movement history so they can investigate stock changes and scanning mistakes without administrator assistance.
- Export access: CSV download requires a separately assignable protected `Inventory history export` permission, held only by the project owner initially.
- Audit separation: Inventory movement history and its export permission are distinct from protected security/audit-log access approved earlier.
- Shared-access boundary: Where ordinary onsite access uses the approved shared/general identity, movement views and records may identify the general workstation/session rather than an individual employee.
- Export audit: Every inventory-history export records requester identity, timestamp, filters/date range, and export format in the security audit log.

## D-063 — Each material product has one fixed storage location

- Date: 2026-11-13
- Status: approved
- Decision: Each substrate and Lak & Lim product has one fixed physical storage-location field.
- Substrate grouping: All roll-length groups for the same substrate share the product's fixed location.
- Lak & Lim grouping: All full containers for the same coating or adhesive share the product's fixed location.
- Scope boundary: Per-roll, per-container, and simultaneous multi-location inventory allocations are excluded initially.
- Visibility: The location is shown in product details and relevant receive, pick, and scan confirmation views.
- Administration: Authorized product administration can change the fixed location; changes are audited.

## D-064 — Each substrate product has one fixed width; new widths create new products

- Date: 2026-11-13
- Status: approved
- Decision: Each substrate product record has one defined width in millimetres.
- Future width: When the same substrate is required in another width, an authorized user creates a new substrate product rather than mixing widths in the existing product.
- Naming: Multiple substrate products may share the same display name when their widths differ; user interfaces identify them by name plus width.
- Separation: Each name/width product has its own stable internal ID, roll-length groups, full-roll counts, low-stock trigger, location, QR codes, pending orders, movement history, and active/inactive state.
- Boundary: Metres per roll remain purchase-order/receipt-group data under D-042 and are not fixed by the substrate-width product.

## D-065 — Evidence-based substrate master and receipt-group fields

- Date: 2026-11-13
- Status: approved
- Evidence boundary: The field model was reviewed against representative supplier roll and pallet labels. Customer, address, shipment, pallet, reel, and barcode values from the images are not copied into project records.
- Substrate master: Store display name, supplier/manufacturer, supplier product code, fixed width in millimetres, material family, appearance, thickness in micrometres or grammage in g/m² where applicable, treatment specification, core diameter in millimetres, fixed storage location, editable low-stock roll count, optional technical notes, and active/archived status.
- Conditional construction fields: For self-adhesive constructions, store applicable face-material, adhesive, and liner codes. Film substrates can instead use applicable thickness, appearance, and surface/treatment fields. Fields that do not apply are omitted rather than forced.
- Purchase/receipt group: Store rolls ordered and received, metres per roll, order and delivery dates, supplier order/reference number, optional supplier-provided best-before date, and ordered-versus-actual differences.
- Derived values: Total metres equal roll count multiplied by metres per roll. Total square metres equal substrate width in metres multiplied by total metres.
- Excluded fields: Do not store customer/delivery address, pallet number, individual reel number, supplier shipment barcode, pallet dimensions/weight, individual splice/joint information, or supplier label-print date in the initial inventory model.
- Individual-tracking boundary: Excluded shipment identifiers do not alter the approved no-individual-roll model.

## D-066 — Distinct supplier constructions remain separate substrate products

- Date: 2026-11-13
- Status: approved
- Decision: Substrates from different suppliers or with different supplier constructions remain separate product records even when they share the same friendly name and width.
- Identification: Interfaces distinguish products using friendly name plus supplier/manufacturer, width, and supplier product/construction code.
- Optional grouping: Separate products may share a common category or reporting group such as `PP White` for search, filtering, and aggregated reporting.
- Stock boundary: Stock counts/groups, technical specifications, QR codes, low-stock triggers, locations, pending orders, and movement history remain independent for each supplier construction and are never merged merely because the friendly name matches.
- Interchangeability boundary: Approval does not classify different supplier constructions as operationally interchangeable.

## D-067 — Planned jobs do not reserve full-roll inventory

- Date: 2026-11-13
- Status: approved
- Decision: Future or planned production jobs do not reserve, allocate, or reduce substrate stock before a physical pick occurs.
- Quantity meaning: Displayed full-roll quantity remains the actual physical full-roll count in storage.
- Stock change: A roll leaves available stock only when the operator confirms a Pick movement for the actual roll-length group taken.
- Scope boundary: Reserved quantity, allocated quantity, available-after-reservations, reservation expiry, and job-release workflows are excluded initially.
- Example: If five full rolls are physically stored and tomorrow's job expects to use two, Suite continues to show five until the two rolls are physically picked.

## D-068 — Picked substrate rolls do not return to warehouse stock

- Date: 2026-11-13
- Status: approved
- Decision: A confirmed substrate Pick permanently removes the full roll from available warehouse stock.
- Operational reason: Picked rolls remain in the print room to climatize and are not returned to the warehouse-stock count.
- Workflow boundary: Suite does not provide a `Return full roll` action for picked substrate and does not restore the count when a job changes or is cancelled.
- Tracking boundary: Whether the roll is later unused, opened, or partially consumed is outside the approved full-roll inventory model.
- History: The Pick movement retains the substrate product, roll-length group, one-roll/metre reduction, actor/session context, and timestamp.
- Deferred boundary: Separate visibility of rolls in the print room, without returning them to available stock, remains a separate requirement decision.

## D-069 — Pick history is sufficient for print-room climatization

- Date: 2026-11-13
- Status: approved
- Decision: Suite does not maintain a separate list, count, status, or timer for substrate rolls moved to the print room for climatization.
- Record boundary: The confirmed Pick movement in inventory history is the sole Suite record of the roll leaving warehouse stock for the print room.
- Excluded scope: Print-room stock balances, climatization start/end times, readiness status, job linkage, and completion actions are excluded initially.
- Stock boundary: Exclusion of a staging view does not change the approved final removal of the roll from available warehouse inventory at Pick confirmation.

## D-070 — Material Inventory includes a dedicated physical stock-count workflow

- Date: 2026-11-13
- Status: approved
- Decision: Suite provides a dedicated Stock count screen for substrates and Lak & Lim rather than requiring every discrepancy to be corrected separately.
- Count scope: Substrates are counted by product and roll-length group; Lak & Lim products are counted in full containers. Rolls already picked to the print room are excluded from warehouse counting.
- Workflow: The screen shows the expected count, accepts the physical count, calculates the difference, and presents all differences for review before confirmation.
- Movement effect: Products/groups with no difference create no movement. Each confirmed difference creates an append-only correction movement using the approved physical-count reason and includes expected, physical, difference, derived metre/kg effect, timestamp, and actor/session context.
- Validation: Physical counts must be non-negative whole numbers.
- Permission: Starting, editing, and confirming a stock-count session requires the protected `Inventory correction` permission, held by the project owner initially.
- History: The stock-count session retains its date, scope, counted values, differences, confirmer, and resulting correction-movement references.

## D-071 — Inventory uses central PrintLab Suite accounts and permissions

- Date: 2026-11-13
- Status: approved
- Decision: Material Inventory and Die Cut Designer / Die Library use the central PrintLab Suite identity, session, and permission system; Suite does not maintain a separate Papirlager-style inventory user list or login.
- Credential boundary: Existing Papirlager passwords and authentication credentials are not imported into Suite.
- Permission model: Inventory correction, Inventory history export, material-product administration, QR replacement, order administration, and notification-recipient configuration remain separately assignable protected permissions within the central Suite model.
- Initial ownership: The project owner holds the approved protected inventory permissions initially, consistent with the existing access baseline.
- Legacy boundary: Papirlager's existing user administration remains untouched while Papirlager operates and is retired only with the separately approved legacy cutover; it does not become a second Suite identity source.
- Audit: Named remote/protected actions use the central named account; approved unsigned onsite ordinary actions use general workstation/session context where applicable.

## D-072 — Material Inventory migrates through reconciled staged cutover

- Date: 2026-11-13
- Status: approved
- Test migration: Copy Papirlager product and stock data into a non-authoritative test migration and add approved Suite fields that Papirlager does not contain.
- Reconciliation: Compare migrated records with Papirlager and perform a physical Stock count. Papirlager remains unchanged and authoritative while differences are investigated and corrected in the migration data.
- Verified quantity: When Papirlager and physical stock differ, the project-owner-approved physical count becomes the Suite opening quantity and the reconciliation difference is retained.
- Cutover preparation: On a separately approved cutover date, stop new Papirlager stock movements, take a final export, reconcile it with physical stock and pending-order state, and validate counts/groups.
- Authority approval: Suite becomes authoritative only after the project owner explicitly approves the final reconciled opening data.
- Rollback: The untouched Papirlager application remains available for an approved rollback period; any operational reactivation and offline data reconciliation require the approved rollback procedure.
- Retirement: Users stop operating Papirlager only through a later separate approval after rollback readiness and successful Suite operation are confirmed; Suite does not edit, disable, or disconnect it.
- Current boundary: This decision defines the future migration sequence and does not authorize changing, freezing, or writing to Papirlager now.

## D-073 — Papirlager movement history migrates as labelled read-only legacy data

- Date: 2026-11-16
- Status: approved
- Preferred migration: When a reliable structured export is technically available, import existing Papirlager movements into Suite as read-only records labelled `Legacy Papirlager history`.
- Preserved fields: Retain only fields actually present in the source, such as category, product, movement type, before/after quantity, movement amount, and timestamp.
- No invention: Do not infer or add missing roll lengths, kilograms, users, reasons, order links, or other Suite-era metadata.
- Stock boundary: Legacy movements do not recalculate or establish Suite opening stock; the owner-approved physical reconciliation under D-072 establishes opening quantities.
- Fallback: If a reliable structured import is unavailable, preserve a dated protected CSV archive rather than delaying migration or fabricating structured history.
- Immutability: Imported legacy records remain read-only and visibly distinguishable from native Suite movements.

## D-074 — Tested Suite QR labels replace active Papirlager labels at cutover

- Date: 2026-11-16
- Status: approved
- Preparation: Generate the new Suite Receive/Pick QR pair for every substrate and Lak & Lim product before the approved cutover.
- Verification: Print and test-scan each new pair against the correct migrated product and action before activation.
- Cutover: Replace the active physical Papirlager QR labels with the tested Suite-generated labels when Suite becomes authoritative.
- Single active system: Suite does not accept the old Papirlager QR values and both physical label sets are not left active simultaneously.
- Rollback protection: Preserve old Papirlager QR mappings and printable label artifacts in the protected rollback archive so they can be restored only if the approved rollback procedure reactivates Papirlager.
- Current boundary: This future transition does not authorize generating, replacing, removing, or invalidating any operational Papirlager QR label now.

## D-075 — Initial Papirlager and Material Inventory functional baseline is approved

- Date: 2026-11-16
- Status: approved
- Decision: The project owner approves the consolidated initial Papirlager / Material Inventory functional requirements represented by D-041 through D-074 and the corresponding requirements and workflow inventory.
- Scope: The baseline covers substrate and Lak & Lim product/stock rules, die-quantity separation, purchasing and receiving, low-stock notifications, QR receive/pick workflows, corrections, stock counts, history, permissions, staged migration, legacy-history handling, rollback boundaries, and QR-label cutover.
- Architecture boundary: The approval does not select the production database, hosting, email provider, QR encoding, scanner/camera implementation, offline behavior, backup/restore procedures, offline export/import packaging, manual operational freeze/handover mechanics, rollback duration, or legacy-use retirement procedure.
- Legacy boundary: Papirlager remains unchanged and authoritative. No data migration, freeze, write, label replacement, cutover, retirement, deployment, or operational-system change is authorized by this baseline approval.
- Change control: Later functional changes require a new approved decision and must not silently rewrite this baseline.

## D-076 — Dashboard is an action-first operational overview

- Date: 2026-11-16
- Status: approved
- Decision: The dashboard primarily shows current operational items that require attention and provides direct actions to resolve or inspect them.
- Initial examples: Low-stock materials, deliveries due today, overdue orders, die reorder warnings, and receipt variances are appropriate dashboard attention items when their underlying approved workflows produce them.
- Secondary information: General totals and descriptive statistics, such as total stock items or registered dies, may appear below the attention area but do not take priority over actionable work.
- Prototype boundary: The current prototype's cards, values, labels, ordering, and quick-calculation panel remain illustrative and are not approved dashboard requirements unless separately confirmed.

## D-077 — Low stock with an active order stays visible at reduced urgency

- Date: 2026-11-16
- Status: approved
- Decision: A low-stock material with an active pending order remains visible on the dashboard instead of disappearing.
- Presentation: Show the remaining physical stock, ordered quantity, expected delivery date, and an `Order in progress` state with a direct link to the order.
- Urgency: Suppress duplicate purchase pressure and present the item at reduced urgency while the order is active and not overdue.
- Escalation: When the expected date passes with quantity still open, the item returns to high urgency as an overdue order.
- Stock boundary: Ordered quantity is never included in available physical stock before confirmed receipt.

## D-078 — Dashboard attention items use three operational priority levels

- Date: 2026-11-16
- Status: approved
- Urgent: Zero stock, low stock without an active order, overdue deliveries, and zero usable dies appear first.
- Needs attention: Deliveries due today, receipt variances, and dies at their reorder trigger while still usable appear next.
- Being handled: Low-stock materials with active non-overdue orders appear after unresolved attention items.
- Ordering: Within each level, show the most overdue item first where lateness applies, then the oldest unresolved item.
- Accessibility: Priority is always communicated with text and an icon as well as colour.

## D-079 — Operational dashboard visibility is broad; actions remain permission-controlled

- Date: 2026-11-16
- Status: approved
- Visibility: Ordinary PrintLab Suite users may see operational dashboard attention items and open the relevant operational record.
- Action control: Dashboard actions use the same approved permissions as their destination workflows. Seeing an item does not grant order administration, correction, export, settings, or other protected authority.
- Adaptation: When the user lacks an action permission, provide an appropriate view-only route instead of exposing or enabling the protected action.
- Shared-screen boundary: Dashboard attention cards do not expose protected email-recipient settings, supplier notes, audit exports, account details, or other administrative information on ordinary shared onsite sessions.
- Security boundary: Existing protected-workflow authentication and audit requirements still apply when an authorized user follows a dashboard action.

## D-080 — Dashboard refreshes operational data automatically and exposes staleness

- Date: 2026-11-16
- Status: approved
- Initial load: Fetch current dashboard data whenever the dashboard opens.
- Event refresh: Refresh after relevant Suite stock, order, die, or variance actions and when the user returns to the app or browser tab.
- Visible interval: While the dashboard is visible, automatically check for current data every 60 seconds.
- Manual control: Provide a manual `Refresh` action and display the last successful update time.
- Failure behavior: If refresh fails, retain the last successfully loaded data but clearly mark it as potentially outdated; never present failed-refresh data as current.
- Closed-app boundary: Email notifications cover approved off-app inventory events; the dashboard does not need to run while the app is closed.
- Architecture boundary: The specific polling, event, caching, synchronization, and retry implementation remains an architecture decision as long as this observable behavior is preserved.

## D-081 — Dashboard uses workflow shortcuts instead of an embedded quick calculator

- Date: 2026-11-16
- Status: approved
- Decision: Remove the prototype's partial `Quick calculation` form from the production dashboard and do not recreate production formulas in a simplified dashboard widget.
- Reason: Calculations must run inside their complete approved modules with the established inputs, validation, warnings, behavior, and outputs.
- Shortcuts: Replace the form with direct routes such as `Open calculators`, `Scan material`, `Receive delivery`, `Open Material Inventory`, and `Open Die Cut Designer`.
- Context: Shortcut visibility and prominence adapt to the user's permission and device; for example, material scanning may be more prominent on a phone.
- Permission boundary: A shortcut never bypasses the authentication or permission rules of its destination workflow.

## D-082 — Dashboard includes a limited operational recent-activity section

- Date: 2026-11-16
- Status: approved
- Scope: Below the primary attention area and workflow shortcuts, show at most the five latest operational events relevant to the user's view permission.
- Included events: Material receive/pick, order registration or state change, stock correction or physical-count difference, and die quantity change or discard.
- Attribution: Show the recorded actor and time. An unsigned onsite action is attributed to its shared workstation/session context and is never presented as a named person's action.
- Exclusions: Do not mix security-audit, account, credential, permission, or other protected administrative events into operational recent activity.
- History route: Provide `View full history` links to the appropriate permission-controlled history rather than expanding the dashboard into a complete audit log.

## D-083 — Dashboard summary counters represent actionable priority groups

- Date: 2026-11-16
- Status: approved
- Counters: The primary dashboard summary shows exactly `Urgent`, `Needs attention`, and `Being handled` counts.
- Consistency: Each count equals the number of items currently visible in its corresponding attention group under the user's visibility rules.
- Interaction: Selecting a counter filters or focuses the action list to those exact items.
- General totals: Remove total stock-item and registered-die counts from the main dashboard. Contextual totals may remain inside Material Inventory and Die Library.
- No decoration: Do not add dashboard metrics that lack a defined operational meaning and destination.

## D-084 — Dashboard attention resolves only through source workflows

- Date: 2026-11-16
- Status: approved
- Decision: Dashboard attention items cannot be manually dismissed or snoozed from the dashboard.
- Resolution: An item disappears or changes priority only when its underlying operational state changes through the approved source workflow.
- Examples: Receipt above threshold resolves low stock; receiving, cancellation, or remainder closure resolves an overdue order; increasing die quantity or an authorized trigger change resolves a die warning.
- Receipt variance: An authorized user resolves a variance by opening the ordered-versus-actual details and marking them reviewed, with an optional note.
- Audit: Receipt-variance review records the reviewer, timestamp, variance reference, and optional note. The dashboard action retains order-administration permission and does not alter the confirmed physical receipt.

## D-085 — Mobile dashboard preserves full operational capability

- Date: 2026-11-16
- Status: approved
- Parity: Phone and desktop dashboards expose the same applicable information, alerts, permissions, and actions; no operational warning or action is desktop-only.
- Phone order: Present priority counters, attention cards, large workflow shortcuts, Being handled items, then recent activity in a single-column flow.
- Mobile emphasis: Make `Scan material` prominent on supported phones and expose each card's primary applicable action without requiring a hidden menu.
- Usability: Use large touch targets and allow secondary card details to expand without hiding the primary state or action.
- Desktop adaptation: The same content may use multiple columns and wider layouts while preserving meaning and priority order.

## D-086 — Initial dashboard layout is consistent and not user-customizable

- Date: 2026-11-16
- Status: approved
- Decision: The initial dashboard has one consistent priority structure, terminology, and content order across users and devices.
- No customization: Users cannot hide, rearrange, add, or create dashboard cards or widgets in the initial release.
- Adaptation: The dashboard may adapt available actions and protected detail to the current user's permissions and adapt layout/prominence to the device without changing the shared information hierarchy.
- Shared-use reason: Consistency supports shared workstations, common training, and unambiguous instructions between users.
- Future boundary: Personalization may be considered later only through a separately approved requirement that preserves mandatory operational attention.

## D-087 — Dashboard has an explicit verified all-clear state

- Date: 2026-11-16
- Status: approved
- Clear state: When current successfully refreshed data contains no attention items, show `No items require attention`, the last successful update time, and zero in all three priority counters.
- Remaining content: Keep workflow shortcuts and recent operational activity available in the all-clear state.
- No filler: Do not replace empty attention space with invented productivity measures, decorative totals, or empty warning panels.
- Stale boundary: If current data cannot be confirmed because refresh failed, show the approved stale-data warning and never claim an all-clear state from potentially outdated information.

## D-088 — Dashboard operational dates use Europe/Copenhagen time

- Date: 2026-11-16
- Status: approved
- Decision: Dashboard due-today, overdue, age, and operational activity displays use the company's `Europe/Copenhagen` timezone for onsite and remote users.
- Consistency: Device-local timezone does not change the operational day boundary or cause users to see different order states.
- Date-only orders: An expected delivery is `Due today` for its full Copenhagen calendar date and becomes `Overdue` after that date ends with quantity still open.
- Presentation: Use concise relative labels such as `Due today` and `Overdue by 2 days`, with the full date available in the item/detail view.
- Activity: Exact dashboard activity timestamps are presented in Copenhagen time; database storage and conversion implementation remain architecture decisions.

## D-089 — Initial dashboard functional baseline is approved

- Date: 2026-11-16
- Status: approved
- Decision: The project owner approves the consolidated initial dashboard functional requirements represented by D-076 through D-088 and the corresponding requirements record.
- Scope: The baseline covers operational attention items, priority and sorting, permissions, refresh/staleness, workflow shortcuts, recent activity, summary counters, source-based resolution, phone/desktop behavior, consistency, all-clear behavior, and operational timezone.
- Prototype boundary: Prototype dashboard values, decorative totals, and the partial quick calculator remain illustrative or excluded as recorded; they are not restored by this approval.
- Architecture boundary: This approval does not select data-query, event, polling, caching, backend, database, or deployment implementation.
- Change control: Later functional changes require a new approved decision and must not silently rewrite this baseline.

## D-090 — PrintLab Suite has no runtime connection to either legacy application

- Date: 2026-11-16
- Status: approved
- Independence: PrintLab Suite is a technically independent application and never connects to the existing PrintLab app or Papirlager at runtime.
- Prohibited connections: No shared API, database, authentication, session, file storage, service dependency, automatic synchronization, direct read, or direct write is permitted between Suite and either legacy application.
- Source reference: The project may inspect legacy source code and copy useful code or behavior into the separate Suite codebase. Reused code must be isolated, reviewed, and validated inside Suite.
- Improvement boundary: Suite may improve copied workflows, interfaces, validation, and usability only according to approved decisions. Proven production calculations remain unchanged unless the project owner explicitly approves a specific difference.
- Legacy protection: The existing PrintLab app and Papirlager are never edited by this project and do not depend on Suite.
- Offline migration: Owner-provided exports or files may be used as controlled one-time offline migration and reconciliation inputs. Importing such a file into Suite is not a live connection and does not authorize Suite to access the legacy system.
- Cutover meaning: A future cutover is an approved operational change in which users begin using Suite for the migrated workflow; it is not a software connection, synchronization, or edit to the legacy application.
- Governing boundary: This decision supersedes earlier wording that could be read as proposing live integration, two-way synchronization, shared authority, or direct technical access.

## D-091 — PrintLab Suite solely owns all data inside its boundary

- Date: 2026-11-16
- Status: approved
- Decision: PrintLab Suite is the sole application authority for every record stored inside Suite, including accounts/permissions, inventory and movement history, orders and notifications, die records, dashboard state, and copied calculator/designer modules.
- Imported data: Once an owner-provided offline file is imported and approved into Suite, the resulting records are independent Suite records governed by Suite validation, permissions, audit, backup, and change rules.
- No lookup dependency: Suite never requires a shared legacy identifier lookup, database join, fallback request, runtime verification, or availability check against PrintLab or Papirlager.
- Legacy boundary: Suite ownership does not change, edit, claim ownership of, or impose requirements on records remaining inside either legacy application.
- External-service boundary: Approved infrastructure providers may store or process Suite-owned data under the later architecture, but they do not make a legacy application authoritative for Suite records.

## D-092 — Offline migration uses a guided protected preview-and-approve workflow

- Date: 2026-11-16
- Status: approved
- Initiation: An authorized project owner manually supplies/uploads each offline migration file; Suite never fetches one automatically from a legacy application.
- Validation: Validate file type, structure, required values, duplicates, and mappings before any authoritative data change. List invalid, duplicate, and unmapped rows without silently guessing or inventing values.
- Review area: Load the proposed import into an isolated non-authoritative test/review area and show a summary of records to create, skip, or flag.
- Reconciliation: Guide comparison with approved rules, the source export where applicable, and physical counts before final approval.
- Approval: Only the project owner initially may approve the final import into Suite-owned records.
- Evidence: Retain the original supplied file, validation result, mappings, exception decisions, approver/time, and final import summary in the protected migration record according to the later approved retention/security policy.
- Guided handoff: At migration time, provide the project owner with step-by-step guidance for obtaining the file, uploading it, mapping fields, resolving exceptions, reconciling physical counts, reviewing the summary, and approving or stopping the import. The process must not assume database or programming knowledge.
- Legacy boundary: The workflow operates only on the supplied offline file and Suite data; it never connects to or changes PrintLab or Papirlager.

## D-093 — Offline imports are rerunnable only before live Suite movements

- Date: 2026-11-16
- Status: approved
- Pre-approval: A test/review import may be cancelled and discarded without affecting authoritative Suite data.
- Pre-live correction: After owner approval but before any real operational movement uses the imported opening data, an incorrect opening import may be withdrawn and rerun. Retain both attempts and the reason in the protected migration record.
- Live boundary: Once a real Suite receive, pick, correction, count, order, or other dependent operational event has occurred, do not delete, overwrite, or silently rerun the authoritative opening import.
- Post-live correction: Correct later-discovered errors through the approved append-only stock-count/correction or applicable record-amendment workflow so the operational history remains truthful.
- Example: A transposed opening quantity can be reimported before launch; after stock movement begins, the difference is corrected and audited rather than rewriting the opening history.

## D-094 — Copied legacy code retains provenance and never auto-updates

- Date: 2026-11-16
- Status: approved
- Provenance: Every module copied or adapted from PrintLab or Papirlager records the legacy application, exact commit/revision or dated snapshot, original files/functions used, approved regression cases, deliberate Suite changes, and the decisions approving those changes.
- Independent evolution: After copying, the Suite module is maintained inside the independent Suite codebase and never automatically pulls, watches, or applies later legacy changes.
- Future comparison: A later legacy revision may be inspected manually, but no change enters Suite without explicit review, regression testing, documented differences, and approval where required.
- Calculation boundary: Proven production calculation behavior remains the approved baseline unless the project owner explicitly approves a particular difference.

## D-095 — PrintLab Suite code must be organized and explained for future developers

- Date: 2026-11-16
- Status: approved
- Decision: All production Suite code follows `docs/DEVELOPMENT-STANDARDS.md` so a future developer can locate responsibilities, understand business reasons, make safe adjustments, and add features without reverse-engineering an undocumented application.
- Organization: Structure code by clear application/domain responsibility with narrow documented interfaces; avoid unrelated dumping-ground modules and hidden cross-module dependencies.
- Explanation: Use descriptive names, explicit units, documented inputs/outputs/data ownership/permissions/failure behavior, decision references for important rules, and comments that explain non-obvious purpose and reasoning.
- Comment quality: Do not label every trivial syntax line. Redundant comments become stale; code should be self-explanatory while documentation/comments preserve business intent, constraints, exceptions, and safety boundaries.
- Verification: Each production behavior change includes proportionate tests, and migrated calculations/workflows retain approved characterization/regression evidence.
- Handoff: Maintain setup, architecture/module maps, data-contract/schema, migration, operating, and troubleshooting guidance as the chosen architecture and implementation develop.
- Review gate: A feature is not complete when its code works but its required documentation, provenance, decision links, tests, or handoff information are missing.

## D-096 — Legacy independence, offline migration, and developer-maintainability baseline is approved

- Date: 2026-11-16
- Status: approved
- Decision: The project owner approves D-090 through D-095 as the consolidated baseline for legacy independence, Suite data ownership, guided offline migration, import rollback, copied-code provenance, and future-developer maintainability.
- Legacy scope: Suite remains independent and never connects to, synchronizes with, depends on, or edits PrintLab or Papirlager; source inspection, isolated reuse, and owner-provided offline files remain allowed within the approved controls.
- Development scope: All later production implementation must follow `docs/DEVELOPMENT-STANDARDS.md` and preserve required provenance, explanations, decision links, tests, and handoff guidance.
- Architecture boundary: This baseline does not select the production technology stack, infrastructure providers, database, hosting, deployment, or detailed module architecture.
- Change control: A later exception or change requires an explicit approved decision and must not silently weaken the independence or maintainability boundaries.

## D-097 — First release target is the Operational Inventory MVP

- Date: 2026-11-16
- Status: approved
- Release target: The first usable PrintLab Suite release focuses on independent operational inventory rather than initially duplicating the already-working legacy calculator/designer applications.
- Included foundation: Suite-managed accounts, approved permissions/security/audit foundations, responsive bilingual application shell, and the approved developer-maintainability standard.
- Included workflows: Material Inventory for substrates and Lak & Lim; receiving, picking, order tracking, inventory email notifications, embedded QR labels, corrections, physical stock counts, movement history, action-first dashboard, and guided offline import/reconciliation.
- Deferred modules: Suite copies of the approved calculators and Die Cut Designer / Die Library are built and regression-tested in later releases; they remain part of the final Suite scope.
- Legacy boundary: Existing PrintLab and Papirlager applications remain untouched, independent, and unconnected throughout MVP development and rollout.
- Scope meaning: MVP defines implementation and release order; it does not cancel approved later functionality.

## D-098 — Operational Inventory MVP exposes only completed MVP modules

- Date: 2026-11-16
- Status: approved
- Excluded modules: The MVP does not include Suite calculator modules, Die Cut Designer, or Die Library.
- Dashboard consequence: The MVP dashboard does not show die warnings, die activity, calculator activity, or shortcuts to deferred modules.
- No placeholders: Do not expose disabled `Coming soon` modules, fake prototype data, simulated production actions, or navigation that implies unfinished functionality is available.
- No legacy handoff: Suite contains no link, button, automatic handoff, embedded view, or other route to the existing PrintLab or Papirlager applications.
- Initial navigation/data: Show only completed MVP modules and real Suite-owned/test data appropriate to the environment. The action dashboard covers substrate/Lak & Lim stock, orders, deliveries, receipt variances, and inventory activity.
- Later activation: Calculator and die navigation, shortcuts, dashboard items, and activity appear only after their Suite modules pass their approved regression/release gates.

## D-099 — Operational Inventory MVP has an evidence-based functional go-live gate

- Date: 2026-11-16
- Status: approved
- User/device coverage: Demonstrate included functionality for up to five users across approved shared Windows PCs, personal PCs, and phones, onsite and remotely.
- Identity/access: Verify approved accounts, permissions, MFA, sessions, protected actions, and audit behavior.
- Material workflows: Verify substrate and Lak & Lim create/edit/search/archive, confirmed receive/pick, thresholds, exact quantities/derived units, and non-negative stock.
- QR workflows: Verify generation, preview, printing, test scan, camera/manual scan path, exact confirmation, duplicate prevention, movement, reprint, and protected replacement.
- Orders/notifications: Verify the complete approved order lifecycle, partial receipt, due/overdue behavior, variances/review, configurable recipients/events, suppression, and email delivery.
- Dashboard: Verify approved priority/counters, permissions, actions, refresh, timestamp, stale state, all-clear state, activity, responsiveness, and Copenhagen date boundary.
- Control/history: Verify protected correction, physical counts, append-only movement history, filters, ordinary viewing, protected audited CSV export, and absence of clear/edit/delete behavior.
- Offline migration: Verify step-by-step guidance, upload, validation without guessing, preview, mapping, exception handling, reconciliation, approval, cancellation, retained evidence, and the approved rerun/rollback boundary.
- Concurrency: Test representative concurrent actions and prove they cannot create negative stock, duplicate movements, lost updates, or silent quantity corruption.
- UX/accessibility: Verify English/Danish content, approved responsive behavior, keyboard operation, readable text/icon status cues, and supported phone camera workflows.
- Recovery: Demonstrate approved backup and restoration before accepting real operational data.
- Owner acceptance: The project owner completes an end-to-end acceptance run and explicitly approves go-live; passing automated checks alone does not authorize production use.

## D-100 — Operational Inventory MVP has a practical quality and reliability gate

- Date: 2026-11-16
- Status: approved
- Blocking defects: Do not go live with a known defect that can cause incorrect/lost stock, duplicate movements, unauthorized protected action, missing required audit/history, failed backup restoration, credential/protected-data exposure, or a blocked core workflow on an approved device.
- Minor defects: A minor visual or convenience issue may remain only when documented with its impact and safe workaround and explicitly accepted by the project owner.
- Interaction target: Under a reasonable onsite or remote connection, common pages and confirmed actions should normally respond within three seconds; architecture testing must define representative conditions and report exceptions.
- Dashboard target: Operational changes appear within the approved 60-second visible refresh window or sooner through approved event refresh behavior.
- Email target: Immediate inventory email events should normally be handed to the configured email provider within five minutes.
- Provider failure: External-provider delay or failure must be visible, recorded, and safely retryable rather than silently discarded.
- Proportionate scope: These gates protect operational correctness and usability for the approved small-team MVP without adding unrelated high-assurance requirements.

## D-101 — Operational Inventory MVP scope and release-readiness baseline is approved

- Date: 2026-11-16
- Status: approved
- Decision: The project owner approves D-097 through D-100 as the consolidated Operational Inventory MVP scope, exclusions, functional go-live evidence, and quality/reliability baseline.
- Included release: Suite foundation plus the approved substrate/Lak & Lim inventory, order, email, QR, correction, count, history, dashboard, and guided offline-migration workflows.
- Deferred release: Calculator and Die Cut Designer / Die Library modules remain approved later work and do not appear in MVP until their own regression and release gates pass.
- Go-live boundary: Architecture selection, implementation completion, validation evidence, backup/restore demonstration, end-to-end owner acceptance, and separate explicit go-live approval are still required.
- Legacy boundary: This baseline introduces no link, dependency, synchronization, or change to PrintLab or Papirlager.

## D-102 — PrintLab Suite is a responsive browser-based web application

- Date: 2026-11-16
- Status: approved
- Application form: Build one web-based application used through supported desktop and mobile web browsers.
- Mobile: Provide a responsive mobile web interface with the same approved operational capabilities and permissions; do not require a separate native mobile application.
- Installation boundary: Installing the application as a Progressive Web App is not an MVP requirement or dependency. Optional browser-provided home-screen shortcuts may be supported naturally but are not a separate product surface.
- Windows: Shared and personal Windows PCs use the standard browser application; no packaged Windows desktop client is required.
- Camera: Supported phone browsers access QR scanning through the secure HTTPS web application with normal user camera permission.
- Architecture consequence: Select frontend and deployment technology that preserves one responsive web codebase without creating separate device-specific applications.

## D-103 — MVP supports limited offline Receive and Pick synchronization

- Date: 2026-11-16
- Status: approved
- Offline scope: The browser-based MVP may capture substrate and Lak & Lim Receive and Pick movements while temporarily offline.
- Online-only scope: Stock corrections, physical counts, offline imports, QR replacement, order administration, users/permissions, notification recipients, and system configuration require a live server connection.
- Local queue: Store each offline movement in browser-local structured storage with a unique operation/idempotency identifier, recorded actor/session/device context, product/action, quantity/group/package data, local time, and the last known server state/version required for validation.
- User truth: Clearly label locally accepted movements as `Pending sync`; do not present them as server-confirmed or include them in authoritative shared stock until synchronization succeeds.
- Synchronization: Attempt sync when connectivity returns while the app is available and provide `Sync now`. Background sync may be used where supported but cannot be the only path because browser support is inconsistent.
- Server validation: Process each queued movement once inside an atomic server transaction, enforce permissions and non-negative stock, and return `Synced`, `Rejected`, or `Needs review` with a clear reason.
- Conflict example: If two offline devices pick the final available roll, the server may accept the first synchronized valid movement and must reject or flag the later conflicting movement rather than produce negative stock.
- Pending protection: Never silently discard, duplicate, or overwrite a queued movement. Keep unresolved items visible until synchronized, explicitly cancelled where safe, or reviewed through an approved conflict workflow.
- Security/device boundary: Exact browser-storage encryption, session-expiry behavior, device clearing, queue retention, protected cancellation, and conflict-review permissions remain architecture/operating-policy decisions.

## D-104 — Frontend uses React, TypeScript, and Vite

- Date: 2026-11-16
- Status: approved
- Frontend stack: Build the responsive browser application with React, TypeScript, and Vite as a client-side web application.
- Rendering boundary: Server-side rendering is not required for this private operational MVP; do not introduce an application-specific persistent Node.js frontend server.
- Output: Produce ordinary static HTML, CSS, JavaScript, and related assets that can be hosted on conventional HTTPS static hosting, including a compatible Simply.com webhosting plan.
- Portability: Keep the frontend independent of its static hosting provider so the same build can later move to another host or company server.
- Offline foundation: Use browser service-worker/cache capabilities plus structured IndexedDB storage for the approved limited offline movement queue; installation as a PWA remains optional and unnecessary.
- Maintainability: Apply `DEVELOPMENT-STANDARDS.md`, explicit domain types/units, modular boundaries, and testable business interfaces from the start.
- Hosting distinction: Static frontend compatibility does not mean a conventional Simply.com webhotel can run the complete future backend; backend/database/auth hosting is selected separately.

## D-105 — Initial backend, database, and authentication platform is managed Supabase

- Date: 2026-11-16
- Status: approved
- Platform: Use a managed Supabase project initially for PostgreSQL, Suite authentication/sessions/TOTP MFA, protected file storage where required, and approved server-side/database functions.
- Data access: Use least-privilege grants and tested Row Level Security for exposed reads/access. Privileged and stock-changing workflows use reviewed atomic server-side operations rather than trusting client-side state.
- Atomic workflows: Receive/Pick synchronization, orders, corrections, counts, imports, protected administration, and other multi-record changes must enforce validation, permissions, idempotency/concurrency, movement history, and audit boundaries inside the trusted backend transaction/workflow.
- Reproducibility: Store database schema, migrations, grants, RLS policies, policy tests, functions, types, safe seed fixtures, and configuration templates in version control. Never store secrets, credentials, or production data in Git.
- Portability: Prefer standard PostgreSQL structures and documented domain interfaces. Isolate Supabase-specific Auth, Storage, and function APIs behind adapters so a later company-server migration can replace provider boundaries without rewriting unrelated modules.
- Recovery: Managed provider backup does not replace independent approved logical exports and restoration tests. Exact plan, retention, export, and recovery architecture remain separately gated.
- Future self-hosting: A later company-server move may use self-hosted Supabase or standard PostgreSQL plus replacement provider adapters, with the company then owning server security, patching, monitoring, availability, backup, and disaster recovery.
- Existing project: The project owner has an existing blank Supabase project with default settings. Its environment role and configuration are not yet approved; no production data or secrets may be added until the architecture and hardening steps are approved.

## D-106 — Existing Supabase project is staging; production will be separate

- Date: 2026-11-16
- Status: approved
- Local environment: Use the Supabase CLI/local Docker stack with fake seed data for daily development, migrations, database/policy tests, and destructive test resets.
- Staging environment: Use the owner's existing blank hosted Supabase project as non-production staging for shared-PC, phone, remote-access, email, QR, offline-sync, migration-rehearsal, and owner-acceptance testing.
- Production environment: Create a separate clean managed Supabase project only when the MVP approaches approved cutover; apply the same reviewed version-controlled migrations and configuration process rather than manually rebuilding schema.
- Separation: Do not copy production secrets or operational data into local/staging. Test emails, QR labels, imports, and users must be visibly non-production.
- Deployment gate: No automatic production deployment. Production migration/configuration/release requires the approved validation evidence and separate explicit approval.
- Current boundary: Recording the environment role does not authorize connecting/configuring the staging project yet; credentials remain outside Git and setup begins only through an approved implementation step.

## D-107 — Username-first login uses an isolated Supabase Auth adapter

- Date: 2026-11-16
- Status: approved
- User experience: The Suite sign-in screen accepts the approved username and password; a real email address remains optional and is not the login identifier.
- Auth mapping: A trusted server-side adapter normalizes the username, resolves its non-user-facing internal Supabase Auth identifier, and invokes Supabase password authentication without revealing the internal identifier.
- Password boundary: Passwords and password hashes are never stored in Suite profile/application tables, logs, audit metadata, or Git. The adapter passes the submitted password only to Supabase Auth over the protected server-side authentication flow and never logs it.
- MFA: After password verification, enforce the approved TOTP assurance requirement for remote/protected access.
- Closed registration: Only the protected owner-controlled user-management workflow creates/deactivates identities; public self-registration remains disabled.
- Enumeration/rate limit: Use generic failure responses and approved rate limiting/monitoring so sign-in does not disclose whether a username exists.
- Optional email: Store a provided real email separately in the Suite profile for approved contact/recovery purposes; changing it does not change the username or internal login identity.
- Portability: Isolate the username/Auth mapping and session translation behind a documented interface so a future company-server identity provider can replace Supabase without changing the user experience or unrelated modules.
- Recovery/audit: Preserve the approved owner recovery, break-glass, session revocation, and security-audit rules through this adapter.

## D-108 — Offline movements retain provisional identity and are reauthorized on sync

- Date: 2026-11-16
- Status: approved
- Eligibility: Offline Receive/Pick capture is available only after that browser/device has successfully opened Suite online under an approved named-user or eligible shared-workstation session.
- Attribution: Each queued movement records the responsible named user or approved shared-workstation/session context plus a stable non-secret device/session identifier.
- Provisional state: Display `Pending sync — not yet confirmed`; local capture is not authoritative authorization or stock confirmation.
- Reauthorization: On synchronization, the trusted backend rechecks current account/session status, required permission/context, product/group/package validity, idempotency, and current stock before accepting the movement.
- Revocation: If an account is deactivated, its sessions revoked, its permission removed, or its shared-workstation eligibility invalidated while offline, reject or flag the movement for protected review; do not silently accept or discard it.
- MFA/protected boundary: Offline mode never bypasses the approved MFA rules and never enables an online-only protected administrative action.
- Persistence/sign-out: Pending movements survive an ordinary browser restart. Before voluntary sign-out, warn and require the user to sync or explicitly leave items pending; exact protected ownership/review of abandoned queues remains to be defined.
- Server authority: Only the synchronized server result changes shared authoritative stock and movement history.

## D-109 — Initial transactional email provider is Brevo

- Date: 2026-11-16
- Status: approved
- Provider: Use Brevo initially for transactional inventory and approved authentication/recovery email delivery.
- Operational channel: Send inventory emails through a trusted server-side Brevo API adapter; never expose API/SMTP credentials to the browser.
- Auth channel: Use Brevo SMTP or an approved Supabase Send Email Hook/API adapter for Auth messages, selected during implementation testing without changing the user-facing recovery policy.
- Suite outbox: Create each email from a durable Suite-owned outbox/event record with a unique deterministic event key, recipients/event type, attempts, provider message ID, timestamps, status, and final result so retries cannot create duplicate logical notifications.
- Delivery evidence: Validate provider webhooks and record accepted, delivered, delayed, soft/hard bounce, blocked/suppressed, complaint/spam, and error outcomes needed for monitoring and retry decisions.
- Failure handling: Provider failures remain visible, recorded, and safely retryable; they are never silently treated as delivered.
- Domain separation: Use an authenticated transactional sender/subdomain such as `notifications.multimarketing.dk` without moving or changing ordinary company mailboxes at Simply.com.
- Staging: Restrict staging to approved test recipients and clearly label non-production subjects/content.
- Portability: Keep templates, event rules, outbox, retry policy, and provider mapping behind a documented email interface so Brevo can later be replaced by another SMTP/API service or company-server mail relay.
- Current boundary: Selection does not authorize creating/configuring the Brevo account, DNS, sender, keys, webhook, or Supabase mail integration yet; secrets never enter Git.

## D-110 — Initial frontend hosting platform is Vercel

- Date: 2026-11-16
- Status: approved
- Hosting: Deploy the React/TypeScript/Vite static frontend initially on Vercel over HTTPS; Supabase remains the separate backend/database/auth platform.
- Portability: Keep the frontend as portable static output without Vercel-only domain logic so it can later move to Simply.com, another static host, or a company server.
- Preview: Use isolated Vercel preview deployments for reviewed non-production branches/changes with staging-safe configuration and no production data/secrets.
- Production gate: Do not let an ordinary push automatically authorize production. Build the intended production commit, run required checks against the staged build, and explicitly promote/release that exact tested build only after approval.
- Rollback: Preserve the ability to restore a previously known-good frontend deployment without changing or rolling back the database automatically.
- Environment separation: Use distinct preview/staging and production environment variables/URLs. Only public frontend configuration belongs in the browser; Brevo keys, Supabase secret/service credentials, and other privileged values remain in trusted Supabase/server environments.
- Domain: A later custom Suite subdomain may be managed through the existing DNS provider and point to Vercel without moving the main company website or email.
- Current boundary: Selection does not authorize connecting GitHub, creating/configuring a Vercel project, changing DNS, adding environment values, or deploying preview/production yet.

## D-111 — Temporary Vercel use follows the free Pro-trial path, never Hobby

- Date: 2026-11-16
- Status: approved
- Cost boundary: The initial delivery path must not add a recurring Vercel hosting charge.
- Local first: Build and validate the application locally before starting the time-limited hosted acceptance period.
- Trial: Use Vercel's official 14-day Pro trial only when the application is ready for final hosted acceptance testing.
- Hobby exclusion: Do not deploy PrintLab Suite under Vercel Hobby because its personal/non-commercial terms do not fit a company operational application.
- Exit: Move the accepted static frontend to the approved company host before the Pro trial expires. The portable static-output requirement under D-104 remains mandatory.
- Billing safety: Do not add a payment method or allow an automatic paid conversion as part of the approved trial workflow.
- Contingency: If acceptance and migration cannot finish inside the trial, stop and obtain a new hosting decision rather than silently downgrading to Hobby or starting paid service.
- Current boundary: This decision does not authorize starting the trial, creating/configuring a Vercel project, connecting Git, deploying, changing DNS, or configuring the company host.

## D-112 — Backup and recovery use free company-controlled local exports

- Date: 2026-11-16
- Status: approved direction; operating schedule pending
- Cost boundary: Do not purchase Supabase automatic backup or Point-in-Time Recovery for the initial application. Use local company-controlled backups without a recurring backup-service charge.
- Database coverage: Export the database roles, schema, and data required to restore Suite records and authentication data using the supported Supabase logical-backup process.
- File coverage: Back up Supabase Storage objects separately because database dumps contain file metadata but not the stored file content.
- Protection: Keep backup credentials outside Git, encrypt backup media/files as appropriate, and restrict access to authorized company custody.
- Evidence: A backup is not accepted as working until a complete restore has been demonstrated before go-live using the documented recovery procedure.
- Pending details: D-113 through D-119 define the initial backup operating baseline. The final owner runbook and implementation evidence still require review before production use.

## D-113 — Local backups are initiated manually by the project owner

- Date: 2026-11-16
- Status: approved
- Operator: The project owner manually starts the documented backup tool on the designated company Windows computer; no automatic Windows schedule is required.
- Daily timing: Run a backup at the end of every working day in which Suite operational data may have changed.
- Change protection: Run an additional backup immediately before an import, database migration, major system/configuration change, Supabase-project move, or hosting migration that could affect recoverability.
- Coverage: Each run follows D-112 and includes the required database/authentication export plus a separate export of any Supabase Storage file content.
- Result: The tool must display and record an unambiguous success or failure result and identify the created backup set. A partial or failed export is not treated as a valid backup.
- Guidance: Provide a short owner-facing runbook and guide the project owner through the first backup and restore rehearsal.
- Remaining gate: The final owner runbook and implementation evidence still require review before production use.

## D-114 — Retain four local backup sets per month for six months

- Date: 2026-11-17
- Status: approved
- Retention count: Keep four completed local backup sets for each calendar month, retained on a rolling six-month basis, for a maximum of 24 retained sets.
- Daily/manual relationship: D-113's manual end-of-working-day and before-change backup triggers remain in force. Successful runs update the current weekly retention slot rather than creating unlimited daily archives.
- Weekly separation: Preserve the previously completed weekly slots for that month while the current week's slot is updated, so one later backup does not replace all recovery points for the month.
- Complete set: One retained set means the matching database/authentication export, Storage-file export when applicable, manifest/result record, and any material required by the documented restore procedure.
- Safe expiry: Remove the oldest month's sets only after the current backup has completed successfully and the retained-set inventory has been verified; a failed or partial run never triggers expiry.

## D-115 — Retained backups live only on a removable USB drive

- Date: 2026-11-17
- Status: approved
- Destination: Store the retained backup sets from D-114 only on a designated removable company USB drive; do not keep a retained backup archive on the company Windows computer.
- Working files: Temporary files needed to create the backup may exist on the computer only during the backup operation. Remove them only after the complete USB backup set has been written and verified successfully.
- Verification: The backup tool must verify that the intended USB drive is present, writable, has sufficient space, and contains the complete expected set before reporting success.
- Offline custody: Disconnect the USB drive after a successful backup and keep it in the approved company storage location rather than leaving it continuously attached to the computer.
- Failure handling: A missing, full, read-only, corrupt, or incorrectly identified USB drive makes the backup fail visibly; never redirect silently to the computer or another drive.
- Known limitation: One USB drive is a single physical recovery point and may itself fail, be lost, stolen, or damaged. This choice protects against loss of the computer copy but does not provide redundancy; the pre-go-live restore rehearsal remains mandatory.

## D-116 — Encrypt the USB backups and separate the recovery secret

- Date: 2026-11-17
- Status: approved
- At-rest protection: Retained backup content on the designated USB drive must be encrypted so loss or theft of the drive does not expose account or operational data.
- Method: Prefer supported whole-drive encryption on the designated company Windows environment. If that is not reliably available, use a documented strong encrypted-backup/archive method without changing backup coverage or restore evidence.
- Secret separation: Keep the password/recovery key in approved company custody separate from the USB drive, PrintLab Suite, Git, Supabase, and the backup computer's retained files.
- Handling: Never place the encryption password/recovery key in scripts, logs, manifests, screenshots, documentation committed to Git, or the backup set itself.
- Verification: A backup is successful only when the encrypted destination can be written, verified, and later opened through the approved recovery procedure.
- Recovery warning: Loss of both the encryption password and separately stored recovery key can make every retained backup unusable; custody and the pre-go-live restore rehearsal are mandatory.

## D-117 — Prove encrypted-backup restoration before go-live and every six months

- Date: 2026-11-17
- Status: approved
- Initial gate: Complete a successful end-to-end restore rehearsal from an encrypted USB backup before PrintLab Suite accepts real operational data or receives go-live approval.
- Recurrence: Repeat the restore rehearsal at least once every six months after go-live.
- Isolation: Restore into an approved isolated local or non-production test environment; never overwrite the live production project merely to perform the rehearsal.
- Coverage: Verify that the database roles/schema/data, authentication records, Storage content when applicable, and the documented application recovery steps produce a usable recovered system.
- Evidence: Record the backup-set identifier, test date, person performing the test, target environment, result, material checks, problems found, corrective action, and final retest result without recording secrets or production-sensitive content in Git.
- Failure: A failed or incomplete pre-live rehearsal blocks go-live. A failed recurring rehearsal creates an immediate recovery issue; fix the backup/restore procedure and repeat the test successfully rather than waiting six more months.

## D-118 — Backup-run failure is visible and retryable without blocking Suite

- Date: 2026-11-17
- Status: approved
- Preservation: If a manual backup run fails or is incomplete, retain every previously valid USB backup set and do not expire, overwrite, or delete it because of the failed run.
- Temporary data: Do not remove the only usable temporary export until the tool can either verify the intended encrypted USB set or explain a safe corrective action; never label a partial set as successful.
- Message: Show an unmistakable failure result with the failed stage and practical corrective guidance, without exposing credentials, secrets, or sensitive data.
- Retry: The project owner corrects the reported problem and reruns the manual backup as soon as practical. A successful retry records the new complete-set result normally.
- Availability: Backup-run failure does not automatically lock or stop PrintLab Suite operational use. It remains a visible unresolved recovery task until a complete retry succeeds.
- Boundaries: Do not silently change destination, weaken encryption, retain an unapproved computer archive, or delete older valid sets merely to make the retry pass.

## D-119 — Identify the approved USB securely without recording its location in Git

- Date: 2026-11-17
- Status: approved
- Designation: The project owner designates one company USB drive for PrintLab Suite backups and assigns it a clear human-readable backup label.
- Technical identity: Bind the backup tool to the designated drive's stable unique volume/device identity in addition to checking the label; matching only a changeable drive letter is insufficient.
- Mismatch: If either the expected label or unique identity does not match, stop with a visible wrong-drive message and do not write backup data or delete temporary/older files.
- Custody: Disconnect the USB after verified backup/restore use and keep it in the secure company location selected by the project owner, accessible only through approved company custody.
- Location secrecy: Do not record the exact physical storage location, encryption password, recovery key, or other custody secret in Git, PrintLab Suite, committed runbooks, screenshots, manifests, or backup files.
- Owner guidance: The operational runbook may instruct the project owner to retrieve/store the designated drive in its approved location without naming that physical location.

## D-120 — Use free built-in technical error monitoring with reference IDs

- Date: 2026-11-17
- Status: approved
- Platform: Do not add a paid external monitoring service initially. Record approved application/backend technical failures in a protected Supabase technical-event store within free-plan limits.
- User message: Show a clear bilingual, non-technical failure message plus a unique reference ID that the user can give to the project owner; never expose stack traces, SQL, provider responses, or internal secrets in the interface.
- Diagnostic context: Record the reference ID, timestamp, environment, application/build version, module/operation, severity, stable error code, sanitized correlation/request context, result, and only the minimum user/shared-session and device/browser context needed to diagnose the failure.
- Data exclusion: Never log passwords, password hashes, MFA secrets/codes, session/access/refresh tokens, API/database/email keys, recovery secrets, complete request bodies, backup secrets, or unnecessary production/customer content.
- Separation: Technical diagnostic records do not replace or weaken immutable security audit, inventory movement history, order history, import evidence, or backup evidence. Keep their ownership, access, retention, and purpose separate.
- Critical email: Send a deduplicated/rate-limited Brevo notification for a critical operational or integrity failure to the configurable approved technical recipients through the D-109 outbox; email contains safe summary/reference context, not secrets or sensitive payloads.
- Failure tolerance: Failure of technical logging or alert delivery must not silently convert a failed business operation into success. Preserve the original operation's atomic result and show the safest available error message/reference behavior.
- Pending details: D-121 defines retention/cap, D-122 defines severity, D-123 defines protected viewing/export, and D-124 defines critical-alert grouping. Exact recipient configuration remains for implementation/operating setup before production use.

## D-121 — Retain technical error events for 90 days with a 10,000-event cap

- Date: 2026-11-17
- Status: approved
- Time retention: Retain technical diagnostic events for 90 days, then remove expired technical events through the approved cleanup process.
- Size cap: Keep at most 10,000 technical diagnostic events. When the cap is exceeded, remove the oldest noncritical technical events first.
- Hard-limit fallback: If expired and noncritical cleanup is insufficient to return below the hard cap, remove the oldest remaining technical events in timestamp order while preserving the related Brevo outbox/delivery evidence under its own rules.
- Record separation: Cleanup applies only to the technical-event store. It never deletes or shortens security audit, stock movement, order, import/reconciliation, email-outbox, backup, or restore-test records.
- Cleanup safety: Run cleanup through a reviewed trusted backend operation with deterministic ordering and a small non-sensitive summary of when cleanup ran and how many technical events it removed.
- Incident handling: The project owner may export an approved sanitized technical view before ordinary expiry when an active investigation requires it; exports never include excluded secrets or unnecessary production/customer content.

## D-122 — Technical monitoring uses Warning, Error, and Critical severities

- Date: 2026-11-17
- Status: approved
- Warning: The requested operation completed successfully, but a nonessential part degraded, retried, or used an approved fallback. Record it without an immediate technical-alert email.
- Error: The requested operation failed safely and did not commit an incorrect partial business result. Show the user the safe message/reference ID and record the technical event; no immediate email is required for an isolated error.
- Critical: There is actual or credible risk of incorrect/lost stock or data, authorization/permission bypass, credential/secret exposure, a blocked core workflow or broad outage, or a failed backup-restoration/recovery process. Record it and create the D-120 critical Brevo alert immediately.
- Trusted classification: Map stable error codes and backend outcomes to severity in reviewed shared/server-side rules. Do not accept a browser-supplied severity as authoritative.
- Escalation: Repeated related Warnings or Errors may be grouped and escalated to Critical only through the approved rate/grouping rules; never generate one email per repeated identical failure.
- Independence: Severity changes technical handling only. It never alters the authoritative success/failure of the underlying atomic business operation or substitutes for required audit/history records.

## D-123 — Technical-log detail and export require Technical integrations permission

- Date: 2026-11-17
- Status: approved
- Ordinary user: Show only the approved safe bilingual error message and reference ID needed to report the problem. Do not expose diagnostic detail, stack traces, internal codes/context, or technical-log search/export.
- Protected access: Full sanitized technical-log viewing and export require the existing protected `Technical integrations` permission. The project owner holds this permission initially under D-020.
- Read-only: Authorized application users may search, filter, view, and export permitted sanitized technical records but cannot edit or delete individual events or bypass D-121 retention through the interface.
- Sanitization: Apply the same D-120 exclusions to screens and exports. Authorization does not permit disclosure of passwords, tokens, keys, recovery/backup secrets, or unnecessary production/customer content.
- Audit: Record protected technical-log view and export actions in the immutable security audit with actor, time, action/result, filters/scope, and export identifier where applicable, without copying technical payloads into the audit.
- Permission separation: Technical integrations permission does not automatically grant security-audit access, user administration, formula permissions, or another protected permission; those remain independently assigned.

## D-124 — Group repeated Critical alerts and send one recovery notice

- Date: 2026-11-17
- Status: approved
- Immediate alert: The first event in a new Critical incident creates its Brevo alert immediately through the durable D-109 outbox.
- Incident identity: Group only events with the same reviewed stable incident signature, including environment and stable error classification. A different Critical problem remains a separate incident and alert.
- Suppression window: Aggregate identical repeats for 30 minutes instead of emailing each occurrence. Retain repeat count plus first/last occurrence and representative reference IDs in the protected technical incident record.
- Ongoing reminder: If the incident remains unresolved four hours after its first alert, send one reminder. Do not send additional recurring reminders automatically under this initial policy.
- Recovery: Send one recovery email only when trusted health/operation evidence or an authorized technical review confirms the incident is resolved; a temporary lack of new events alone is insufficient.
- Delivery safety: Alert/reminder/recovery messages use deterministic outbox identities so retries do not duplicate the logical email. Delivery failure remains visible and retryable under D-109.
- Content: Messages contain a safe summary, environment, incident/reference identity, timing, repeat count where useful, and owner action—not secrets, stack traces, complete payloads, or unnecessary production/customer content.

## D-125 — Every implementation task must reread and follow the approved plan

- Date: 2026-11-17
- Status: approved
- Mandatory review: Before starting or resuming an implementation task, reread `AGENTS.md`, `docs/IMPLEMENTATION-PLAN.md`, and the required project records named by `AGENTS.md`.
- Traceability: Implement only the active approved slice and behavior supported by current requirements and decisions. Do not invent missing production rules, fields, calculations, units, permissions, workflows, integrations, provider behavior, or acceptance criteria.
- New material issue: When development reveals an uncovered edge case, conflicting records, missing production value, or proposed deviation that can affect user-visible behavior, scope, workflow, calculations, units, data, permissions, architecture, provider boundaries, recovery, or acceptance evidence, stop before implementing that change.
- Owner approval: Explain the evidence, practical effect, and available options to the project owner; obtain explicit approval and update the governing records before implementation resumes.
- Implementation detail boundary: Ordinary reversible code-level choices that do not change approved behavior or architecture may proceed within the active slice, but must follow the development standards and be documented when non-obvious.
- No silent correction: Do not silently reinterpret requirements, optimize proven production logic, resolve record conflicts by guesswork, or use prototype behavior as authority where approval is absent.

## D-126 — Hosted development and production Supabase projects are separated from the start

- Date: 2026-11-17
- Status: approved
- Reason: The project owner cannot install the Docker-compatible runtime required for local Supabase on the current Windows computer.
- Production designation: The existing blank hosted `PrintLab Suite` Supabase project is reserved as the real production project. Slice 2 must not link, migrate, seed, test, reset, or otherwise configure it.
- Development designation: Create a separate hosted `PrintLab Suite Development` project in the `PrintLab` organization and Frankfurt (`eu-central-1`) region for Slice 2 development and database/policy testing.
- Data boundary: The development project contains only clearly fake non-production users and data. Production credentials, customer information, operational records, and production secrets are prohibited.
- Reproducibility: Schema, grants, RLS, trusted functions, tests, types, and safe fixtures remain version-controlled in Git and must be reproducible from a clean database. Hosted dashboard edits are not the source of truth.
- Test boundary: Destructive resets and intentional allowed/denied policy tests are permitted only in the development project while it contains fake data. Every target must be verified before a destructive development action.
- Production release: Production remains untouched until the separately reviewed release step applies the exact accepted migrations and configuration with explicit project-owner approval. Development access or a normal Git action never authorizes production deployment.
- Supersession: This decision replaces D-106's environment assignment and local-Docker requirement where they conflict. D-105's managed-Supabase architecture, provider isolation, least privilege, tests, recovery evidence, and no-secret rules remain unchanged.

## D-127 — Owner administration prevents the last user-management lockout

- Date: 2026-11-17
- Status: approved
- Self-deactivation: A user holding `users.manage`, including the initial project owner, cannot deactivate their own account through ordinary administration.
- Last-manager protection: The final active user holding `users.manage` cannot lose that permission or be deactivated.
- Owner demotion: Removing `users.manage` from the acting owner is allowed only after another active user already holds `users.manage` and has at least one verified authenticator-app factor.
- Other permissions: Protected permissions remain independently assignable and removable under the existing permission model; this safeguard does not merge them with `users.manage`.
- Enforcement: The trusted backend applies these checks atomically and records successful account-status and permission changes in the immutable security audit history. The browser is not the authorization boundary.
- Scope boundary: This decision authorizes activation/deactivation and permission-assignment safeguards. Account creation remains separately incomplete until the approved compromised-password screening requirement has an explicitly approved implementation.

## D-128 — Password screening is local, free, and server-side

- Date: 2026-11-18
- Status: approved
- Decision: New account passwords are screened inside the trusted account-creation boundary using a versioned local common/known-compromised-value list, predictable-pattern checks, and expected-context checks. No password or derived password value is sent to an external screening service.
- Existing policy: The 15-character minimum, support for at least 64 characters, spaces/passphrases, no composition formula, no routine expiry, and Supabase Auth-only password storage remain unchanged under D-018.
- Expected context: Reject passwords containing normalized PrintLab Suite/MultiMarketing terms or the new user's username, display name, or contact-email local part. Reject reviewed common values and obvious repeated, numeric, keyboard, or sequential patterns.
- Privacy: Screening runs before Auth user creation; submitted passwords are never logged, audited, stored in Suite tables, or included in error/technical metadata.
- Portability: Keep the pure screening rule independent from Supabase provider payloads so it can move to the future company server with the identity adapter.
- Update model: The local list/rules are reviewed and versioned with application changes. They are not a real-time global breach feed and must not be represented as exhaustive coverage of every newly leaked password.
- Account creation: An authenticated AAL2 user holding `users.manage` may create a named account through the trusted function. The function creates a hidden Supabase Auth identity, atomically finalizes the Suite profile/initial permissions/audit record, and removes the Auth identity if finalization fails.
- Environment boundary: Implementation and fake-data validation belong only to the approved development environment until a separate production-release approval. No real user, production identity, or production configuration is authorized by this decision.

## D-129 — Password reset uses a 24-hour single-use temporary password

- Date: 2026-11-18
- Status: approved
- Identity verification: Before initiating a reset, the project owner verifies the user directly in person or through a call to the user's known phone number.
- Reset effect: Starting the reset immediately revokes every active session for the affected account.
- Temporary credential: PrintLab Suite generates a temporary password, shows it to the project owner once, and never stores or logs its readable value in Suite records.
- Delivery: The project owner gives the temporary password privately, either in person or during the verified direct phone call. Ordinary email, in-app messaging, and unattended electronic delivery are excluded.
- Lifetime: The temporary password expires after 24 hours or immediately after its first successful use, whichever happens first. An unused expired password requires a new owner-initiated reset.
- Forced replacement: The temporary password permits only the recovery sign-in and creation of a new D-128-screened password. The user cannot access the application until replacement succeeds.
- Recovery window: The first successful use consumes the temporary password and issues a one-use recovery capability valid for 30 minutes. That capability permits only password replacement and never creates ordinary application access. Expiry requires a new owner-initiated reset.
- Audit: Reset initiation, session revocation, successful temporary-password use, expiry/failure where applicable, and successful permanent-password replacement are recorded as sanitized security events without credential values.

## D-130 — Lost MFA factors require owner-verified recovery and replacement

- Date: 2026-11-18
- Status: approved
- Identity verification: Before revoking a lost authenticator factor, the project owner verifies the user directly in person or through a call to the user's known phone number.
- Immediate containment: Recovery revokes every active session for the affected account and revokes the identified lost authenticator factor.
- Remaining factor: If another verified authenticator factor remains, the user uses it to continue the recovery process.
- No remaining factor: The user's existing password may establish only a restricted recovery session that exposes authenticator enrollment. It grants no ordinary, remote, or protected application access.
- Replacement gate: The user must enroll and successfully verify a new TOTP authenticator before normal application access resumes, including when another factor was available to continue recovery.
- Exclusions: Recovery never uses SMS, email verification codes, or custom application recovery codes. A password reset is not performed unless the password is also lost or compromised.
- Owner boundary: If the project owner's account has no working verified factor, ordinary MFA recovery is unavailable; the separately approved company break-glass process is required.
- Audit: Recovery initiation, session and factor revocation, replacement enrollment/verification, failure, and completion are recorded as sanitized security events without MFA secrets or codes.

## D-131 — Owner break-glass uses a sealed printed one-time pack

- Date: 2026-11-18
- Status: approved
- Format: The company break-glass pack is a sealed printed envelope containing a pack identifier, a high-strength one-time recovery key, and the minimum recovery instructions. It is not stored in email, PrintLab Suite, Git, or on the backup USB drive.
- Generation: During owner setup, the trusted recovery boundary generates the pack. The readable key is shown once for printing; Suite retains only a non-reversible verification value and non-secret pack status/identifier.
- Custody: The project owner seals the printed pack and stores it in a secure company location chosen by the owner. The exact physical location is never recorded in Suite, Git, screenshots, or committed documentation.
- Entry point: A public owner-emergency-recovery page accepts the owner username and one-time key. Visibility of the page does not grant recovery without the high-strength key and approved rate/abuse controls.
- Successful use: The trusted backend atomically invalidates the pack, revokes every owner session, revokes existing owner MFA factors, and restricts the owner to recovery only.
- Recovery gate: The owner must create a new D-128-screened password and verify a new TOTP authenticator. Suite then generates a replacement one-time pack, and the owner confirms that it has been printed, sealed, and stored before normal access resumes.
- Separation: The break-glass key must never be placed on the designated backup USB or with its encryption/recovery material. Backup possession must not also provide owner-account recovery.
- Audit: Pack generation/status, successful or failed use, session/factor revocation, credential recovery, and replacement-pack completion are recorded without the readable key, password, MFA secret, or one-time code.

## D-132 — Lost or compromised break-glass packs have no hidden bypass

- Date: 2026-11-18
- Status: approved
- Replacement while signed in: If the pack is lost, damaged, or appears opened while the owner still has an AAL2 session, the owner uses the protected replacement action. It immediately invalidates the old pack, audits the event, and generates a new D-131 pack for printing and secure storage.
- Locked out without a pack: PrintLab Suite cannot recover itself when the owner has no usable account access and no usable pack. Recovery instead uses a separately documented provider-administrator procedure through the company-controlled Supabase project account.
- Provider procedure: The guided provider-level procedure verifies the intended project and owner, revokes owner sessions and MFA, establishes recovery-only access, writes an emergency audit event, and requires a new screened password, verified TOTP, and replacement pack before normal access.
- Migration: After migration to a company server, the same boundary becomes a documented company-server administrator procedure rather than a Supabase-specific application dependency.
- Final escalation: If neither the pack nor the provider/company administrator account is available, recovery requires the provider or company infrastructure-support ownership process. The application must not contain a hidden credential, master password, undocumented endpoint, or authorization bypass.
- Secret boundary: Provider/company administrator credentials and recovery material remain outside PrintLab Suite, Git, committed runbooks, screenshots, and the break-glass envelope.

## D-133 — Break-glass recovery is rehearsed before go-live and yearly

- Date: 2026-11-18
- Status: approved
- Pre-go-live: Before production accepts real operational data, perform one complete recovery rehearsal using the first production break-glass pack. The rehearsal consumes that pack, verifies owner password/TOTP recovery and audit behavior, and ends with a final sealed replacement pack.
- Six-month inspection: Alongside each existing six-month backup-restore rehearsal, confirm that the sealed envelope is present, undamaged, and labelled with the currently active non-secret pack identifier. Do not open or consume it for this inspection.
- Annual rehearsal: Once per year, perform a complete break-glass recovery during planned downtime and generate, seal, and store the required replacement pack.
- Change trigger: Repeat the complete rehearsal after changing authentication providers, migrating to the company server, or materially changing the break-glass/recovery implementation.
- Evidence: Record only date, environment, non-secret pack identifier, operator, result, checks, problems, corrective action, retest result, and replacement-pack confirmation. Never record the key, password, MFA secret/code, provider credential, or physical storage location.
- Failure: A failed or incomplete initial rehearsal blocks go-live. A later failure is a Critical recovery issue that requires correction and a successful retest, but it does not automatically stop ordinary work while the owner still has verified safe access.

## D-134 — Slice 3 recovery architecture and staged implementation are approved

- Date: 2026-11-18
- Status: approved
- Implementation plan: `docs/architecture/SLICE-3-RECOVERY-PLAN.md` is the approved architecture and staged 3R-0 through 3R-5 implementation sequence for D-129 through D-133.
- Designated owner: Break-glass is bound to one fixed owner account at initial launch. There is no in-app ownership-transfer workflow. A future transfer requires a separately approved provider-administrator procedure and a new break-glass pack.
- Public abuse control: The public break-glass endpoint allows 10 failed attempts per keyed network-source digest in 15 minutes and 60 total failed attempts per hour. Exceeding either limit returns the same generic temporary-unavailable result. Only expiring keyed digests/counters are retained; raw IP addresses, keys, username/key pairs, and browser fingerprints are excluded. The owner account is not locked merely because an attacker knows its username.
- Cross-provider atomicity: The approved atomic security outcome is access-deny-first. One PostgreSQL transaction consumes the pack, revokes Suite sessions, and blocks ordinary access; Supabase Auth factor/session cleanup follows as a recoverable provider operation. Failure remains safely locked, emits Critical evidence, and requires trusted repair. Direct mutation of provider-owned Auth tables is excluded.
- Authorization boundary: Local and fake-data hosted-development work may proceed through the approved 3R gates, beginning with 3R-0. Production configuration, real recovery material, deployment/release, commit, and push remain separately gated.

## D-135 — Immediate Suite denial is the authoritative recovery revocation

- Date: 2026-11-18
- Status: approved
- Decision: For password reset, MFA recovery, break-glass, and related security revocation, inserting every known affected session into the protected `session_revocations` boundary is the authoritative immediate revocation for PrintLab Suite.
- Provider behavior: A Supabase session token may remain physically present until provider expiry or cleanup, and the browser may retain cached content, but it must be unable to read, write, call ordinary/protected RPCs, refresh Suite state, or resume operational/offline work after Suite revocation.
- MFA cleanup: Removing the lost factor and lowering provider assurance remain required. Physical deletion of every Supabase provider session is best-effort cleanup rather than a precondition for the immediate Suite security outcome.
- Boundary: Recovery implementation must prove denial at every Suite server boundary and must never describe a still-present but Suite-denied provider token as active PrintLab Suite access. Direct mutation of provider-owned Auth tables remains excluded.

## D-136 — MFA recovery case lifetime and owner binding

- Date: 2026-11-19
- Status: approved
- MFA recovery cases do not expire automatically. Ordinary access remains blocked until the replacement authenticator is verified; a newer recovery supersedes an unfinished case, and applicable security revocation remains effective.
- The fixed initial project-owner binding foundation is implemented in Slice 3R-3 so the owner's last-factor recovery can be denied; Slice 3R-4 reuses the binding for break-glass. There is no in-app ownership transfer.

## D-137 — Serialize simultaneous MFA recovery starts

- Date: 2026-11-19
- Status: approved
- A duplicate MFA recovery start for the same user is rejected while the first start is processing provider factor removal. It receives a safe in-progress response.
- Once that provider operation has finished, a later intentional recovery may supersede the earlier case under the existing recovery rules. Provider failure remains access-denied and requires trusted repair.

## D-138 — Free trusted MFA recovery audit boundary

- Date: 2026-11-19
- Status: approved for implementation and investigation
- Route app-mediated MFA recovery enrollment and verification through a trusted function that records sanitized enrollment and verification outcomes in Suite audit.
- Investigate and explicitly document direct-provider bypass and provider-failure limitations. Do not claim complete coverage until verified. The paid MFA verification hook is outside the approved free startup path.

## D-139 — Accept direct-provider failed-attempt audit limitation initially

- Date: 2026-11-19
- Status: approved
- For the free initial release, failed MFA attempts made directly to Supabase Auth may be absent from the Suite security audit. App-mediated recovery attempts remain audited.
- A direct provider call must not confirm a remaining factor or complete Suite recovery without the trusted, session-bound audit evidence. Reassess this limitation when the provider or hosting architecture changes.
- This decision narrows the comprehensive MFA-failure audit expectation in D-130 only for direct-provider attempts; it does not waive session revocation, verified replacement, or other recovery safeguards.

## D-140 — Password-only named sign-in; MFA for protected actions

- Date: 2026-11-20
- Status: approved
- Named users may sign in and perform ordinary work from any location using their Suite username and password without an authenticator challenge, even when they hold protected permissions.
- Protected actions still require the relevant permission and a verified authenticator at the time protected access is requested. Trusted backend enforcement remains authoritative.
- This supersedes the remote and protected-permission sign-in MFA requirements in D-015; existing recovery, revocation, and protected-permission requirements remain.
- The former unsigned onsite-workstation requirement was subsequently removed by D-141. Deployment remains separately approved.

## D-141 — Named sign-in is required everywhere

- Date: 2026-11-20
- Status: approved
- Everyone must sign in with a Suite username and password for ordinary operational work, on every device and network. Protected actions additionally require their assigned permission and authenticator verification under D-140.
- The sign-in, recovery, and non-operational application shell may remain publicly reachable; they do not grant ordinary operational data or actions.
- The unsigned onsite workstation exception and its planned recognition mechanism are removed. A shared named account remains acceptable where previously approved; individual employee attribution is not newly required.
- This supersedes the unsigned-workstation portions of D-010, D-012, D-016, D-071, D-083 and D-108. The planned offline workflow must use an approved named session and recheck its authorization on sync.

## D-149 — Initial offline import preview contract

- Date: 2026-12-01
- Status: approved
- The project owner approved CSV input with explicit field mappings and invalid, duplicate, and unmapped rows flagged without guessing.
- Preview requires the designated owner, a live session, and MFA. It remains in memory until closed; retaining the supplied file and approval evidence is deferred to task 30.

## D-150 — Protected import evidence and withdrawal

- Date: 2026-12-01
- Status: approved
- Store the original CSV and reconciliation evidence in protected Supabase database records accessible only to the designated owner with MFA; retain without automatic deletion until a separate retention policy is approved.
- Permit withdrawal before live use only if no operational activity depends on the imported records. Preserve both attempts and use recorded reversing changes rather than deleting history.

## D-151 — Repeated substrate rows in import preview

- Date: 2026-12-01
- Status: approved
- Treat substrate rows as one product with separate roll-length groups only where supplier, product code and mapped product details match. Flag conflicting details and possible existing-product matches for explicit review; never overwrite automatically.

## D-152 — Staged migration QR pairs and rollback archive

- Date: 2026-12-01
- Status: approved
- Stage Suite QR pairs for migrated products; protected test scans do not enable stock movement. Activation is a separate owner-approved cutover action after physical verification.
- The owner supplies old QR mappings and printable artifacts to an MFA-protected rollback archive. Rehearsals use synthetic data and do not change Papirlager or perform a real cutover.

# HERMA phone handoff test decision — 2026-12-14

- The owner chose to skip a separate phone manager-handoff test, crediting the completed PC operator-to-manager handoff and the separately verified phone offline save, reload and synchronization. This is a decision about test coverage; it does not assert that phone account switching or phone manager handoff was directly tested.

