# Project Memory

Last updated: 2026-11-19

## Current project phase

Phase 5 Slice 3R-2 is implemented and hosted-validated in the fake-data development project after the committed and pushed Slice 3R-1 checkpoint. It now covers owner AAL2 reset initiation, immediate Suite revocation, once-only temporary-password reveal, 24-hour/first-use enforcement, a 30-minute recovery-only capability, screened replacement, replay denial, and fresh sign-in. The complete diff remains uncommitted pending owner review; production remains untouched.

## Approved product identity

- Product: **PrintLab Suite**
- Supporting line: **Calculate. Prepare. Produce.**
- Languages: English and Danish
- Device priority: desktop first, with responsive support

## Approved visual direction

PrintLab Brand Kit v1.1 is the visual source of truth. Preserve the approved HTML prototype's operational, production-focused interface direction, including its graphite and cyan brand expression, clear hierarchy, compact density, responsive behaviour, and light/dark treatments.

## Approved access direction

- All users may access all ordinary operational features.
- Routine operational access will not be divided into operator and manager permission tiers.
- A shared/general user identity is acceptable; individual attribution is not required for saved calculations, stock corrections, or configuration changes.
- Ordinary operational use opens without sign-in on company workstations.
- Unsigned ordinary operational access is limited to eligible onsite company workstations.
- An eligible onsite company workstation is a company-owned or explicitly company-approved Windows PC connected to the onsite company network.
- Personal PCs and phones always require named-user sign-in, including onsite use.
- Every remote session requires a named-user sign-in, including remote access to ordinary operational features.
- PrintLab Suite manages its own named usernames and passwords rather than using an existing company identity provider.
- Supabase is the preferred initial authentication provider, pending Phase 4 architecture review.
- Authentication must retain a practical future migration path to a company-managed server.
- Public self-registration is disabled.
- The project owner creates and deactivates named-user accounts, assigns permissions, and can initiate password resets.
- A `users.manage` user cannot deactivate their own account; the final active `users.manage` holder cannot be deactivated or lose that permission.
- Removing `users.manage` from the acting owner requires another active `users.manage` user with a verified authenticator-app factor. Other protected permissions remain independently assignable.
- Signed-in users can change their own passwords.
- Named users sign in with a unique project-owner-assigned username rather than an email address.
- Email is optional account metadata for recovery or contact and is not required for sign-in.
- Passwords require at least 15 characters; at least 64 characters, spaces, and passphrases are supported.
- Character-composition formulas are not required, and new or changed passwords are checked against common, expected, and known-compromised values.
- D-128 performs account-creation screening locally inside the trusted server boundary with a versioned common/known-compromised list, predictable-pattern checks, and expected PrintLab/company/user context. No external password-screening request is made, and the local list is not represented as an exhaustive live breach feed.
- D-129 resets passwords only after direct in-person or known-phone identity verification. Reset immediately revokes all sessions; Suite shows the owner a temporary password once; the owner delivers it privately in person or during that call; it expires after 24 hours or first use and forces a screened replacement before application access.
- After first use of the D-129 temporary password, the one-use recovery capability lasts 30 minutes, permits only password replacement, creates no ordinary Suite session, and requires a fresh normal sign-in after success.
- Slice 3R-2 development deployment is migration `20261119071612 slice3r_password_reset_workflow` with `username-login` v3, `start-password-reset` v1, and `complete-password-recovery` v1.
- Never create an Auth test fixture with credential-bearing SQL. The first 3R-2 disposable fixture exposed one synthetic password to the provider PostgreSQL statement log; it was immediately randomized, deactivated, session-revoked, factor-cleared, and banned. Future fixtures must use the trusted Admin Auth boundary.
- D-130 recovers a lost MFA factor only after owner verification in person or by known phone. It revokes all sessions and the lost factor, uses another verified factor if available or otherwise permits only recovery TOTP enrollment, and requires verified replacement before normal access. An owner with no working factor must use break-glass.
- D-131 uses a sealed printed one-time owner break-glass envelope kept outside Suite, Git, email, and the backup USB. The once-shown key has only a non-reversible verifier in Suite; use invalidates it, revokes owner sessions/MFA, forces a new screened password and TOTP, and requires a printed replacement pack before access resumes.
- D-132 replaces a lost/damaged/suspected-opened pack through protected AAL2 invalidation when the owner still has access. A locked-out owner without a pack uses a guided company-controlled provider-administrator recovery; if that is unavailable, provider/company infrastructure support is required. Suite has no hidden bypass.
- D-133 requires a complete pre-go-live production-pack recovery rehearsal, sealed-pack inspection with each six-month backup restore, an annual full rehearsal, and another full rehearsal after provider migration or material recovery changes. Every full test ends with a replacement pack.
- Passwords do not expire routinely; changes are required after suspected compromise or a project-owner-initiated reset.
- The project owner directly verifies identity before a password or MFA reset.
- Password resets use a single-use temporary password delivered through a separate trusted channel and force a change at the next sign-in.
- Lost MFA factors may be revoked only after identity verification; replacement enrollment is required before access that requires MFA resumes.
- Password-reset and MFA-recovery events are security-audited.
- Named security and administrative audit records cover sign-in attempts, account and permission changes, recovery events, formula edits and activation, system configuration, and technical integrations.
- Audit records include a timestamp, action, result, affected target, and named actor or attempted account identifier where available.
- Ordinary operational work remains eligible for the shared/general identity without individual employee attribution.
- MFA enrollment is mandatory for named accounts used remotely and for all named accounts with protected permissions.
- Unsigned ordinary access on eligible onsite company workstations does not require MFA.
- Named sessions do not expire or lock automatically because of inactivity or total elapsed time.
- No fresh MFA challenge is required solely because time has passed within an authenticated session.
- Sessions end through explicit logout, account deactivation, credential recovery, break-glass recovery, administrator revocation, or another security-driven revocation.
- Named users can view and revoke one or all of their active sessions; the project owner can view and revoke any user's sessions.
- Account deactivation, password reset, MFA reset, and break-glass recovery revoke all affected sessions.
- Lost devices require immediate manual session revocation, and session creation and revocation are security-audited.
- MFA uses authenticator-app TOTP; SMS is not used.
- Users may enroll a second authenticator-app factor as an optional backup.
- Custom MFA recovery codes are not implemented. Ordinary users use owner-managed recovery, and the project owner uses the break-glass pack.
- MFA factor enrollment, removal, and reset are security-audited.
- Protected administration requires separate access.
- The project owner can create users and assign their permissions.
- Named users can sign in for both ordinary operational features and permitted protected functions; sign-in remains optional for ordinary operations and required for protected functions.
- Protected permissions are assigned separately for user and permission management, system configuration, technical integrations, production-formula management, and audit access.
- Formula editing and formula approval/activation are separate permissions; editing alone cannot make a formula operational.
- One trusted user may initially hold both formula permissions, which remain independently assignable for future two-person control.
- Production-formula changes and technical administration remain protected activities.
- Audit access allows viewing and exporting audit records but not editing or deleting individual events.
- The project owner initially holds audit access and may assign it independently.
- Individual audit events are immutable through the application for every user, including the project owner.
- At initial launch, the project owner holds all protected permissions: user and permission management, system configuration, technical integrations, formula editing, formula approval/activation, and audit access.
- All protected permissions remain independently assignable; initial ownership does not merge formula editing with approval/activation.
- No second trusted person acts as a recovery administrator at initial launch.
- A secure owner-account emergency recovery method that does not depend on another PrintLab Suite user is required.
- Owner-account emergency recovery uses a company-owned, one-time-use break-glass pack stored securely outside the application, application data, and Git.
- Break-glass use revokes owner sessions, resets the owner password and MFA, creates a security audit event, and requires immediate replacement of the recovery pack.
- Recovery secrets must never be stored in Git.

## Approved initial user and device scope

- The initial launch supports up to five users.
- Initial devices are shared Windows PCs, personal PCs, and phones.
- Access is required both onsite and remotely.
- Phones must support the full application, not only selected mobile workflows.
- Protected functions retain their authentication and permission requirements across all devices and locations.
- Username change rules, password rate limiting, technical workstation/network recognition, device-management expectations, supported browser/operating-system versions, remaining session metadata, and audit export/retention/integrity controls remain for operating policy and architecture review. D-129 through D-133 resolve the recovery details previously listed here.

## Protected legacy applications

- Existing PrintLab application: do not modify.
- Existing Papirlager application: do not modify.
- Any integration or migration must be separately reviewed, explicit, and reversible.

## Approved calculation authority and baseline

- The project owner is the operational authority for the existing PrintLab calculations.
- Existing calculations are confirmed to be running correctly and must not be changed during migration.
- Formulas, lookup tables, constants, exceptions, units, tolerances, rounding, warnings, outputs, and edge cases must be preserved.
- Real examples are required as migration-parity evidence, not for redesign or optimization.
- Mismatches are reported and current behaviour is preserved unless the project owner explicitly approves a separate correction.

## Completed

- Greenfield product approach selected.
- Product identity and brand source approved.
- Interactive static HTML prototype established and approved as the visual foundation.
- Repository milestone tagged `design-approved-v0.1` on `main`.
- Local project guidance, discovery queue, change log, and preview script added.
- Reviewed and installed a two-level Codex skills system: reusable user-level skills plus three repository-specific PrintLab review/testing skills.
- Added explicit migration rules requiring imported operational functionality and calculations to preserve verified existing behaviour.
- Implemented Slice 1 locally with React/TypeScript/Vite, strict lint/type/build checks, four passing shell tests, typed English/Danish catalogues, persisted light/dark themes, portable hash routing, and accessible responsive desktop/mobile navigation.
- Preserved `dist/` as the protected approved prototype, configured generated application output in `build/`, reused unchanged Brand Kit v1.1 runtime assets in `public/`, and documented the frontend module/dependency boundaries.
- Verified the Slice 1 shell in a real browser at `1019 × 883` and `390 × 844` with clean console output, no phone horizontal overflow, responsive navigation, language/theme switching, and keyboard skip focus.
- Approved D-128 and locally implemented a free portable password screen, authenticated owner-only account-creation function, atomic Suite profile/permission finalization, Auth cleanup on finalization failure, bilingual responsive form, and local regressions without touching hosted projects.
- Completed an initial read-only source inventory of the six active calculators in `Madfox88/PrintLab-App` at commit `3d4ca9bf7181d08f15926e3b471812799d481cbc` and recorded it in `docs/PRINTLAB-CALCULATOR-INVENTORY.md`.

## Provisional

The static prototype's sample records, metrics, and any behavior not explicitly approved remain illustrative. Production service values, physical custody details, exact recipient addresses, and later calculator/die implementation remain gated. The Operational Inventory MVP requirements and local implementation architecture are approved only to the extent recorded in current decisions and `docs/IMPLEMENTATION-PLAN.md`.

## Current task

Prepare Slice 3R-1 locally: implement the approved provider-neutral recovery state and database gates, then validate allowed/denied, expiry, one-time, concurrency, and secret-exclusion behavior before any hosted application. Production, commit, push, publish, and deployment remain separately gated.

## Known blockers

- Production operating values and external configuration remain gated, but they do not block the approved local Slice 1 scaffold.
- The active calculator catalogue is initially inventoried, but operational ownership, authoritative formulas, lookup tables, exceptions, tolerances, rounding, and outputs have not been confirmed.
- Five Label Calculator cases captured through the deployed application's real browser workflow are approved as the initial regression baseline; historical production examples may supplement them later.
- Five Flowpack cases covering lookup, fractional table basis, multi-design lanes, lane enforcement, three-across mode, and zero-input validation are approved as the initial regression baseline.
- The die-cut stop indicator exists only in Flowpack and Candy Jar. It is the final job length minus 15 m and tells the operator that 15 m remain.
- The deployed Flowpack design rows currently repeat final length in the die-cut-stop column; this is a non-authoritative display mismatch and must not be preserved in migration.
- All 14 configured Candy Jar overrides, both fallback paths, small-job boundaries, fractional input, zero, and negative input are characterized; 20 positive live cases matched current source rules with zero mismatches.
- The complete configured Candy Jar matrix is approved as the initial regression baseline; C-17 and C-18 remain excluded legacy evidence.
- Candy Jar accepts only positive whole-number quantities. The deployed fractional-input behavior is an explicitly excluded legacy mismatch.
- Candy Jar must add `Printed foil enough for: X kg`, derived as total clicks times 45 wrappers per click divided by 190 pieces per kilogram and rounded to one decimal place.
- The printed-foil-capacity output is distinct from approximate candy weight and calculation weight and must not change existing Candy Jar logic.
- Six positive Roll Length geometry cases matched current source formula, conversion, and rounding with zero mismatches; four validation paths and reset behavior are characterized.
- The Roll Length explanatory line must use the same authoritative rounded inner-diameter display as the primary result; the raw floating-point artifact is excluded.
- Roll Length cases R-01 through R-10 are approved as a general multi-core-size regression baseline; the default core dimensions are not a restriction.
- Corona & UV live coverage is complete: all 99 configured substrate/coating/surface combinations at 15 m/min and 132 substrate/coating speed-boundary combinations matched the current source-backed calculation rules.
- Corona & UV requires an explicit speed from `0` through `40 m/min` in `0.5 m/min` increments. Explicit `0` is valid as the stopped-web case; blank, negative, above-maximum, non-numeric, and off-step values are rejected without changing valid calculations.
- The complete Corona & UV configured matrix and representative cases U-01 through U-06 are approved as the initial regression baseline; invalid speed acceptance remains excluded under D-037.
- The approved user-facing module name is Die Cut Designer; `DieCutCalculator` remains only as a legacy source identifier where applicable.
- Die Cut Designer source and representative live workflows are characterized at PrintLab-App commit `3d4ca9b`, including fixed margins, machine limits, geometry, purchase states, library persistence, and phone layout.
- The current Die Cut Designer is approved as working correctly as-is. Its present Simple/Advanced behavior, purchase readiness, invalid-geometry messages, integer normalization, calculations, persistence, library, purchase, and export behavior must be preserved without correction under D-040.
- Cases DD-01 through DD-08 plus the characterized library, persistence, purchase, and phone workflows are the approved initial Die Cut Designer regression baseline.
- Papirlager's initial public and administrative workflow inventory is recorded in `docs/PAPIRLAGER-INVENTORY.md`. Current stock uses product-level whole-item counts across media, dies, and coatings/adhesives, with direct and QR movements, minimum thresholds, ordering/delivery state, movement history, and basic user administration.
- Suite preserves Papirlager's whole-roll media counts. Metres per roll are specified by the project owner on each purchase order or receipt group rather than fixed on the substrate type; available metres are summed across received groups under D-041 and D-042.
- Different full-roll lengths may coexist for one substrate and must remain separate stock groups with combined substrate totals under D-043.
- Media picking automatically uses the only available length group or requires the operator to select the actual full-roll length when multiple groups exist under D-044. One roll is removed from that group and the movement retains its length and metre change.
- Media purchase orders do not add stock until the operator confirms actual roll quantity and metres per roll. Only actual received stock is added, with ordered-versus-actual variance retained under D-045.
- Media low-stock status uses a project-owner-editable full-roll count per substrate and triggers at or below that count. Metres remain informational under D-046.
- Initial supplier purchasing remains external. Suite alerts the project owner and tracks the pending order after the external purchase, but sends nothing to the supplier under D-047.
- The pending media order captures required roll quantity, metres per roll, order and expected-delivery dates; optional supplier, reference, and notes; and calculated total metres. Saving it does not add stock under D-048.
- Inventory email policy is approved under D-050: first threshold crossing, expected-date reminder, daily overdue digest, and receipt variance; suppress repeat low-stock notices during active orders and skip matching-receipt emails.
- Notification recipients are configurable from the initial release through protected audited settings. Multiple recipients independently subscribe to low stock, delivery reminders, overdue summaries, and receipt differences under D-051; substrate/category routing is excluded initially.
- Pending media orders use awaiting, partially received, received, overdue, and cancelled states. Authorized audited actions include edit, date change, full/partial receipt, cancellation with reason, and closing an undelivered remainder with reason under D-052.
- Material Inventory contains substrates and coatings/adhesives. Die cuts, physical quantities, technical data, geometry, specifications, and files belong only to the Die Cut Designer / Die Library under D-053.
- Die migration is staged: Papirlager remains unchanged and authoritative through copy/reconciliation and physical validation; Suite authority and Papirlager die-section retirement require later explicit approval.
- Identical physical dies use one shared usable-quantity record under D-054: one working die plus any new spares. Damaged dies are immediately discarded through an audited decrement; individual IDs, condition, maintenance, and repair tracking are excluded initially.
- Each die has an owner-editable usable-quantity reorder trigger. Reaching it produces persistent in-app and configurable email alerts under D-055.
- Lak & Lim tracks full-container count and kilograms per container, derives total kilograms, and uses an editable container-count threshold under D-056. Partial opened-container contents are excluded initially.
- Each Lak & Lim product has one fixed kilograms-per-container value under D-057; multiple package-size groups are not required.
- Substrates and Lak & Lim preserve separate product-level Receive and Pick QR workflows with exact pre-commit confirmation under D-058. Die cuts are excluded from material QR codes.
- Suite embeds stable material QR generation with preview/test, PNG/PDF output, unchanged reprinting, and protected audited replacement that invalidates old codes under D-059.
- Manual material corrections are protected append-only movements targeting exact groups/products, requiring approved reasons, preventing negative stock, and using a separately assignable permission held by the owner initially under D-060.
- Inventory history removes Clear history and remains append-only, server-side, paginated/filterable, CSV-exportable to authorized users, backed up, and non-destructively archivable under D-061. Exact infrastructure and retention remain deferred.
- Ordinary operational users may view/search inventory movements; CSV export uses a separate protected permission held by the owner initially, with every export audited under D-062.
- Each substrate and Lak & Lim product has one fixed storage location shared by all of its groups/containers under D-063; per-item and multi-location tracking are excluded initially.
- Each substrate product has one fixed width under D-064. A future width creates a separate same-name product with independent identity, stock, threshold, location, QR codes, orders, and history.
- Evidence-based substrate master, conditional film/self-adhesive technical fields, purchase/receipt fields, and derived metres/m² are approved under D-065. Shipment/customer/pallet/reel/barcode and individual-roll details are excluded.
- Distinct supplier constructions remain separate substrate products under D-066. They may share a reporting category but their stock, technical data, QR codes, thresholds, locations, orders, and history do not merge.
- Planned jobs do not reserve or reduce substrate inventory under D-067. Full-roll quantity remains the physical storage count until a confirmed Pick movement.
- Picked substrate rolls remain in the print room to climatize and never return to available warehouse stock under D-068. There is no substrate Return action and post-pick partial/unused state is outside the full-roll model.
- Pick history alone records print-room transfer under D-069; no separate balance, climatization list/timer, readiness state, or job linkage is required initially.
- Material Inventory includes a protected Stock count workflow under D-070: substrate length groups and Lak & Lim containers are physically counted, reviewed, and only differences append corrections; print-room rolls are excluded.
- Inventory and Die Library use central Suite accounts and permissions under D-071. Papirlager credentials/user lists do not migrate; protected inventory permissions remain separately assignable and owner-held initially.
- Material migration uses owner-provided offline files, an independent Suite test copy, physical reconciliation, separately approved manual operational freeze/export, explicit owner approval for Suite authority, and rollback readiness before ending Papirlager use under D-072. No connection or legacy change is authorized.
- Papirlager movements migrate as visibly labelled read-only legacy history when reliably exportable, otherwise as a protected dated CSV archive under D-073. They never determine Suite opening stock.
- Tested Suite QR pairs replace active Papirlager labels only at approved cutover under D-074. Old mappings/artifacts remain protected for rollback, Suite rejects old values, and no current label change is authorized.
- Individual roll/container identities and partial-roll or partial-container tracking remain excluded initially. Offline export samples, production stable-ID mapping, rollback duration, exact service configuration, and retirement mechanics remain implementation or operating-policy work under the approved no-connection architecture.
- The consolidated initial Papirlager / Material Inventory functional baseline is approved under D-075, with implementation governed by the approved architecture and offline migration boundaries.
- Dashboard discovery started with D-076: actionable operational attention items and their direct workflows take priority over general totals; prototype cards remain illustrative.
- Under D-077, low-stock materials with active orders stay visible at reduced urgency with remaining physical stock, ordered quantity, expected date, and direct order access; overdue open orders become high urgency again.
- D-078 orders dashboard attention as Urgent, Needs attention, then Being handled; within a level, overdue and oldest unresolved items lead, and status never relies on colour alone.
- D-079 allows ordinary users to see operational attention items and view their records, but every dashboard action keeps its destination permission and protected administrative details stay off shared onsite views.
- D-080 refreshes dashboard data on open, after relevant actions, on tab/app return, and every 60 visible seconds; it includes manual refresh, last-update time, and an explicit stale warning after failure. Email covers approved events while the app is closed.
- D-081 removes the dashboard's prototype quick calculator. Contextual, permission-aware shortcuts open the full approved calculator, scanner, delivery, inventory, and Die Cut Designer workflows instead.
- D-082 adds at most five recent operational material/order/count/die events below the dashboard's primary content, using recorded actor or shared-session attribution and excluding protected security/account activity.
- D-083 limits main dashboard summary cards to exact, selectable Urgent, Needs attention, and Being handled counts; general stock/die totals remain in their modules.
- D-084 prohibits dashboard dismiss/snooze. Attention resolves only through source workflows; receipt variances require authorized audited review with an optional note and do not alter the physical receipt.
- D-085 requires phone/desktop dashboard parity. Phones use a single-column priority-first flow, prominent scanning, direct primary actions, large touch targets, and expandable secondary detail.
- D-086 keeps one non-customizable initial dashboard hierarchy across shared and personal devices; permissions and responsive layout may adapt without hiding required attention.
- D-087 defines a verified all-clear state with zero counters, last-update time, shortcuts, and recent activity; stale data must warn and can never claim all clear.
- D-088 uses Europe/Copenhagen for dashboard due/overdue boundaries and operational timestamps for all users, regardless of device-local timezone.
- The consolidated initial dashboard functional baseline is approved under D-089; its technical data-query, event, cache, backend, and deployment implementation remains deferred.
- D-090 requires complete runtime independence from PrintLab and Papirlager. Legacy source may be read and useful code/behavior copied into isolated Suite modules; approved improvements apply only in Suite; owner-provided offline files may support one-time migration/reconciliation; no connection, synchronization, shared service, or legacy edit is allowed.
- D-091 makes Suite the sole authority for all records stored inside it. Approved offline imports become independent Suite records with no legacy identifier lookup, fallback request, runtime verification, or availability dependency.
- D-092 requires owner-supplied offline files, validation without guessing, non-authoritative preview, physical reconciliation, owner approval, retained migration evidence, and step-by-step non-technical guidance when the migration is performed.
- D-093 allows test imports and pre-live opening imports to be cancelled/rerun with retained evidence, but once real Suite operations depend on them, the opening record is immutable and errors use approved append-only corrections.
- D-094 requires exact provenance, regression evidence, and approved-difference records for copied legacy modules; they evolve independently and never auto-update.
- D-095 and `docs/DEVELOPMENT-STANDARDS.md` require clear domain organization, narrow documented interfaces, descriptive names/units, explanations of non-obvious business intent, decision links, tests, and maintained developer/operational handoff guidance.
- D-096 approves D-090 through D-095 as the consolidated legacy-independence, offline-migration, copied-code, and future-developer maintainability baseline.
- D-097 selects the Operational Inventory MVP first: Suite identity/permission/audit foundation, responsive bilingual shell, substrates/Lak & Lim inventory, orders/email/QR/history/counts/corrections, action dashboard, and guided offline import; calculators and Die Cut Designer/Die Library follow later.
- D-098 excludes calculators, Die Cut Designer/Library, their dashboard content, coming-soon placeholders, fake/simulated production data, and every legacy-app link/handoff from MVP; navigation shows only completed inventory functionality.
- D-099 requires evidence across five-user/device access, identity/permissions, complete inventory/QR/order/email/dashboard/history/import workflows, concurrency safety, bilingual/responsive/accessibility behavior, backup restoration, and an explicit owner end-to-end go-live approval.
- D-100 blocks known stock-integrity, duplicate, authorization, audit/history, restore, credential/data-exposure, and core-workflow defects; minor issues require documented safe workarounds and owner acceptance; normal targets are three-second interactions, 60-second dashboard refresh, and five-minute immediate-email provider handoff.
- D-101 approves D-097 through D-100 as the consolidated Operational Inventory MVP scope and release-readiness baseline; architecture, implementation evidence, owner acceptance, and explicit go-live approval remain required.
- D-102 selects one responsive browser-based desktop/mobile web application; no native client or required PWA installation, with phone QR camera access through HTTPS browser permission.
- D-103 permits offline Receive/Pick capture only, using a visible browser-local idempotent queue and server-side atomic validation/conflict results; corrections, counts, imports, QR replacement, orders, identity/permissions, recipients, and configuration remain online-only.
- D-104 selects React, TypeScript, and Vite for a portable client-side responsive frontend that builds to static assets, can use compatible Simply.com HTTPS hosting, has no SSR/persistent Node frontend server, and supports service-worker/IndexedDB offline behavior without required installation.
- D-105 selects managed Supabase initially for PostgreSQL, Auth/TOTP, protected storage, and trusted functions; requires RLS/least privilege, atomic stock workflows, versioned migrations/tests, independent recovery evidence, and provider adapters for later migration.
- D-126 supersedes D-106's environment assignment: the existing blank hosted `PrintLab Suite` project is reserved untouched for production, while a separate hosted `PrintLab Suite Development` project in the same organization/Frankfurt region holds fake development and policy-test data because Docker cannot be installed on the current Windows computer.
- Production remains unlinked and unconfigured until a separate explicitly approved release. Version-controlled migrations, grants, policies, tests, types, and fixtures remain the source of truth for both environments.
- D-107 preserves username/password login through a trusted replaceable adapter to a hidden Supabase Auth identity; optional email is separate, passwords are never stored/logged by Suite, registration stays closed, and TOTP/recovery/revocation/audit rules remain.
- D-108 permits offline capture only after approved online session establishment, records named/shared and device/session attribution, keeps actions provisional, reauthorizes everything on sync, and flags revoked/conflicting work without bypassing MFA or silently losing it.
- D-109 selects Brevo behind a replaceable trusted adapter, with a Suite-owned deterministic outbox, validated delivery webhooks/status, safe retries, a separate authenticated sender domain, staging allowlist, and no browser/Git secrets.
- D-110 selects Vercel for initial static frontend hosting, with portable output, staging-safe previews, environment separation, explicit promotion of the exact tested production build, and independent frontend rollback.
- D-111 narrows Vercel use to the official 14-day Pro trial after local validation, excludes Hobby for company use, adds no payment method, and requires migration to the company host before expiry or a new decision.
- D-112 selects free company-controlled local logical/database and Storage backups rather than paid Supabase backup/PITR; final implementation/runbook evidence remains required before production.
- D-113 makes the project owner responsible for manually starting the documented backup tool after each working day with operational changes and before risky imports/migrations/configuration or platform moves; each complete database/authentication plus Storage set must report explicit success/failure.
- D-114 retains four complete weekly-separated local backup sets per month for six rolling months, capped at 24, and permits oldest-month expiry only after a successful current backup and retained-set check.
- D-115 keeps retained backup sets only on a designated removable USB drive, verifies the complete set before removing temporary PC files, disconnects it for storage, and explicitly retains the single-drive failure/loss risk.
- D-116 encrypts USB backup content, keeps password/recovery material separately under company custody and outside USB/Suite/Git/Supabase/backup-PC retained files, and requires encrypted recovery verification.
- D-117 requires a successful isolated full restore before go-live and every six months afterward, covering database/auth/Storage/application recovery with recorded non-secret evidence and corrective retesting after failure.
- D-118 preserves every prior valid set after backup-run failure, shows safe corrective guidance, requires retry, forbids silent destination/encryption weakening, and keeps Suite operational while the recovery task remains unresolved.
- D-119 checks both an owner-assigned USB label and stable unique device/volume identity, fails safely on mismatch, and keeps the exact secure physical location and custody secrets outside Git/Suite/committed records.
- D-120 uses a free protected Supabase technical-event store with bilingual reference-ID errors, strict secret/content exclusions, separation from immutable audit/history, and deduplicated Brevo alerts for critical failures.
- D-121 retains technical events for 90 days under a 10,000-event hard cap, cleans oldest noncritical entries first, and never applies that cleanup to audit, operational history, outbox, backup, or restore evidence.
- D-122 defines Warning, Error, and Critical technical severities; trusted rules classify them, isolated Errors do not email, Critical integrity/security/availability/recovery risks alert immediately, and repeated events require grouping rather than email storms.
- D-123 gives ordinary users only safe reference messages, limits sanitized read-only technical-log view/export to Technical integrations permission, audits protected access, and preserves independent protected permissions.
- D-124 immediately alerts the first Critical incident, groups identical repeats for 30 minutes, sends one four-hour unresolved reminder plus one confirmed-recovery notice, and prevents duplicate logical messages through deterministic outbox identity.
- D-125 requires every implementation task to reread and follow the plan/governing records, prohibits invented material behavior and silent deviations, and requires owner approval plus documentation updates before implementing uncovered material cases.

## Last completed action

Implemented and development-verified Slice 3R-1. The provider-neutral recovery module defines the approved kinds, unfinished/terminal states, expiry behavior, purposes, and forward transitions. The additive migration adds non-secret recovery cases, digest-only capabilities and break-glass packs, one-unfinished-case and one-active-pack concurrency invariants, recovery-only session purpose/binding, direct-access denial, narrowly held trusted transitions, and an ordinary-access gate that denies users with unfinished recovery. Lint/build and all 31 TypeScript tests pass. After a successful rollback-only proof, the owner approved durable application only to `PrintLab Suite Development`; hosted migration `20261118114007_slice3r_recovery_state_and_gates` and the installed SQL regression passed. Security advisors reported the existing intentional protected-RPC/D-128 warnings but no exposed recovery helper; performance reported expected unused-index information in the nearly empty database; health was clear. Production remains blank at zero migrations/zero public tables.

## Next recommended action

Review the final Slice 3R-1 diff and development evidence, then request explicit commit/push approval. Do not start Slice 3R-2 until the checkpoint is accepted and the owner separately approves the next slice. Every completion handoff must recommend the next action without waiting for the project owner to ask.

## Repository and deployment references

- Local repository: `C:\Users\Printlab\Documents\MD\PrintLab Suite`
- GitHub repository: `https://github.com/PrintLab26/PrintLab-Suite.git`
- Protected review build: `https://printlab-suite-mockup.multimarketi-6480.chatgpt.site`
- Hosting configuration: `.openai/hosting.json`
- Static prototype: `dist/`
- Original brand archive: `brand/source/PrintLab-Brand-Kit-v1.1.zip`
- No external hosting project, production deployment, or backup automation has been configured.
