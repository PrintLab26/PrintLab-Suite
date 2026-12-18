# Die Cut Designer and Die Library — integration architecture

**15 December 2026 — proposed technical architecture for owner review.** Functional rules come from D-040, D-054 and D-176–D-187. The owner's 15 December answers to the open permission/MFA, offline, profile, file, alert and library questions are recorded as D-182–D-187. This document still does not authorize implementation, migrations, hosted changes, deployment, production changes, data import or changes to PrintLab/Papirlager. Implementation starts only after the owner approves this architecture (or a revision of it) and the first slice.

## 1. Summary

The legacy designer's calculation engine is copied unchanged into an isolated Suite domain module and wrapped by a Suite-owned interface. The interface works with Suite's shared server records instead of browser `localStorage`. The shared library, plate assignments, quantities, orders and purchase alerts are new Supabase tables. They are changed only through server operations that check permissions, row versions and idempotency, and that write an audit trail, following the existing inventory patterns. Machine profiles become immutable server versions, and each saved design pins one. Personal drafts live in browser IndexedDB, bound to their author. Attachments use a private Supabase Storage bucket. Purchase alerts are persisted lifecycle records, not derived dashboard counts.

## 2. Legacy baseline and what is preserved

The source is PrintLab-App `3d4ca9bf7181d08f15926e3b471812799d481cbc` (D-040). A read-only review found:

- `src/features/dieCut/src/domain/` (`models`, `units`, `calculations`, `optimization`, `purchase`) is pure TypeScript, with no React, DOM or storage. Its only non-determinism is `new Date()` in purchase output and the `da-DK` number formatting. **It is copied byte-for-byte** into `src/domain/die-cut/legacy/`, with a pinned-source header and checksum test. It is never edited. Any change requires a separate owner-approved behavior change.
- `src/features/dieCut/src/data/repository.ts` (`normalizeState`, `normalizeDie`, `normalizeFinishers`, `normalizeCylinder`) holds approved normalization rules: the forced 10 mm margin, semi-rotary mode, integer truncation, circle coupling and the 200Z limit backfill. **The pure normalization functions are copied unchanged** and reused to validate every design before shared save. The `localStorage` functions (`hydrateState`, `saveState`, `resetSavedState`) are not used for shared data.
- `DigitalDieDesigner.tsx` (419 lines) owns all state, calls `window.confirm/alert/print`, `localStorage` and `beforeunload`, and uses global SVG ids. It is **ported as a Suite feature component, not embedded as-is**. Layout, field order, labels, Simple/Advanced behavior, readiness banners, export enablement and messages are reproduced. That includes the three approved quirks: Simple-mode readiness, the truncated invalid-reason text and silent truncation of fractional counts. Persistence and dialogs go through Suite adapters. SVG ids are namespaced.
- The legacy integration contract (`DieCutTabInput/Output/Callbacks`) is the interface model. The Suite adapter supplies the pinned profiles and the design, receives `onChange`/`onSave`/`onExport` and handles persistence. When external input is supplied, the legacy component already disables `localStorage`, which confirms this boundary.
- The legacy test suites (`calculations.test.ts` 30, `purchase.test.ts` 21, `repository.test.ts` 15, `DieCutCalculator.test.tsx` 1) are ported unchanged against the copied domain as **parity tests**, plus DD-01–DD-08 from `PRINTLAB-CALCULATOR-INVENTORY.md`.

Intentional differences from the legacy app (each approved in D-182–D-187):

| Legacy | Suite |
| --- | --- |
| Profiles referenced live; editing changes all designs | Immutable profile versions; designs pin a version; newer version prompts review (D-185) |
| Seeded profiles in code | Profiles entered manually by owner/manager with MFA (D-185) |
| Library JSON import replaces all dies | No library import (D-176, D-186) |
| Permanent delete | Archive/restore only for shared records; personal drafts deletable (D-186) |
| Single-device `localStorage` | Shared server library + personal IndexedDB drafts (D-183) |
| Dieline = typed filename | Real attachments plus the legacy reference text field (D-184) |

Purchase-spec copy/CSV/JSON/print exports remain unchanged and client-side. They never send anything.

## 3. Module layout (frontend)

```
src/domain/die-cut/legacy/        pinned copy of legacy domain + normalization (read-only)
src/domain/die-cut/library.ts      Suite rules: quantity transitions, alert triggers, order arithmetic
src/features/die-cut/
  designer/                        ported designer UI (calculator, purchase, visualizer)
  library/                         shared library list, record, history, files
  plates/                          preset assignment + damaged-plate flows
  orders/                          purchase alerts, orders, receipts
  profiles/                        protected profile versions
  drafts/                          IndexedDB personal drafts (author-bound)
  infrastructure/supabaseDieAdapter.ts
```

Routes: `/dies` (library), `/dies/designer` and `/dies/designer/:dieId`, `/dies/:dieId`, `/dies/alerts`, `/dies/orders`, `/dies/profiles` (protected). The label preset settings page gains an assignment panel. The calculator pages and calculation code are untouched (D-177).

## 4. Data model (proposed migrations)

All tables use `force row level security`. Reads require a live named session (`current_session_meets_assurance`). Writes happen only through `security definer` functions. Every mutable row has `version bigint`.

| Table | Purpose and key columns |
| --- | --- |
| `die_machine_profiles` | Stable identity: `id, kind (press/finisher), display_name, archived` |
| `die_machine_profile_versions` | Immutable: `profile_id, version_no, payload jsonb` (legacy `PressProfile` / `FinisherProfile` incl. nested cylinders), `created_by, created_at, reason`, `status (draft/active/superseded)`. One active version per profile. *Slice 3: published directly as active (no draft state yet); payloads are checked structurally in SQL.* |
| `die_types` | One record per die type (D-054): `id, name, design jsonb` (legacy `DieSpecification` minus profile objects), `press_profile_version_id, finisher_profile_version_id`, `usable_quantity int ≥ 0`, `low_stock_threshold int ≥ 0`, `archived, version, created_by/at, updated_by/at`. `design` is validated with the legacy normalizer on every save. *Slice 3 adds a required `wink_number` (D-189); name and WINK are unique among non-archived records, ignoring case and surrounding spaces (D-189, D-190). Under D-188 the browser runs the unchanged legacy normalizer and the database enforces structural rules.* |
| `die_type_design_history` | Append-only before/after `design` snapshots with actor, time, profile versions and reason. *Slice 3 implements this as `die_type_history`, which also records create, archive/restore and threshold changes.* |
| `die_quantity_movements` | Append-only, mirrors `inventory_movements`: `operation_id unique, die_type_id, movement_type (opening/discard/receipt/correction), delta, before, after, reason_code, reason_note, preset_id null, order_id null, actor, actor_context`, with arithmetic check `after = before + delta` |
| `die_preset_assignments` | Current links: `preset_id unique, die_type_id unique` (enforces one plate per preset and one preset per plate, D-177), `version`. Preset rows themselves are not altered. |
| `die_preset_assignment_history` | Append-only assign/remove/replace/clear events with reason, actor, related movement |
| `die_purchase_alerts` | `die_type_id`, partial unique index on open alerts (one open per die, D-180), `state (needs_ordering/ordered/no_longer_needed/resolved/closed)`; overdue is derived, `trigger (transition_2_1, transition_1_0, threshold)`, `needed_qty`, `acknowledged_by/at` (cleared on re-flag, D-187), `version` |
| `die_purchase_alert_events` | Append-only lifecycle history |
| `die_orders` | `alert_id, die_type_id, ordered_qty, received_qty, expected_date, reference, status (open/received/cancelled/remainder_closed), version`, check `ordered_qty ≥ received_qty` |
| `die_order_history`, `die_receipts` | Before/after edits; receipts with `operation_id unique`, actual qty, variance, actor |
| `die_attachments` | `die_type_id, logical_name, version_no, storage_path, mime, size_bytes, sha256, uploaded_by/at, archived` |

Overdue is derived at read time (`expected_date < today` and still open), so no scheduler is needed. Low-stock warnings stay derived from `usable_quantity ≤ low_stock_threshold` and are shown independently of purchase alerts (D-180).

## 5. Server operations

Each operation takes an `operation_id` (idempotency; a replay returns the original result or `PRINTLAB_OPERATION_CONFLICT` if the parameters differ) and the expected row `version` (`PRINTLAB_STALE_STOCK` / `PRINTLAB_STALE_RECORD` for fresh review), under an advisory lock on the operation id, as in `pick_inventory` / `correct_inventory`.

| Operation | Permission (D-182) | Atomic effect |
| --- | --- | --- |
| `create_die_type` | `dies.records_manage` + MFA | Record + opening quantity movement + optional threshold |
| `save_die_design` | `dies.designs_edit` | Normalize-validate, write design and history, pin profile versions; quantity untouched |
| `archive_die_type` / `restore_die_type` | `dies.designs_edit` | Archive clears any active preset assignment in the same transaction, after the client showed the affected preset (D-186). *Slice 3: one operation `set_die_archived` with a required reason; restore is refused on a name/WINK conflict; assignment clearing arrives with assignments in slice 4.* |
| `correct_die_quantity` | `dies.records_manage` + MFA | Reasoned correction movement; evaluates alerts |
| `set_die_threshold` | `dies.settings_manage` + MFA | Audited threshold change |
| `assign_die_plate` / `remove_die_plate` | `dies.plates_operate` | Assignment change + history; **never** changes quantity |
| `replace_damaged_plate` | `dies.plates_operate` | One discard movement (−1) and, per D-178/D-179, either keep the same type active (spare confirmed, quantity before ≥ 2) or clear the link (no replacement), or switch to another available type; evaluates alerts |
| `acknowledge_die_alert` | signed in | Records actor/time; does not resolve (D-180) |
| `record_die_order` / `edit_die_order` / `cancel_die_order` / `close_die_order_remainder` | `dies.orders_manage` + MFA | Order rows + history; cancel/close require a reason and return the alert to needs ordering if the need remains (D-181) |
| `close_die_alert` | `dies.orders_manage` + MFA | Closes a `no_longer_needed` alert with a reason (D-187) |
| `confirm_die_receipt` | `dies.receive` | Receipt + receipt movement (+qty), order received total; full receipt resolves the alert (D-180) |
| `publish_profile_version` | `dies.settings_manage` + MFA | New immutable version becomes active; previous becomes superseded |

**Alert evaluation** runs inside every quantity-changing operation. A transition 2→1 or 1→0 opens an alert, or re-flags the open one and clears its acknowledgment (D-178/D-179/D-187). When the need disappears (quantity restored above the trigger, or die archived), an open alert moves to `no_longer_needed` and stays visible until a purchaser closes it with a reason (D-187). It never sends email or creates an order (D-166).

## 6. Permission and MFA matrix (D-182)

| Action | Who | MFA |
| --- | --- | --- |
| View/search library, use designer, personal drafts, view orders/alerts, acknowledge alert | any signed-in named user | no |
| Save shared design, upload/archive files, archive/restore die | `dies.designs_edit` | no |
| Assign/remove plate, damaged-plate discard flows | `dies.plates_operate` | no |
| Confirm actual receipt | `dies.receive` | no |
| Create die record and opening quantity, free quantity correction | `dies.records_manage` | yes |
| Thresholds and machine profiles | `dies.settings_manage` | yes |
| Record/edit/cancel orders, close no-longer-needed alerts | `dies.orders_manage` | yes |

The three press-side codes are added to `permission_definitions` with `is_protected = false`, which is the first use of the existing non-protected flag. The other three use `is_protected = true`. The owner holds all six initially. Assignment uses the existing protected `users.manage` screen.

## 7. Personal offline drafts (D-183)

- Stored in IndexedDB (namespace `printlab.die-drafts`) keyed by Suite user id and draft id, holding the legacy `DieSpecification`, the base `die_types.version` (if editing) and pinned profile versions. They are never synced automatically.
- Only the author's signed-in session lists, opens, submits or deletes them. Other users see nothing in the app. They stay after sign-out and are auto-deleted 30 days after last edit, with a warning in the draft list before expiry.
- The interface states plainly that drafts are unencrypted on the device and readable by anyone with access to that PC (D-145). There are no confidentiality or tamper-proof claims.
- Submitting = an online `save_die_design` by the author with a live session and `dies.designs_edit`. A changed base version stops for a side-by-side review (stale-version conflict). A revoked or expired session cannot submit; the draft stays local until the author signs in again. No quantity, assignment, order or receipt action can be prepared offline.
- Corrupt local drafts use the legacy recovery pattern: show, copy or download the raw payload, never auto-overwrite.
- Manager adoption of another user's draft is **not** included (unlike HERMA D-172).

## 8. Machine profiles (D-185)

- Owner/manager enters every press, finisher and cylinder value manually with MFA. Nothing is preloaded. A design cannot be saved until active press and finisher versions exist.
- The profile form validates types and ranges only. It does not substitute values. Owner acceptance must compare the entered values against the D-040 baseline (317 mm / 980 mm; 200Z 635.0 mm; 190.5–520.7 mm; 558.8 mm software maximum) before production use, because a typo would change the limits for every new design.
- Each publish creates an immutable version. A saved design calculates with its pinned version, so its results never change silently. When a newer version exists, the record shows "Newer machine profile available". An editor previews results under the new version and re-saves to adopt it, recorded in design history.
- The engine still receives plain `PressProfile`/`FinisherProfile` objects, so calculations are unchanged. Only which values are supplied is versioned.
- The legacy UI edits a single press and finisher. Suite keeps that single-active-profile interface initially. The model allows more later through a separate approval.

## 9. Attachments (D-184)

- Private Supabase Storage bucket `die-attachments` with no public access. Downloads use short-lived signed URLs issued to signed-in users.
- Accepted types: PDF, PNG, JPEG and WebP, checked by both extension and file signature (magic bytes) on the server side, up to 20 MB each. Everything else is rejected with a clear message. SVG/AI/EPS/DXF are excluded.
- Upload and archive require `dies.designs_edit`. Replacing a file creates a new version; old versions are kept and can be downloaded. Files are never hard-deleted while the die record exists.
- The legacy `certificate.referenceFile` text and `dielineFilename` readiness check stay exactly as they are (D-040). Uploading a file does not change purchase readiness unless the user also fills that field, so readiness stays identical to legacy.
- Files must be added to the USB backup/restore scope (`backup-storage.mjs` already handles Storage). Changing backup tooling is a separate approved task; existing USB sets are not modified.

## 10. Purchase alerts and orders (D-180, D-181, D-187)

States presented: **Needs ordering → Ordered (expected date, reference) → Overdue (derived) → Resolved** when ordered quantity is fully received. A partial receipt shows the outstanding balance. Cancel or remainder closure needs a reason and goes back to Needs ordering if the need remains. Re-flag (D-187) clears the acknowledgment and shows the alert as new. **No longer needed** stays visible until a purchaser closes it with a reason. The dashboard shows counts for open alerts and overdue orders, plus independent low-stock warnings. Alerts are visible when the app is next opened (D-166).

## 11. Label preset assignment (D-177–D-179, D-186)

- The assignment table is separate from `label_calculator_presets`. Preset version and calculator inputs and results are untouched. Unique constraints make concurrent double-assignment impossible: the second attempt gets a clear "already assigned to preset X" conflict.
- Damaged-plate review screen: plate, preset, reason, quantity before/after and the resulting state (same type stays active / no active plate / switch to another type). After confirmation, one atomic operation runs. An uncertain network result keeps the same `operation_id` for result checking or retry, as `PickForm` does today.
- Archiving an assigned die clears the link in the same audited operation, after showing the affected preset (D-186). A preset without a plate shows "No active plate" and stays fully usable.

## 12. Implementation slices (each needs its own approval)

1. **Parity core:** copy the legacy domain and normalization, port the legacy tests and DD-01–DD-08, run locally. No backend, no UI change. *Implemented locally on 15 December 2026 (`src/domain/die-cut/`): 66 legacy tests unchanged and DD-01–DD-08 engine-level parity pass; Simple-mode readiness is deferred to slice 2.*
2. **Designer port:** Suite designer UI (bilingual, brand-compliant) using an in-memory adapter, with visual and behavior parity review against the legacy app. *Implemented locally on 15 December 2026 (`src/features/die-cut/designer/`, route `#/dies/designer`, lazy-loaded, not yet in navigation): calculator and purchase-specification views, Simple-mode readiness verified (DD-01 Simple), legacy UI test ported. The Library and Machines tabs follow in slice 3. Owner visual parity review and approval of the provisional Danish wording are pending.* *(D-205, 18 December 2026: dies are created design-first. `/dies/new` opens the full designer on the published profiles and then asks for name, WINK number, opening quantity and threshold; the short create form is removed. `/dies/designer` is the same designer for any signed-in user, with "Create die from this design" for `dies.records_manage`; the in-memory adapter and sample machine values are no longer used.)*
3. **Library foundation:** migrations for profiles, die types, design history, movements and permissions; protected profile entry; create/save/archive; database tests (rollback-only) in a fake environment. *Implemented locally on 17 December 2026 as one change (D-191): migration `20261217090000_die_library_foundation.sql` (three permissions, five private tables, append-only evidence triggers, eight security-definer operations with public wrappers), `die_library_foundation.test.sql` passing on the local synthetic PostgreSQL inside a rolled-back transaction, and the screens `#/dies` (library, now in navigation), `#/dies/new` and `#/dies/profiles` (MFA-gated) and `#/dies/designer/:id` (server save with version check). Not applied to hosted Development.*
4. **Plates and alerts:** assignments, damaged-plate flows, alert evaluation and lifecycle. *Implemented locally on 17 December 2026 (D-192–D-195): migration `20261217140000_die_plates_and_alerts.sql` (permissions `dies.plates_operate` and `dies.orders_manage`; assignment, assignment-history, alert and alert-event tables; assign/remove/damaged-plate/correction/acknowledge/close operations; create, archive and threshold rewritten to evaluate alerts, archive clears the preset link). Alerts follow the die threshold only (D-193), so the `trigger` column and the 2→1/1→0 transitions above are not used. Plate actions live on the die record; the Label Calculator shows the plate read-only (D-195). `die_plates_and_alerts.test.sql` and the slice 3 test pass together on the local synthetic PostgreSQL in a rolled-back transaction. Not applied to hosted Development.*
5. **Orders and receipts.** *Implemented locally on 17 December 2026 (D-196–D-198): migration `20261217180000_die_orders_and_receipts.sql` adds the non-protected `dies.receive` permission; `die_orders` (one open per die, `received ≤ ordered`, no delete), append-only `die_order_history` and `die_receipts`; `record_die_order`, `edit_die_order`, `cancel_die_order`, `close_die_order_remainder`, `confirm_die_receipt` (idempotent by request id, refuses more than outstanding) and `list_die_orders` (overdue derived with the Copenhagen date). `die_evaluate_alert` now reopens a returning need as Ordered while the order is open. Guards refuse archiving a die or closing an alert while an order is open (`PRINTLAB_ORDER_OPEN`). Edits keep the ordered quantity strictly above the received quantity; finishing early is an explicit remainder closure. Receipts above the outstanding quantity are refused rather than recorded as a variance. The slice 3, 4 and 5 tests pass together on the local synthetic PostgreSQL in a rolled-back transaction (runner action `die-orders`). Not applied to hosted Development.*
6. **Drafts and attachments:** IndexedDB drafts; Storage bucket and validation; backup-scope review. *Implemented locally on 17 December 2026 (D-199–D-201). Attachments: migration `20261217220000_die_attachments.sql` creates the private `die-attachments` bucket (20 MB; PDF, PNG, JPEG, WebP), `die_attachments` (versions per die and case-insensitive name, no delete) and append-only `die_attachment_events`, a read-only Storage policy for signed-in sessions (no client write policy), and `register_die_attachment` (idempotent by operation id; checks the path `<die>/<operation>.<ext>` and that the stored object's size and type match), `set_die_attachment_archived` (reason, version check) and `list_die_attachments`; die history lists file events. Uploads go through the Edge Function `die-attachment-upload`, which checks `dies.designs_edit`, the 20 MB limit, the extension and the file signature before a service-role upload, then registers with the caller's session and removes the object if registration fails. Downloads use one-minute signed links. Backup already enumerates every bucket, so the backup scope needs no tooling change. The local synthetic PostgreSQL has no Storage, so `scripts/herma-synthetic-storage.sql` adds a minimal `storage` schema stub; the slice 3–6 tests pass together there in a rolled-back transaction (runner action `die-files`). Deno is not installed, so the Edge Function itself was neither type-checked nor run; its shared checking module has Vitest tests. Drafts: IndexedDB database `printlab.die-drafts` in the browser, only for existing dies, keyed to the author's user id, purged 30 days after the last edit with a warning in the last 7 days; `#/dies/drafts` lists them, the record designer saves and opens them (`?draft=`) without the server, and Save submits through `save_die_design` against the draft's base version, stopping for a side-by-side review when the shared record is newer. Not applied to hosted Development; the Edge Function is not deployed.*
7. **Synthetic acceptance:** fake newly created dies and presets on desktop and phone; access, concurrency, recovery and audit evidence. Hosted migrations or persistent fixtures need separate approval. *Local part implemented on 17 December 2026 (D-202): `die_lifecycle.test.sql` (one synthetic die through every workflow, with stock, alert, order, history and the exact audit trail checked) runs with all die tests in the runner action `die-acceptance`; `scripts/test-die-races-local.ps1` runs seven two-session races against a disposable copy of the local synthetic database (receipt retry and double receipt, double preset mount, double damaged plate, double order, same-name uploads, save against archive) and drops it after a pass; a backup test proves the private `die-attachments` bucket and its per-die folders are exported; the die screens show no overflow at 375 px. Results and open findings, including the unverified restore of the Storage read policy, are in `DIE-ACCEPTANCE-CHECKLIST.md`.* *On 17 December 2026 (D-203) the four die migrations were applied to fake Development with their file versions recorded, the die tests passed there in a rolled-back transaction, and `die-attachment-upload` was deployed (denial paths verified). The owner-led run on fake Development is next; production remains untouched.*

## 13. Remaining open items (not decided here)

- Physical verification of manually entered quantities and the source-of-truth transition from Papirlager's die section (D-176). This needs a separate plan.
- Exact bilingual wording of alert and conflict messages; owner review in slice 2/4.
- Whether `dies.designs_edit` holders may also archive files uploaded by others (currently yes).
- Retention of files and history after a die is archived (currently kept indefinitely).
- Bundle size: the designer should be lazy-loaded to avoid growing the existing ~1 MB bundle.
