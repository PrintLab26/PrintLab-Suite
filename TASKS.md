# Operational Inventory MVP tasks

Based on `docs/IMPLEMENTATION-PLAN.md` and the recovery plan. Checkboxes indicate completion only where the current checkpoint is clear; partially implemented work remains unchecked. Dependencies name prerequisite tasks, not permission to bypass project approval gates.

1. [x] Establish the responsive bilingual application shell. (Slice 1)
2. [x] Establish the development database and trusted data foundation. (Slice 2; depends on 1)
3. [x] Implement the initial named-user access and administration foundation. (Slice 3 foundation; depends on 2)
4. [x] Prove the recovery provider operations. (Slice 3R-0; depends on 3)
5. [x] Add recovery state and database access gates. (Slice 3R-1; depends on 4)
6. [x] Implement and validate password recovery in development. (Slice 3R-2; depends on 5)
7. [x] Complete and validate lost-authenticator recovery, including both factor branches and owner protection. (Slice 3R-3)
   Both recovery branches, owner protection, and race checks passed in development using fake accounts.
   Replacement authenticator retries and uncertain recovery-start warnings were fixed and tested.
8. [x] Implement and validate the owner break-glass pack and recovery flow. (Slice 3R-4; depends on 7)
   Development now has the rate-limited sealed-pack lifecycle, access-deny-first cleanup, forced password/TOTP replacement, and confirmed replacement pack.
   Database/API/browser replay, race, limit, provider-failure, log, and cleanup checks passed with fake data; Production remains untouched.
9. [x] Write and rehearse recovery and provider-administrator runbooks. (Slice 3R-5; depends on 8)
   Added Development recovery and administrator procedures, audited deny-first recovery and controlled retry, with fake-owner rehearsal evidence.
   Fixed immediate compromised-pack invalidation and verified failure, replay, retry race, responsive recovery and cleanup; Production remains separately gated.
10. [x] Complete the named access gate and protected-action MFA tests. (Depends on 3, 9; revised by D-141)
    Removed unsigned workstation access; ordinary operations now require a named account on every device and network.
    Development tests verified anonymous denial, password-only ordinary access, protected-action MFA, and fake-user cleanup.
11. [x] Add substrate product records and settings. (Slice 4; depends on 2, 10)
    Added bilingual searchable substrate records and protected create, edit, archive and restore settings, with fixed width and version checks.
    Application checks and rollback-only Development database permission, audit and boundary tests passed; the migration is not deployed.
12. [x] Add coating and adhesive product records and settings. (Slice 4; depends on 2, 10)
    Added bilingual searchable product records with protected creation, editing, archiving and restoration; container weight is fixed per product.
    Application tests, lint, build and rollback-only Development database authorization, audit and version checks passed; migration remains undeployed.
13. [x] Add roll-length groups and package quantities. (Depends on 11, 12)
    Connected the existing stock model to the catalogues, showing separate full-roll lengths and full-container quantities without inventing stock.
    Tests and Development-backed browser checks passed; stock changes remain in the later Receive, correction, count and import workflows.
14. [x] Show stock totals, low-stock thresholds, and read-only history. (Depends on 13)
    Added stock totals and threshold indicators, plus filterable, paginated read-only movement history with actor names.
    Application tests and Development database access checks passed; a signed-in browser verified 22 labelled synthetic movements and filters.
15. [x] Add online Receive movements with receipt variance. (Slice 5; depends on 13)
    Added online substrate and coating receipts with minimum order linkage, variance review and immutable receipt history.
    Application and rollback database tests passed; a signed-in Development receipt verified stock and order snapshots.
16. [x] Add online Pick movements with roll-length selection. (Depends on 13)
    Added confirmed one-item substrate and coating Picks, selecting the actual roll-length group when needed.
    Application and rollback database tests passed; a signed-in Development Pick verified stock and history.
17. [x] Add protected stock corrections. (Depends on 14)
    Added MFA- and permission-protected corrections with reason, stale-count checks and append-only movement history.
    Application and database tests passed; an MFA-authenticated Development correction verified stock and history.
18. [x] Add the physical stock-count workflow. (Depends on 17)
    Added protected count review and atomic confirmation, retaining count scope and unchanged rows alongside correction references.
    Application and database tests passed; an MFA-authenticated Development count verified changed and unchanged stock.
19. [x] Add material QR generation, labels, and replacement. (Depends on 11, 12)
    Added protected, audited QR pair generation and replacement, labelled PNGs, test scans, and a printable sheet.
    Application and Development database tests passed; synthetic labels were generated, replaced, scanned, and previewed for printing.
20. [x] Add QR scanning and movement confirmation. (Depends on 15, 16, 19)
    Added camera and scanner input with explicit Receive/Pick review and server-side active-code checks.
    Scanner-input movements and database checks passed; owner deferred real phone-camera testing to task 36.
21. [x] Prove stock operations handle concurrent and duplicate requests safely. (Depends on 15–18)
    Tested simultaneous duplicate movements, last-roll picks, stale corrections and duplicate or stale physical counts.
    Fixed stale-conflict timeouts; Development tests passed and temporary test accounts were disabled and stripped of access.
22. [x] Add the offline Receive/Pick queue and cached app support. (Slice 6; depends on 20, 21)
    Added session-bound local snapshots and pending Receive/Pick entries, with cached shell assets and explicit provisional status.
    Headless synthetic offline capture and browser-restart tests passed; server synchronization and conflict handling remain task 23.
23. [x] Add offline synchronization, conflict review, and retry. (Depends on 22)
    Added session-checked automatic and manual synchronization, retained conflicts, retry and protected audited cancellation.
    Synthetic browser and Development database checks passed; temporary accounts were disabled and one labelled receipt was retained.
24. [x] Add purchase orders and delivery status tracking. (Slice 7; depends on 15)
    Added protected order registration, edits, delivery states, retained history, cancellation and remainder closure.
    Rollback database and synthetic Development browser checks passed; temporary accounts were disabled and stripped of access.
25. [x] Add configurable notification recipients. (Depends on 10)
    Added MFA-protected recipient settings with independent event subscriptions and audited changes.
    Rollback database and synthetic Development browser checks passed; the temporary account was disabled and stripped of access.
26. [x] Add the email outbox and replaceable Brevo adapter. (Depends on 24, 25)
    Added inventory email queueing, replaceable provider delivery, authenticated status events and protected uncertain-send review.
    Rollback database and Development fake-provider integration checks passed; no real email was sent.
27. [x] Add the operational attention dashboard and refresh behavior. (Depends on 14, 24)
    Added priority counters, stock and order attention, protected variance review, recent activity and stale-aware refresh.
    Rollback database and synthetic Development browser checks passed; the temporary account was disabled and stripped of access.
28. [x] Add protected technical-event viewing and alerts. (Depends on 10, 26)
    Added protected event viewing and export, separate technical recipients, incident review, and grouped outbox alerts.
    Rollback database and MFA headless checks passed; the temporary account was disabled and email delivery remains off.
29. [x] Add offline-file import validation and preview. (Slice 8; depends on 11–14)
    Added owner-only CSV mapping and temporary preview with validation and duplicate or unmapped row flags.
    Synthetic local and headless checks and Development rollback security tests passed; the owner binding was unchanged.
30. [x] Add physical reconciliation and owner approval for imports. (Depends on 18, 29)
    Added owner-approved physical reconciliation, protected source/evidence retention, and pre-live withdrawal with recorded reversals.
    Development rollback, authenticated browser and overlapping withdrawal/order checks passed; temporary accounts were disabled and the owner restored.
31. [x] Add legacy-history import or protected archive support. (Depends on 29)
    Added a dated, owner/MFA-protected read-only CSV archive for legacy Papirlager history, without changing stock.
    Rollback database and authenticated headless upload/download checks passed; the owner was restored and the test account disabled.
32. [x] Add QR replacement mapping and cutover rehearsal. (Depends on 19, 30)
    Added inactive migration QR staging, protected legacy mapping/artifacts, synthetic rehearsal, and separately confirmed owner activation.
    Development rollback and synthetic headless checks passed; physical printing and phone scanning remain for task 36.
33. [x] Write the owner-facing import and cutover guide. (Depends on 30–32)
    Added an owner guide for import, reconciliation, protected history, QR rehearsal, and cutover safeguards.
    Checked the guide against current screens and prerequisites; all 101 application tests passed.
34. [x] Build the manual USB backup tool and guide. (Slice 9; depends on 2; D-154 permits unencrypted backup files)
    Added the owner-run backup tool, retention safeguards and recovery guidance for unencrypted designated USB media.
    A coordinated fake-Development backup and USB verification passed; production recovery approval remains separate.
35. [x] Rehearse a complete isolated backup restore. (Depends on 34)
    Restored the same fake-Development backup to isolated targets, verifying permissions, Storage, sign-in, MFA and representative workflows.
    The updated guarded restore and 26 focused local tests passed; production integration and release checks remain separate.
36. [ ] Run the MVP device, security, inventory, offline, in-app alert, and import acceptance checks. (Depends on 10, 21, 23, 26–28, 32, 35; D-166 removes operational email acceptance)
    Reminder: test QR camera scanning on the owner's phone when the app is ready for real testing.
    Partial synthetic checks are recorded in docs/operations/MVP-ACCEPTANCE-EVIDENCE.md; full acceptance remains outstanding.
    Protected history CSV export, rollback security checks and authenticated synthetic browser download passed in Development.
    Development public signup is disabled and synthetic owner-controlled creation passed; eventual acceptance/production configuration still needs verification.
37. [ ] Prepare the hosting and company-host migration checklist. (Depends on 36)
38. [ ] Obtain explicit owner go-live approval and separately approve production release. (Depends on 9, 33, 35–37)
