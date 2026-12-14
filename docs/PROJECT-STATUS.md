# Project Status

## Approved first-release direction — 2026-12-08

Under D-165 the owner approved a phased first release with stock viewing, online/offline Receive/Pick, Label Calculator and Die Cut Designer / Die Library with reconciled Papirlager die records. Backup, restore, module acceptance, production-environment review, hosting review and explicit release approvals remain outstanding. The reserved production project has previously held an approved synthetic rehearsal; older statements below describing it as untouched are historical.

## Latest local checkpoint — task 11 locally verified (2026-11-23)

The substrate catalogue/settings UI, provider adapter, protected audited RPC migration, and database/app regressions are implemented locally. Application tests, lint, build, responsive browser checks and the rollback-only fake-data Development SQL regression pass. The migration was not deployed and Production was untouched.

## Latest checkpoint — 2026-11-20

Task 10's access gate is complete in fake-data Development under D-140 and D-141: everyone signs in for ordinary work, and protected actions require permission and MFA. The unsigned onsite-workstation exception was removed by the owner. The work remains uncommitted; production release and the real owner-led physical-envelope rehearsal remain separately gated.

Last updated: 2026-11-20

## Current phase

Phase 5 Slice 3R-2 is implemented and hosted-validated in the separate fake-data development project. Migration `20261119071612 slice3r_password_reset_workflow`, `username-login` v3, `start-password-reset` v1, and `complete-password-recovery` v1 passed local build/lint/tests, rollback and installed SQL regressions, responsive browser checks, generic failure checks, and a full disposable AAL2 owner-to-user recovery proof. The disposable identities are inactive, permissionless, factor-free, fully Suite-revoked, randomized, and barred until 2126. The complete diff remains uncommitted pending owner review. The reserved production project remains untouched.

## Product identity

- Product name: **PrintLab Suite**
- Supporting line: **Calculate. Prepare. Produce.**
- Interface languages: English and Danish
- Primary device priority: desktop, followed by responsive mobile support
- Product approach: a new, independent application rather than modifying either existing application in place

## Approved

- Official PrintLab brand kit is the visual source of truth.
- The approved HTML prototype establishes the interface direction.
- The suite uses a persistent module navigation model and a production-oriented dashboard.
- The visual system is clean, practical, and operational rather than decorative.
- Both light and dark interface treatments are useful.
- Status information must use colour together with text or an icon.
- PrintLab and Papirlager must remain intact while the suite is designed and built.
- The initial launch supports up to five users on shared Windows PCs, personal PCs, and phones, with onsite and remote access and full application functionality on phones.
- Unsigned ordinary access is limited to eligible onsite company workstations; every remote session requires named-user sign-in.
- Eligible unsigned-access workstations are company-owned or explicitly approved Windows PCs on the onsite company network; personal PCs and phones always require sign-in.
- Named users use PrintLab Suite-managed usernames and passwords. Supabase is the approved initial provider behind migration-ready adapters, and future migration to a company-managed server remains required.
- Registration is closed: the project owner manages account creation, deactivation, permissions, and password resets; signed-in users can change their own passwords.
- Named users sign in with a project-owner-assigned unique username; email is optional account metadata and is not required for sign-in.
- Passwords use a NIST-aligned policy: minimum 15 characters, support for at least 64 characters and passphrases, compromised-password screening, no composition formula, and no routine expiry.
- D-128 implements password screening locally in the trusted server boundary with a versioned common/compromised list plus predictable and expected-context checks. It makes no external screening request and is explicitly not an exhaustive live breach feed.
- D-129 defines owner-managed password reset: direct in-person/known-phone identity verification, immediate session revocation, a once-shown temporary password delivered privately in person or during the verified call, 24-hour-or-first-use expiry, and forced screened replacement before application access.
- The D-129 recovery-only capability issued after first use lasts 30 minutes, is single-use, cannot create ordinary access, and ends with a required fresh normal sign-in.
- D-130 defines lost-factor recovery: owner verification in person or by known phone, immediate session and lost-factor revocation, remaining-factor use where available, recovery-only TOTP enrollment where not, and verified replacement before normal access. The owner uses break-glass when no factor works.
- D-131 defines the owner break-glass pack as a sealed printed one-time envelope, separated from Suite/Git/email/backup media, with a once-shown key, atomic owner session/MFA revocation, forced password/TOTP recovery, and replacement-pack confirmation before normal access.
- D-132 invalidates and replaces lost/damaged/suspected-opened packs through AAL2 when possible; when locked out without a pack, it uses a guided company-controlled provider-administrator recovery and explicitly prohibits any hidden Suite bypass.
- D-133 requires one complete pre-go-live production-pack rehearsal, six-month sealed-pack inspection alongside backup restore, annual full recovery rehearsal, and retesting after provider migration/material recovery changes.
- D-134 approves the full Slice 3R recovery architecture and staged implementation. Break-glass is bound to one fixed initial owner with no in-app transfer; the public endpoint uses the approved 10-per-source/15-minute and 60-total/hour failed-attempt limits; and cross-provider recovery uses the access-deny-first transaction plus safely locked provider-cleanup saga.
- D-135 makes Suite's protected session-revocation boundary the authoritative immediate recovery revocation. A Supabase token may remain until expiry or supported cleanup but must have no Suite data, RPC, protected, operational, refresh, or offline-sync access; physical provider-session deletion is best-effort.
- Password and MFA recovery require direct identity verification, controlled reset or revocation, forced credential replacement or re-enrollment, and security-event logging.
- Named security and administrative events are audited; ordinary operational work may remain under a shared/general identity without individual attribution.
- Audit access is separately assignable for viewing and export; individual audit events are immutable through the application for every user.
- The project owner initially holds every protected permission, each of which remains independently assignable; formula editing and approval/activation remain separate.
- There is no second human recovery administrator at launch; a secure non-user-dependent owner-account recovery method is required.
- Owner emergency recovery uses a company-owned one-time-use break-glass pack stored outside the application and Git; use revokes sessions, resets owner credentials, logs the incident, and requires pack replacement.
- MFA enrollment is mandatory for named accounts used remotely and for accounts with protected permissions; unsigned ordinary onsite access does not require MFA.
- Named sessions have no automatic inactivity or overall timeout and no time-only MFA re-prompt; explicit or security-driven events end sessions.
- Users can view and revoke their own active sessions; the project owner can revoke any user's sessions; deactivation and credential-recovery events revoke all affected sessions.
- MFA uses authenticator-app TOTP without SMS or custom recovery codes; an optional second authenticator factor is allowed.
- The access and security requirements baseline is sufficient for current discovery. Remaining implementation details are deferred to operating policy and Phase 4 architecture review.
- The project owner is the operational authority for existing PrintLab calculations and confirms they are the authoritative no-change migration baseline.
- Five live Label Calculator cases are approved as the initial regression baseline, including the existing negative-waste output in the multi-design case.
- The die-cut stop indicator is limited to Flowpack and Candy Jar and means final job length minus 15 m; reaching it tells the operator that 15 m remain.
- Five live Flowpack cases are approved as the initial regression baseline, with the deployed row-level die-cut-stop display mismatch explicitly excluded.
- Candy Jar requires a new derived output showing how many kilograms the printed foil is sufficient for, calculated from final clicks without changing existing jar calculations.
- Candy Jar accepts only positive whole-number quantities; the deployed fractional-input behavior is an excluded legacy mismatch.
- The complete configured Candy Jar matrix is approved as the initial regression baseline, including all 14 overrides, both fallback paths, boundaries, validation, and the derived foil-capacity output.
- Roll Length is approved as a general multi-core-size calculation with both core-input modes, exact geometry behavior, validation, and rounded explanatory values.
- Corona & UV is approved with all 99 configured substrate/coating/surface combinations at 15 m/min, 132 speed-boundary combinations, representative cases U-01 through U-06, and explicit `0–40 m/min` input in `0.5` increments.
- The approved user-facing name for the die-design module is Die Cut Designer; legacy source identifiers remain unchanged where they identify existing code.
- Die Cut Designer representative geometry, purchase, persistence, and phone workflows are characterized at the pinned legacy source revision and approved as the no-change migration baseline under D-040.
- Papirlager public and administrative workflows have an initial read-only inventory covering stock categories, fields, movements, QR processing, low-stock/order handling, history, and users; no operational data was changed.
- Media inventory will preserve whole-roll counts and record metres per roll from each purchase order or receipt group. Available metres are summed across those groups; individual identities and partial-roll tracking remain excluded initially.
- Different full-roll lengths may coexist for one substrate and must remain separate stock groups while contributing to combined substrate totals.
- Media picking automatically uses the only available length group or requires the operator to choose the actual full-roll length when multiple groups exist.
- Media receipt requires confirmation of actual roll quantity and metres per roll before stock increases, with ordered-versus-actual differences retained.
- Media low-stock warnings use a project-owner-editable full-roll count per substrate; total metres remain informational and do not trigger the warning.
- Initial supplier purchasing remains external; Suite will alert the project owner and track a pending order after it is placed, without automatically contacting the supplier.
- Pending media orders have approved core fields for rolls, metres per roll, order and delivery dates, optional supplier/reference/notes, and calculated total metres; saving does not add stock.
- Inventory email events, suppression, delivery reminders, overdue digest, and receipt-variance behavior are approved. Recipients must be configurable from the initial release through protected audited settings.
- Multiple notification recipients and per-recipient event subscriptions are approved; substrate- and category-specific routing are excluded initially.
- Pending media orders have approved awaiting, partial, received, overdue, and cancelled states with audited edit, receipt, cancellation, and close-remainder actions.
- Material Inventory contains substrates and coatings/adhesives; die cuts and their physical/technical records belong only to the Die Cut Designer / Die Library.
- Die migration will be staged with Papirlager unchanged and authoritative through offline-file reconciliation; Suite authority and ending operational use of Papirlager's die section require later explicit approval.
- Identical physical dies use one shared usable-quantity record: one working die plus any new spares. Damaged dies are immediately discarded through an audited decrement; individual asset and repair tracking are excluded initially.
- Each die has an editable usable-quantity reorder trigger with persistent in-app and configurable email alerts at or below the threshold.
- Lak & Lim tracks full containers plus kilograms per container, derives total kilograms, and uses an editable full-container low-stock trigger; partial opened-container contents are excluded initially.
- Each Lak & Lim product has one fixed kilograms-per-container value; multiple container-size groups are not required.
- Substrates and Lak & Lim use separate product-level Receive and Pick QR workflows with exact pre-commit confirmation; die cuts are excluded from material QR scanning.
- Material Inventory includes an embedded stable QR generator with preview/test, PNG/PDF output, safe reprinting, and protected audited code replacement.
- Manual material corrections are protected append-only movements with required reasons, exact group/product targeting, non-negative validation, and a separately assignable permission held by the project owner initially.
- Inventory movement history is append-only, server-side, paginated/filterable, CSV-exportable to authorized users, backed up, and archivable without a destructive Clear history action; exact retention and infrastructure remain deferred.
- Ordinary users may view/search inventory movements; CSV export uses a separate protected permission held by the project owner initially and every export is audited.
- Each substrate and Lak & Lim product has one fixed storage location shared by all groups/containers; per-item and multi-location tracking are excluded initially.
- Each substrate product has one fixed width; future widths create separate same-name product records with independent stock, thresholds, QR codes, orders, and history.
- Evidence-based substrate master and receipt-group fields are approved, including conditional film versus self-adhesive specifications and derived metres/m²; shipment-only and individual-roll identifiers are excluded.
- Different supplier constructions remain separate substrate products, optionally sharing a reporting category but never merged operationally.
- Planned jobs do not reserve substrate stock; full-roll quantity changes only when a physical Pick movement is confirmed.
- Picked substrate rolls remain in the print room to climatize and never return to available warehouse stock; post-pick usage is outside the full-roll model.
- Pick history is the only required record of print-room transfer; no separate climatization list, timer, readiness state, balance, or job link is required initially.
- Material Inventory includes a protected physical Stock count workflow with group/container counting, difference review, and append-only corrections only where counts differ.
- Inventory and Die Library use central Suite accounts and separately assignable permissions; Papirlager credentials and its independent user list do not migrate.
- Material migration uses owner-provided offline files, a non-authoritative Suite test copy, physical reconciliation, a separately approved manual operational freeze/export, owner-approved Suite authority, and rollback readiness before separate approval to end Papirlager use.
- Existing Papirlager movements will migrate as labelled read-only legacy history when reliably exportable, otherwise as a protected dated CSV archive; they do not establish opening stock.
- Tested Suite QR labels replace active Papirlager labels only at approved cutover; legacy mappings remain protected for rollback and are not accepted by Suite.
- The consolidated initial Papirlager / Material Inventory functional baseline is approved under D-075. This does not authorize implementation architecture, migration, operational labels, cutover, or changes to Papirlager.
- The dashboard is approved as an action-first operational overview under D-076, with directly linked attention items ahead of general totals.
- Low stock with an active order remains visible at reduced urgency with physical stock and order context; overdue open orders return to high urgency under D-077.
- Dashboard attention uses approved Urgent, Needs attention, and Being handled levels with overdue/oldest-first sorting and accessible status cues under D-078.
- Ordinary users may see operational dashboard attention, while direct actions and protected details retain their existing permissions under D-079.
- Dashboard data loads on entry, refreshes after relevant actions/tab return and every 60 visible seconds, supports manual refresh, and exposes stale-data failures under D-080.
- The prototype quick calculator is excluded from the production dashboard; contextual shortcuts open the complete approved workflows under D-081.
- A secondary five-event operational recent-activity feed is approved under D-082, with accurate shared-session attribution, protected-event exclusion, and links to full history.
- Dashboard summary is limited to actionable Urgent, Needs attention, and Being handled counters that filter the exact item groups; decorative general totals are excluded under D-083.
- Dashboard items cannot be dismissed or snoozed; they resolve through source workflows, including authorized audited receipt-variance review, under D-084.
- Phone and desktop dashboards keep operational parity; phones use a single-column priority flow with prominent scanning and direct touch actions under D-085.
- The initial dashboard is consistent and non-customizable across users/devices, with only permission and responsive adaptations under D-086.
- A successfully refreshed empty attention list produces an explicit all-clear state; stale data can never claim all clear under D-087.
- Dashboard operational day boundaries and timestamps use Europe/Copenhagen consistently for onsite and remote users under D-088.
- The consolidated initial dashboard functional baseline is approved under D-089; technical query, event, cache, backend, and deployment implementation remain unselected.
- PrintLab Suite is completely independent from PrintLab and Papirlager under D-090: source inspection and isolated code reuse are allowed, as are owner-provided offline migration files, but runtime connections, synchronization, shared services, and legacy edits are prohibited.
- PrintLab Suite is the sole authority for every record inside its boundary under D-091; offline-imported records become independent Suite data without legacy lookups or availability dependencies.
- Offline migration is owner-initiated, validated, previewed, reconciled, explicitly approved, evidenced, and accompanied by step-by-step non-technical guidance under D-092.
- Opening imports may be discarded/rerun only before live Suite dependency; afterward errors use truthful append-only corrections under D-093.
- Copied legacy modules retain exact source provenance, approved differences, and regression evidence and never auto-update under D-094.
- All production Suite code must follow the approved organization, explanation, documentation, test, and handoff standard in `DEVELOPMENT-STANDARDS.md` under D-095.
- The consolidated legacy-independence, offline-migration, copied-code, and developer-maintainability baseline is approved under D-096.
- The first release target is the Operational Inventory MVP under D-097: Suite foundation, substrates/Lak & Lim inventory, orders/email/QR/history/counts/corrections, action dashboard, and guided offline migration; calculators and Die Cut Designer/Die Library remain approved later releases.
- The MVP exposes only completed inventory functionality and real environment-appropriate data; deferred modules, die/calculator dashboard content, placeholders, simulations, and legacy-app links/handoffs are excluded under D-098.
- The MVP has an approved evidence-based functional go-live gate under D-099 covering five-user/device access, complete inventory workflows, permissions, QR/email/dashboard/history/import, concurrency, accessibility, restore proof, and explicit owner acceptance.
- The MVP quality gate under D-100 blocks stock/audit/access/restore/security/core-workflow defects, permits only explicitly accepted minor issues, and sets practical response, dashboard, and email-delivery targets.
- The consolidated Operational Inventory MVP scope and release-readiness baseline is approved under D-101; architecture, implementation evidence, owner acceptance, and go-live approval remain outstanding.
- PrintLab Suite will be one responsive browser-based desktop/mobile web application under D-102; native apps and required PWA installation are excluded.
- The MVP supports offline capture/sync of Receive and Pick only under D-103, with visible pending state, unique operation IDs, atomic server validation, and explicit conflict handling; administrative/stock-control actions remain online-only.
- React, TypeScript, and Vite are approved for the portable static responsive frontend under D-104; SSR and a persistent Node frontend server are excluded, and compatible Simply.com hosting remains possible.
- Managed Supabase is approved initially for PostgreSQL, Auth/TOTP, protected storage, and trusted functions under D-105, with RLS/atomic workflows, versioned local migrations, independent recovery evidence, and provider adapters for future company-server migration.
- Under D-126, the existing blank hosted `PrintLab Suite` Supabase project is reserved as production and must remain untouched throughout Slice 2.
- A separate hosted `PrintLab Suite Development` project in the `PrintLab` organization and Frankfurt region is approved for fake-data development and database/policy testing because Docker cannot be installed on the current Windows computer.
- Username-first login is preserved through an isolated trusted Supabase Auth adapter under D-107; optional email is separate, passwords remain only in Auth, registration is closed, TOTP/recovery/audit rules remain enforced, and future provider replacement is contained.
- Offline movements retain named/shared-session attribution but remain provisional until the server reauthorizes current identity, permission, context, and stock under D-108; revoked/conflicting actions are reviewed rather than accepted or lost.
- Brevo is approved as the initial replaceable transactional provider under D-109, using a Suite-owned idempotent outbox, delivery webhooks/status, visible retryable failures, separated sender domain, and staging recipient controls.
- Vercel is approved as the initial static frontend host under D-110, with portable output, staging-safe previews, separated environments, explicit tested-build production promotion, and independent frontend rollback.
- D-111 limits Vercel to its official 14-day Pro trial for final hosted acceptance after local validation, prohibits Hobby for company use, requires migration to the company host before expiry, and prohibits adding a payment method under the approved zero-recurring-cost path.
- D-112 selects free company-controlled local database and Storage exports instead of paid Supabase backup/PITR; final implementation/runbook evidence remains required before production.
- D-113 makes backup owner-initiated rather than automatic: run it after each working day with operational changes and before risky imports/migrations/configuration or platform moves, with explicit complete-set success/failure and guided first restore.
- D-114 retains four complete weekly-separated backup sets per month for six rolling months, capped at 24, with safe expiry only after a successful replacement and inventory check.
- D-115 stores retained backups only on a designated removable USB drive, requires complete-write verification before deleting temporary PC files, and records the remaining single-drive failure/loss risk.
- D-116 encrypts retained USB backups, keeps the password/recovery key separately in company custody and outside code/data systems, and requires encrypted recovery verification before go-live.
- D-117 requires an isolated successful full restore before go-live and every six months afterward, with recorded evidence and immediate corrective retesting after failure.
- D-118 preserves valid backups after a failed run, reports safe corrective guidance, requires retry, and keeps Suite operational rather than automatically locking production work.
- D-119 identifies the designated USB through both its label and stable unique identity, fails safely on mismatch, and keeps its exact secure company storage location and custody secrets out of Git and application records.
- D-120 selects free built-in protected Supabase technical monitoring with user reference IDs, sanitized diagnostics, separation from audit/history, and deduplicated Brevo alerts to configurable recipients for critical failures.
- D-121 retains technical events for 90 days with a hard 10,000-event cap, removes oldest noncritical entries first, and strictly excludes operational/audit/outbox/backup evidence from that cleanup.
- D-122 defines Warning for successful degradation, Error for safe isolated failure, and Critical for integrity/security/core-availability/recovery risk, with trusted classification and immediate deduplicated Critical alerts only.
- D-123 limits sanitized technical-log view/export to the protected Technical integrations permission, gives ordinary users only safe reference messages, keeps events read-only, and audits protected access without merging other permissions.
- D-124 emails the first Critical incident immediately, groups identical repeats for 30 minutes, sends one four-hour unresolved reminder and one confirmed-recovery notice, and uses deterministic outbox identities to prevent duplicate logical emails.
- D-125 requires rereading and following the implementation plan and governing records before every development task, prohibits invented requirements or silent deviations, and requires project-owner approval plus record updates before material uncovered cases are implemented.

## Prototype coverage

The current prototype demonstrates the intended visual relationship between:

1. Dashboard and production overview
2. Calculation tools
3. Material inventory
4. Die library
5. Barcode or stock scanning

Its values, sample records, formulas, actions, and workflows are illustrative. They must not be treated as validated production requirements.

## Not yet approved

- Final module list and names
- Additional calculator modules or later production examples beyond the six approved initial regression baselines
- Remaining operational inventory schema extensions, QR encoding, scanner/camera implementation, and offline/error-recovery architecture beyond the approved Slice 2 foundation
- Detailed Die Library implementation mapping beyond the approved Die Cut Designer baseline and initial usable-quantity lifecycle
- Security implementation and remaining operating details, including provider configuration, device recognition, recovery code/runbook implementation, session metadata, and audit retention/export/storage controls
- Exact offline export/import packaging, reconciliation procedure, and independent cutover/rollback operation
- Exact production environment configuration, deployment procedure, backup tool implementation, and owner runbooks
- Suite-wide reporting beyond the approved inventory movement-history viewing/export rules

## Immediate next milestone

Slice 3R-1 is implemented, applied only to `PrintLab Suite Development`, and verified by the installed SQL regression plus security/performance/health advisors. Security reported only the existing intentional protected-RPC and D-128 provider-option warnings; performance reported expected unused-index information in the nearly empty development database; health was clear. Review the final diff and evidence, then explicitly approve commit/push if accepted. Production remains at zero migrations and zero public tables; publish, deployment, and Slice 3R-2 remain separately gated.

