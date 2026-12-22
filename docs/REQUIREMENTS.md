# Requirements Workbook

**HERMA different-width orders (D-175):** when a delivery requires a new-width
product and the purchase order is for a different width, receive the new-width
material separately without linking or changing that order. Product creation,
mapping and receipt remain one protected all-or-none operation.

**HERMA offline trust boundary (D-174):** allow automatic synchronization using
a recently prepared cache. Deliberate manipulation of unencrypted browser data
or reassociation of an offline draft with a newer preparation cannot be reliably
detected. Enforce server-side session, mapping, product and order checks, and
require protected review when the supplied preparation is older than seven days.

**HERMA approved exception design (D-173):** a protected manager can adopt a
draft on its originating phone after online review and MFA; both actors are
recorded, offline capture claims are marked unverified, and original and adopted
operations are linked for at-most-once processing. Over-delivery requires an
authorized reasoned review; ordered and extra quantities are linked and atomic,
with reviewer allocation across actual roll lengths and an unchanged order.

**HERMA phone-first safeguards (D-172):** manager adoption must explicitly review
the draft, attribute both actors and prevent submission of the original draft.
Over-deliveries stop for authorized review with actual quantities and a reason;
review actions need definition. Warn after seven days of offline mapping age;
older caches permit drafting but require online review before stock changes.
Retain pending drafts on sign-out, restrict their use, minimize unencrypted local
data and disclose its exposure. Review the phone EAN-13 decoder before adding it;
dedicated handheld integration and acceptance are deferred until after launch.

**HERMA protected creation and receipts (D-171):** offline new-width drafts do
not create shared stock. Authorized product creation and its associated receipt
must be atomic; mixed actual lengths are reviewed against the selected order,
and the batch is saved in full or not at all. Detailed implementation awaits
review; existing session and access protections remain in force.

**HERMA batch rules (D-170):** one width per batch, multiple roll lengths may
occur, and batch saving is all-or-none. Users need a way to create a new product
for another width; its permissions and offline handling remain to be decided.

**HERMA Receive choices (D-169):** support phone and handheld scanning, offline
lookup, one batch containing multiple lengths, and Standard/Other width choices
with Standard selected initially and sourced from a saved default for the mapped
product. Matching, security and synchronization rules remain unresolved.

**Material label stock (D-168):** print the existing Receive and Pick QR pair
together on one 100 × 35 mm label. Verify print quality, identification and
both scan actions on the actual printer and phone before operational use.

**Current notification direction (D-166):** operational inventory and technical
notifications are in-app only. Verify persistent, accessible alert visibility on
return to the app; live email delivery and email timing are not release gates.
Earlier email-specific operational requirements below are historical where they
conflict. Account recovery requirements remain separate.

**Critical incident visibility (D-167):** the protected Home count and incident
pages refresh on return, reconnect and periodically; open incidents are paginated
independently of resolved incidents. Show unavailable status on failed refresh,
retain resolution audit and do not enqueue new technical email alerts.

Status values: `Not started`, `In discovery`, `Draft`, `Validated`, `Approved`.

## Cross-cutting requirements

| Area | Questions to resolve | Status |
| --- | --- | --- |
| Users | Initial launch is limited to five users, with onsite and remote access from shared Windows PCs, personal PCs, and fully functional phones. Device-management and platform-support details remain unresolved. | In discovery |
| Roles | Which actions require operator, manager, or administrator rights? | In discovery |
| Authentication | Suite-managed named usernames and passwords with closed registration, TOTP MFA where required, owner-managed recovery, and the approved migration-ready Supabase adapter architecture. | Approved |
| Languages | Who approves Danish and English production terminology? | In discovery |
| Units | Which units, precision, rounding, and conversion rules are authoritative? | Not started |
| Audit | Named security and administrative events are traceable; ordinary operational work does not require employee attribution. Core scope is defined; retention, export, and storage controls are deferred. | Draft |
| Data retention | What must be retained, archived, or deleted? | Not started |
| Exports | Required PDF, CSV, labels, job tickets, or integrations? | Not started |
| Availability | Required uptime, offline behaviour, backup, and recovery targets? | Not started |

### Confirmed access boundary

- All users may access all ordinary operational features. The suite will not divide routine operational access into operator and manager permission tiers.
- Production-formula changes and technical administration remain protected activities and are not part of the open operational-access rule.
- A shared/general user identity is acceptable. Saved calculations, stock corrections, and configuration changes do not need to identify the individual employee who performed them.
- Everyone must sign in with a Suite username and password for ordinary operational work on all devices and networks, including onsite company workstations.
- Public sign-in, recovery, and non-operational shell pages do not grant ordinary operational data or actions.
- Shared named accounts remain acceptable where previously approved; individual employee attribution is not newly required.
- Named users must authenticate with usernames and passwords managed for PrintLab Suite rather than an existing company identity provider.
- Supabase is the preferred initial authentication provider, subject to the Phase 4 architecture review and approval before implementation.
- The authentication design must preserve a practical future migration path from Supabase to a company-managed server.
- Public self-registration must not be available.
- The project owner must create and deactivate named-user accounts and assign their permissions.
- A user holding `users.manage`, including the initial project owner, must not be able to deactivate their own account through ordinary administration.
- The final active user holding `users.manage` must not be deactivated or lose that permission.
- Removing `users.manage` from the acting owner requires another active `users.manage` user with at least one verified authenticator-app factor.
- These safeguards must be enforced atomically by the trusted backend and successful account-status and permission changes must be security-audited.
- The project owner must be able to initiate password resets.
- A signed-in user must be able to change their own password.
- Each named user must sign in with a unique username assigned by the project owner rather than an email address.
- An email address is optional account metadata for recovery or contact purposes and is not required for sign-in.
- Passwords must contain at least 15 characters, and the system must support passwords of at least 64 characters.
- Spaces and passphrases must be accepted.
- Passwords must not be subject to character-composition rules such as mandatory uppercase, lowercase, number, or symbol combinations.
- New and changed passwords must be checked against a blocklist of common, expected, or known-compromised values.
- Initial account creation performs that check locally inside the trusted server-side boundary using a versioned common/known-compromised-value list, predictable-pattern checks, and company/product/user context. It makes no external password-screening request and never logs or stores the submitted password in Suite records.
- The local screen is intentionally not a live exhaustive breach feed. Its reviewed list and rules are updated through versioned application changes and remain portable to the future company server.
- Passwords must not expire on a routine schedule. A password change must be required when compromise is suspected or following a project-owner-initiated reset.
- Before resetting a password or MFA enrollment, the project owner must verify the user's identity directly.
- A password reset must immediately revoke all affected sessions and issue a single-use temporary password that is shown to the project owner once.
- The owner must first verify the user directly in person or by calling the user's known phone number, then deliver the temporary password privately in person or during that verified call. Ordinary email, in-app messaging, and unattended electronic delivery are excluded.
- A temporary password expires after 24 hours or its first successful use, whichever occurs first. It permits only recovery sign-in and creation of a new D-128-screened password; no application access is allowed before replacement succeeds.
- After first successful use, the one-use password-replacement capability must expire after 30 minutes, grant no ordinary application session, and require a fresh normal sign-in after successful replacement.
- An unused expired temporary password requires a new owner-initiated reset. Credential values must never appear in Suite records, logs, or audit metadata.
- When an MFA factor is lost, the project owner must verify the user directly in person or by calling the user's known phone number, then revoke every active session and the identified lost factor.
- If another verified authenticator factor remains, the user must use it to continue recovery. Otherwise the existing password permits only a restricted authenticator-enrollment session with no ordinary, remote, or protected application access.
- The user must enroll and successfully verify a replacement TOTP factor before normal access resumes. MFA recovery must not use SMS, email codes, or custom recovery codes, and it must not reset the password unless the password is also lost or compromised.
- If the project owner's account has no working factor, ordinary MFA recovery is unavailable and the company break-glass process is required.
- MFA recovery cases do not expire automatically. Ordinary access remains blocked until a replacement authenticator is verified, and a newer recovery supersedes the earlier unfinished case. The fixed owner binding is established in Slice 3R-3 and reused for break-glass under D-136.
- While a user's MFA recovery start is processing provider factor removal, a simultaneous duplicate start is rejected with a safe in-progress response. A later intentional recovery may supersede the prior case after that provider operation finishes, under D-137.
- App-mediated MFA recovery enrollment and verification use the trusted audited boundary under D-138; direct-provider and provider-failure audit coverage must be investigated and reported.
- Under D-139, direct failed Supabase Auth attempts may be absent from Suite audit in the free initial release. Direct provider calls cannot confirm a remaining factor or complete Suite recovery without trusted session-bound audit evidence; reassess this limitation after provider or hosting changes.
- Password-reset and MFA-recovery events must be recorded in the security audit history.
- The security and administrative audit history must record successful and failed sign-in attempts; account and permission changes; password and MFA recovery; formula edits and approval or activation; system-configuration changes; and technical-integration changes.
- Each audit record must include a timestamp, action, result, affected target, and the named actor or attempted account identifier where available.
- Ordinary operational work may continue under the shared/general identity without attribution to an individual employee.
- A named user may sign in and perform ordinary work from any location with only the Suite username and password.
- Protected actions require the assigned permission and a verified authenticator, regardless of access location; possession of a protected permission alone does not trigger MFA at sign-in.
- Ordinary named access does not require multi-factor authentication, regardless of location.
- Named sessions must not expire or lock automatically because of inactivity or total elapsed time.
- The application must not require a fresh MFA challenge solely because a fixed amount of time has passed within an authenticated session.
- A named session continues until explicit logout, account deactivation, password or MFA recovery, break-glass recovery, an administrator-initiated revocation, or another security-driven revocation.
- Each named user must be able to view their active signed-in devices or sessions and revoke one session or all of their sessions.
- The project owner must be able to view and revoke active sessions for any named user.
- Account deactivation, password reset, MFA reset, and break-glass recovery must revoke all affected sessions.
- Recovery revocation is immediate when every known affected session is recorded in Suite's protected revocation boundary and all Suite data, RPC, protected, refresh, operational, and offline-sync paths reject it. A provider token may remain physically present until expiry or supported cleanup, but it must not retain PrintLab Suite access.
- Physical deletion of every Supabase provider session is best-effort cleanup rather than a precondition for the immediate Suite security outcome. Lost-factor removal and assurance downgrade remain required, and direct mutation of provider-owned Auth tables is prohibited.
- A lost or stolen device must be handled through immediate manual revocation of its session or, when identification is uncertain, all sessions for the affected user.
- Session creation and revocation events must be recorded in the security audit history.
- MFA must use standard authenticator-app time-based one-time passwords (TOTP).
- SMS must not be used as an MFA factor.
- A named user may enroll a second authenticator-app factor as an optional backup.
- PrintLab Suite must not implement custom MFA recovery codes. Ordinary-user recovery uses the approved project-owner reset process; project-owner recovery uses the approved break-glass pack.
- MFA factor enrollment, removal, and reset events must be recorded in the security audit history.
- Protected administration requires the assigned permission and authenticator verification beyond ordinary signed-in access.
- The project owner must be able to create users and assign their permissions.
- Named users may sign in and use both ordinary operational features and any protected functions for which the project owner has granted permission.
- Signing in remains optional for ordinary operational use but is required before using a protected function.
- Protected permissions must be assignable separately so access can be granted narrowly. The initial permission categories are user and permission management, system configuration, technical integrations, production-formula management, and audit access.
- Production-formula management must be divided into separate permissions for editing a formula and approving/activating it. Editing alone must never make a formula operational.
- One trusted user may initially hold both formula permissions, provided editing and approval/activation remain separate explicit actions. The permissions must remain independently assignable so future two-person control is possible.
- Audit access must be a separately assignable protected permission. It allows viewing and exporting audit records but not editing or deleting individual audit events.
- The project owner initially holds audit access and may assign it independently to another named user.
- Individual audit events must be immutable through the application for every user, including the project owner.
- At the initial launch, the project owner holds every protected permission: user and permission management, system configuration, technical integrations, formula editing, formula approval/activation, and audit access.
- Each protected permission must remain independently assignable to other named users; initial ownership must not merge the permissions or remove the separate formula editing and approval/activation actions.
- No second trusted person will act as a recovery administrator at initial launch.
- The architecture must therefore provide a secure owner-account emergency recovery method that does not depend on another PrintLab Suite user.
- A company-owned break-glass recovery pack must be a sealed printed envelope stored securely outside PrintLab Suite, its application data, Git, email, and the designated backup USB.
- During owner setup, Suite must generate a pack identifier and high-strength one-time recovery key, show the readable key once for printing, and retain only a non-reversible verification value plus non-secret status.
- The owner chooses the secure company storage location; its exact physical location must not be recorded in Suite, Git, screenshots, or committed documentation.
- A public owner-emergency-recovery page must accept the owner username and one-time key under approved rate/abuse controls. Successful use must atomically invalidate the pack, revoke every owner session and MFA factor, and permit recovery only.
- The owner must create a new D-128-screened password, verify a new TOTP authenticator, and generate and confirm secure storage of a replacement printed pack before normal access resumes.
- The break-glass key must remain separate from the backup USB and its encryption/recovery material so one stored item cannot provide both data restoration and owner-account recovery.
- If a pack is lost, damaged, or suspected opened while the owner still has AAL2 access, a protected replacement action must immediately invalidate the old pack, audit the event, and generate a new D-131 pack.
- If the owner is locked out without a usable pack, PrintLab Suite must not provide an internal bypass. A separately documented company-controlled Supabase provider-administrator procedure must verify the project/owner, revoke owner sessions and MFA, establish recovery-only access, audit the emergency, and require a new password, TOTP, and pack.
- After migration to a company server, the provider-administrator boundary becomes the equivalent company-server administrator procedure. If that administrator access is also unavailable, recovery requires the provider/company infrastructure ownership-support process.
- Provider/company administrator credentials and recovery material must remain outside Suite, Git, committed runbooks, screenshots, and the printed break-glass pack.
- Credentials, recovery codes, customer information, and other recovery-pack secrets must never be stored in Git.
- The initial break-glass pack must be bound to one fixed designated owner account. PrintLab Suite must not provide an in-app ownership-transfer workflow; a future transfer requires a separately approved provider-administrator procedure and a new pack.
- The public break-glass endpoint must allow no more than 10 failed attempts per keyed network-source digest in 15 minutes and 60 total failed attempts per hour. Exceeding either limit must return the same generic temporary-unavailable result without locking the owner account solely because an attacker knows the username.
- Abuse-control storage may retain only expiring keyed network-source digests, time windows, and counters/results. It must not retain raw IP addresses, submitted keys, username/key pairs, browser fingerprints, or other recovery secrets.
- Break-glass must apply the access-deny-first atomic security boundary: consume the pack, revoke Suite sessions, and block ordinary access in one PostgreSQL transaction before Supabase Auth cleanup. Provider cleanup failure must remain safely locked, create Critical evidence, and require trusted repair; direct mutation of provider-owned Auth tables is excluded.
- Before production accepts real operational data, a complete break-glass rehearsal must consume the first production pack, verify password/TOTP recovery and audit behavior, and finish with a sealed replacement pack.
- Every six months alongside the backup-restore rehearsal, the owner must confirm that the sealed pack is present, undamaged, and matches the active non-secret pack identifier without opening it.
- Once yearly, and after an authentication-provider migration or material recovery change, a complete break-glass rehearsal must be performed during planned downtime and followed by pack replacement.
- Rehearsal evidence must exclude every secret and physical storage location. A failed initial rehearsal blocks go-live; a later failure is Critical and requires correction and successful retesting without automatically stopping ordinary work while verified owner access remains safe.
- Remaining username-change details, session metadata, audit retention/export/storage controls, and related technical safeguards are deferred to operating policy and architecture review. They do not block continued functional requirements discovery.

### Confirmed initial user and device scope

- The initial launch must support up to five users.
- Initial access devices are shared Windows PCs, personal PCs, and phones.
- Access must be supported both onsite and remotely.
- Phones must support the full application rather than a reduced set of workflows.
- Protected functions remain subject to their existing authentication and permission requirements on every device and from every location.
- Remote sessions require named-user sign-in. Additional remote-access controls, minimum browser or operating-system versions, and whether personal PCs or phones are company-managed remain unresolved.

## Dashboard

Define the decisions the dashboard must support. Confirm real metrics, alerts, permissions, refresh frequency, and links to actions. Prototype metrics are sample data.

The consolidated initial dashboard functional baseline below is approved under D-089. Its technical data and refresh implementation remain architecture decisions.

- The dashboard is an action-first operational overview. Items requiring attention appear before general totals or descriptive statistics.
- Attention items link directly to the relevant approved workflow or record so the user can inspect or resolve them.
- Initial applicable examples are low-stock materials, deliveries due today, overdue orders, die reorder warnings, and receipt variances.
- Prototype dashboard cards, sample values, ordering, and quick-calculation content remain illustrative until separately approved.
- A low-stock material remains visible when an active order exists, showing remaining physical stock, ordered quantity, expected date, and `Order in progress` with a link to the order.
- An active non-overdue order reduces the item's urgency and suppresses duplicate purchase pressure; an overdue open order restores high urgency.
- Ordered quantity never contributes to available stock before confirmed receipt.
- Dashboard attention is grouped in this order: `Urgent`, `Needs attention`, then `Being handled`.
- Urgent includes zero stock, low stock without an active order, overdue deliveries, and zero usable dies.
- Needs attention includes deliveries due today, receipt variances, and dies at their reorder trigger while still usable.
- Being handled includes low-stock materials with active non-overdue orders.
- Within a level, show the most overdue applicable item first and then the oldest unresolved item. Show text and an icon in addition to colour for every priority state.
- Ordinary Suite users may see operational attention items and open the relevant operational record.
- Actions launched from the dashboard retain the destination workflow's existing permissions; dashboard visibility never grants protected authority.
- Users without an applicable permission receive a view-only route rather than the protected action.
- Ordinary shared onsite dashboard views exclude protected email-recipient settings, supplier notes, audit exports, account details, and other administrative information.
- Load current dashboard data when the dashboard opens, after relevant stock/order/die/variance actions, and when the user returns to the app or browser tab.
- While visible, check for updated dashboard data every 60 seconds. Also provide manual refresh and display the last successful update time.
- On refresh failure, retain the last successful data but clearly mark it as potentially outdated.
- Approved email notifications cover off-app inventory events; the dashboard need not run while the app is closed.
- Do not embed a simplified production calculator in the dashboard. Calculations open in their complete approved modules with full established behavior and validation.
- Provide direct workflow shortcuts such as calculators, material scanning, delivery receipt, Material Inventory, and Die Cut Designer.
- Shortcut visibility and prominence adapt to permission and device without bypassing the destination workflow's controls.
- Below attention items and shortcuts, show no more than five recent operational events the user is allowed to view.
- Included activity is material receive/pick, order registration/state change, stock correction or physical-count difference, and die quantity change/discard.
- Show recorded time and named or shared named-account actor; do not invent an individual employee identity.
- Exclude security-audit, account, credential, permission, and other protected administrative events. Link to the relevant permission-controlled full history.
- The primary summary contains exactly `Urgent`, `Needs attention`, and `Being handled` counts matching the visible items in those groups.
- Selecting a summary counter filters or focuses the attention list to those exact items.
- Total stock-item and registered-die counts do not appear on the main dashboard; contextual totals belong in Material Inventory and Die Library.
- Do not add decorative dashboard metrics without a defined operational meaning and destination.
- Dashboard attention items cannot be manually dismissed or snoozed; they resolve or change priority only through their underlying approved workflows.
- Receipt variances remain visible until an authorized user reviews the ordered-versus-actual details and marks the variance reviewed, optionally adding a note.
- Variance review records reviewer, timestamp, variance reference, and optional note, retains order-administration permission, and never changes the confirmed physical receipt.
- Phone and desktop dashboards provide the same applicable operational information, alerts, permissions, and actions.
- Phone order is priority counters, attention cards, large workflow shortcuts, Being handled items, then recent activity in a single column.
- Make material scanning prominent on supported phones, expose the primary card action without a hidden menu, use large touch targets, and allow secondary details to expand.
- Desktop may use multiple columns without changing the content's meaning or priority.
- The initial dashboard uses one consistent priority structure, terminology, and content order across users and devices.
- Users cannot hide, rearrange, add, or create dashboard cards/widgets initially.
- Permission-based action visibility and responsive layout may adapt without changing the shared hierarchy or hiding mandatory operational attention.
- When successfully refreshed data contains no attention items, show `No items require attention`, last-update time, and zero in all three counters while retaining workflow shortcuts and recent activity.
- Do not fill an all-clear dashboard with invented productivity metrics, decorative totals, or empty warning panels.
- A refresh failure must show stale status and must never produce an all-clear claim from potentially outdated data.
- Dashboard operational dates and activity timestamps use `Europe/Copenhagen` for onsite and remote users; device-local timezone does not change due/overdue state.
- A date-only delivery is `Due today` for its full Copenhagen calendar date and becomes overdue after that date ends while quantity remains open.
- Show concise relative date labels with the full date available in the item or detail view.

## Calculators

The initial source-backed catalogue is recorded in `PRINTLAB-CALCULATOR-INVENTORY.md`. Six active production tools were verified in the current PrintLab `main` source: Label Calculator, Flowpack Calculator, Candy Jar Calculator, Corona & UV Calculator, Roll Length Calculator, and Die Cut Designer. Their current calculation and operational behaviour is the approved baseline. Five live Label Calculator cases and five corrected Flowpack cases are approved as initial regression baselines.

### Confirmed calculation preservation boundary

- The project owner is the operational authority for the existing PrintLab calculations.
- The project owner confirms that the existing calculations are running correctly and must not be changed during migration.
- Existing formulas, lookup tables, constants, exceptions, units, tolerances, rounding, warnings, and outputs are the authoritative behavioural baseline.
- Approved real examples are required to demonstrate migration parity, not to redesign or optimize the calculations.
- Any mismatch between an example and current application behaviour must be reported. Current behaviour remains unchanged unless the project owner explicitly approves a separate correction.
- The approved initial Label Calculator regression baseline is cases L-01 through L-05 in `PRINTLAB-CALCULATOR-INVENTORY.md`. It includes the existing `-720` waste displayed for each Design 1 lane in the multi-design case.
- D-160 supersedes the legacy label calculator formula and D-159's Standard formula in Suite: use fixed per-lane output and the largest occupied-lane requirement for every product. Preserve L-01–L-04 as historical evidence and validate the owner-supplied Penta-Petit examples; L-05 remains applicable.
- D-161 requires whole-number label lane counts; fractional values must produce a clear validation message and no calculation.
- D-162 requires labels per click to divide evenly by maximum lanes. Reject invalid new or edited presets and prevent calculations using invalid existing presets without changing stored data.
- D-163 requires whole-number label quantities; fractional quantities must produce a clear validation message and no calculation.
- D-164 requires all started label designs to have both labels and available lanes before showing a job result; an untouched empty design is allowed.
- A die-cut stop indicator is required only in the Flowpack and Candy Jar calculators. It equals the final job length minus `15 m` and tells the operator that `15 m` remain before the job is finished.
- Every Flowpack or Candy Jar output labelled as the die-cut stop must display that early-warning distance, not the final job length. The deployed Flowpack row-level mismatch is not authoritative migration behaviour.
- The approved initial Flowpack regression baseline is cases F-01 through F-05 in `PRINTLAB-CALCULATOR-INVENTORY.md`, with the deployed row-level die-cut-stop mismatch excluded under D-030.
- Candy Jar must display `Printed foil enough for: X kg` or equivalent approved wording. The value is `total clicks × 45 wrappers per click ÷ 190 pieces per kg`, rounded to one decimal place.
- Printed-foil capacity is distinct from approximate candy weight and total kilograms used for calculation. It is a derived output from the final clicks and must not change Candy Jar overrides, adjustment, safety factors, clicks, length, or die-cut stop.
- Candy Jar must accept only positive whole-number jar quantities. Zero, negative, fractional, blank, and non-numeric values must not produce a calculation.
- The deployed calculator's acceptance of fractional jars is an explicitly rejected legacy mismatch and is not authoritative migration behaviour.
- The approved initial Candy Jar regression baseline is cases C-01 through C-22 in `PRINTLAB-CALCULATOR-INVENTORY.md`; C-17 and C-18 are excluded legacy evidence and must be rejected rather than reproduced.
- Roll Length uses `L mm = π ÷ (4 × t mm) × (Dₒ mm² − Dᵢ mm²)`, converts centimetre diameter inputs to millimetres, converts the result to metres, rounds length to one decimal place, and rounds the displayed inner diameter to two decimal places.
- Roll Length supports both an outer-core-plus-wall-thickness mode and a direct-inner-diameter mode. Every displayed inner-diameter value, including the explanatory line, must use the authoritative two-decimal display rounding.
- The deployed explanatory-line raw floating-point artifact is explicitly excluded and must not alter the underlying calculation.
- Roll Length is a general multi-core-size calculation. The default `9.7 cm` outer core and `1.0 cm` wall are starting values, not a restriction; other valid outer/wall or direct-inner dimensions must be supported.
- The approved initial Roll Length regression baseline is cases R-01 through R-10 in `PRINTLAB-CALCULATOR-INVENTORY.md`.
- Corona & UV observed evidence covers every configured substrate/coating/surface combination at `15 m/min` and every substrate/coating combination at speeds `0`, `0.5`, `15`, and `40 m/min`; the captured values matched the current source-backed rules with zero mismatches.
- Corona & UV requires an explicit speed from `0` through `40 m/min`, inclusive, in `0.5 m/min` increments. Explicit `0` is the valid stopped-web case. Blank, negative, above-maximum, non-numeric, and off-step values must not produce calculation results.
- The deployed acceptance of blank, negative, above-maximum, and off-step speed values is an excluded validation mismatch under D-037 and must not change any valid-input calculation behavior.
- The approved initial Corona & UV regression baseline is the complete configured matrix and representative cases U-01 through U-06 in `PRINTLAB-CALCULATOR-INVENTORY.md`, with invalid speed acceptance excluded under D-037.
- The user-facing module name is **Die Cut Designer**. Legacy code identifiers such as `DieCutCalculator` may remain unchanged where they identify existing implementation sources.
- Die Cut Designer observed evidence at legacy commit `3d4ca9b` covers seed geometry, width and repeat failures, rotated and circular layouts, fixed plate margin, advanced purchase readiness, blocked exports, library duplication/archive/restore, local save/reload, and phone layout.
- The current Die Cut Designer behavior is the authoritative no-change migration baseline under D-040. Geometry validity, purchase-specification readiness, final human review/manual sending, and the current Simple/Advanced distinction must be preserved as implemented.
- Preserve current invalid-geometry blocking and displayed reason text without correction during migration.
- Preserve current integer normalization of fractional layout-count entries during migration.
- The approved initial Die Cut Designer regression baseline is cases DD-01 through DD-08 plus the characterized library, persistence, purchase, and phone workflows in `PRINTLAB-CALCULATOR-INVENTORY.md`.

For every calculator, capture:

1. Business purpose; the project owner is the confirmed operational authority
2. Required and optional inputs
3. Units, allowed ranges, and defaults
4. Formula with rounding rules
5. Waste and allowance rules
6. Output fields and generated documents
7. At least five known input/output validation examples
8. Whether results are saved, shared, duplicated, or attached to a job
9. Versioning requirements when a formula changes
10. The editing and approval/activation workflow for formula changes

Candidate tools shown in the prototype are illustrative: label, roll, ink, layout, cost, and waste calculations.

## Inventory

Define materials, rolls, batches, locations, suppliers, quantities, units, thresholds, receiving, picking, adjustments, reservations, returns, counts, and write-off workflows. Identify which data currently belongs to Papirlager.

The consolidated initial Papirlager / Material Inventory functional baseline below is approved under D-075. Technical architecture and every operational migration or cutover action remain separately gated.

Material Inventory contains substrates and coatings/adhesives. Die cuts are excluded and belong to the Die Cut Designer / Die Library.

- Each Lak & Lim product records full-container quantity and kilograms per container.
- Total available kilograms equal full-container count multiplied by kilograms per container.
- Each product has an editable low-stock trigger expressed in full containers; total kilograms do not control the warning.
- Example baseline: 15 full containers at 5 kg each show 75 kg total available with a low-stock trigger of 12 containers.
- Partial contents remaining inside opened containers are excluded from initial tracking.
- Lak & Lim low-stock uses persistent in-app and configurable email notifications.
- Each Lak & Lim product has one fixed kilograms-per-container value stored on the product record. The same product does not use simultaneous container-size groups.
- Each substrate and Lak & Lim product can have separate Receive and Pick QR codes. Die cuts are excluded from this material QR workflow.
- Substrate Receive selects the pending order or length group and confirms actual full-roll quantity and metres per roll. Substrate Pick removes one full roll and requires length-group selection when several exist.
- Lak & Lim Receive confirms full-container quantity; Pick removes one full container. Kilogram changes derive from the fixed kg-per-container value.
- Before any QR movement commits, show the exact product, action, quantity, length/weight, and resulting stock change for confirmation.
- QR movement history retains category, product, action, group/package value, quantity, before/after count, derived metre/kg change, actor/session context, and timestamp.
- Material Inventory embeds a Receive/Pick QR generator on each substrate and Lak & Lim product page.
- QR values use stable internal product and action identifiers rather than editable product names.
- Receive labels are green and marked `MODTAG / RECEIVE`; Pick labels are red and marked `PLUK / PICK`; both include readable product name and category.
- Users can preview and test-scan, download PNG, and print/export a formatted PDF label sheet. Reprinting does not change the active code.
- Protected QR replacement invalidates the previous pair and records actor, timestamp, product, and replaced identifiers in audit history.
- Detecting a QR code opens confirmation and never changes stock immediately.
- Material Inventory provides a protected `Correct stock` action targeting the exact substrate length group or Lak & Lim product.
- A correction shows before/after quantity and derived metre/kg effect, prevents negative stock, and requires `Physical count correction`, `Missed scan`, `Damaged/discarded`, `Incorrect receipt`, or `Other`; Other requires a note.
- Corrections append a new movement containing before/after values, derived effect, reason/note, timestamp, and actor/session context. Existing movement history is not edited or deleted.
- `Inventory correction` is separately assignable and held only by the project owner initially. Normal confirmed Receive and Pick movements do not require it.
- Suite removes the destructive inventory Clear history action and does not permit movement records to be edited or deleted through the application.
- Movement history is stored in the approved server-side database, paginated, and filterable by date, product, category, movement type, and reason. Authorized users can export CSV.
- History rows contain structured metadata without embedded images or large files and are included in automated backups.
- Database growth is monitored. A later approved policy may archive older history while keeping it searchable or exportable; records must not be silently destroyed.
- Final database, live retention, archive threshold/location, indexing, backup schedule, and restoration procedures remain architecture and operating-policy decisions.
- Ordinary operational users may view, search, and filter inventory movement history.
- CSV export requires a separately assignable protected `Inventory history export` permission held only by the project owner initially.
- Inventory movement history access/export is separate from protected security-audit access. Each export logs requester, timestamp, filters/date range, and format in the security audit log.
- Each substrate and Lak & Lim product has one fixed physical storage location. All roll-length groups or containers for that product share it.
- Per-roll, per-container, and simultaneous multi-location tracking are excluded initially.
- Product location appears in details and relevant receive, pick, and scan confirmation views; authorized changes are audited.
- Each substrate product has one fixed width in millimetres. A new width creates a separate product record, even when the display name is the same.
- Interfaces identify same-name substrates by name plus width. Each product has an independent stable ID, stock groups/counts, low-stock trigger, location, QR pair, pending orders, movement history, and active/inactive state.
- Metres per roll remain purchase-order/receipt-group data and are not fixed by the substrate product width.
- Substrate master fields are display name, supplier/manufacturer, supplier product code, fixed width in mm, material family, appearance, thickness in µm or grammage in g/m² where applicable, treatment specification, core diameter in mm, fixed location, low-stock roll count, optional technical notes, and active/archived status.
- Self-adhesive constructions use applicable face-material, adhesive, and liner codes. Film products use applicable thickness, appearance, and surface/treatment fields; non-applicable fields are omitted.
- Purchase/receipt groups store rolls ordered/received, metres per roll, order and delivery dates, supplier reference, optional supplier-provided best-before date, and ordered-versus-actual differences.
- Total metres equal roll count × metres per roll. Total square metres equal width in metres × total metres.
- Exclude customer/delivery address, pallet number, individual reel number, shipment barcode, pallet dimensions/weight, individual splice/joint information, and supplier label-print date from initial inventory records.
- Different supplier constructions use separate substrate product records even when friendly name and width match. Interfaces distinguish them by supplier/manufacturer and supplier construction/product code.
- Separate products may share a category/reporting group for search and aggregate reporting, but stock, technical data, QR codes, thresholds, locations, orders, and movement history remain independent.
- Different supplier constructions are not automatically classified as interchangeable.
- Planned production jobs do not reserve, allocate, or reduce substrate inventory. Displayed quantity remains the physical full-roll count until a confirmed Pick movement.
- Reserved/allocated quantities, reservation expiry, and job-release workflows are excluded initially.
- A confirmed substrate Pick permanently removes the roll from available warehouse stock. Picked rolls stay in the print room to climatize and are not returned to inventory.
- Suite does not provide a substrate Return action. Job changes, unused picked rolls, opened state, and partial consumption do not restore or alter full-roll stock.
- Confirmed Pick history is sufficient for print-room transfer. Suite does not track print-room balances, climatization timing/readiness, or job linkage initially.
- Material Inventory includes a protected Stock count workflow. It shows expected quantities, accepts non-negative whole-number physical counts, calculates differences, and requires review before confirmation.
- Substrates are counted per product/roll-length group; Lak & Lim is counted in full containers; rolls already picked to the print room are excluded.
- Equal counts create no movement. Each confirmed difference appends a physical-count correction with expected, actual, difference, derived metre/kg effect, timestamp, and actor/session context.
- Stock-count sessions retain date, scope, counted values, differences, confirmer, and correction references and require Inventory correction permission.
- Material Inventory and Die Cut Designer / Die Library use central PrintLab Suite accounts, sessions, and permissions without a separate inventory login or user list.
- Papirlager passwords/credentials do not migrate. Its user administration remains untouched while the legacy application operates and is retired only with approved cutover.
- Inventory correction, history export, material-product administration, QR replacement, order administration, and notification-recipient configuration remain separately assignable protected Suite permissions held by the project owner initially.
- Material data migrates first into a non-authoritative test copy, is enriched with approved Suite fields, and is reconciled against unchanged authoritative Papirlager data and a physical Stock count.
- Approved physical counts establish Suite opening quantities when Papirlager differs; reconciliation differences remain recorded.
- Final cutover requires separate approval to stop Papirlager movements, take a final export, reconcile stock and pending orders, validate groups/counts, and obtain project-owner approval before Suite becomes authoritative.
- The untouched Papirlager application remains available for an approved rollback period. Users stop operating it only through later separate approval; Suite never edits, disables, disconnects, reads, or writes it directly.
- When a reliable export exists, import Papirlager movements as visibly labelled read-only `Legacy Papirlager history`, retaining only source fields and never inventing missing Suite-era metadata.
- Legacy movements do not establish or recalculate opening stock; approved physical reconciliation does.
- If structured import is unreliable or unavailable, retain a dated protected CSV archive instead of delaying migration or fabricating records.
- Before cutover, generate, print, and test-scan Suite Receive/Pick QR pairs for every migrated substrate and Lak & Lim product.
- When Suite becomes authoritative, replace active Papirlager labels with Suite labels; Suite does not accept old Papirlager QR values and both label sets are not active simultaneously.
- Preserve legacy QR mappings and printable artifacts only in the protected rollback archive for use if an approved rollback reactivates Papirlager.
- Under D-152, migration QR pairs are staged and tested without enabling stock movements; activation is a separate owner-approved cutover action following physical verification. The owner supplies legacy mappings and artifacts to the protected rollback archive; rehearsal remains non-authoritative.
- No current Papirlager QR generation, removal, replacement, or invalidation is authorized.

### Observed Papirlager baseline

- The initial read-only Papirlager workflow and data inventory is recorded in `PAPIRLAGER-INVENTORY.md`.
- Current Papirlager uses three categories: media, dies, and coatings/adhesives.
- Current stock is represented as product-level whole-item counts with a minimum threshold, not as kilometres, remaining roll length, batches, locations, or individually identified rolls.
- Observed movements are received or picked and record before/after quantities, movement quantity, category, product, and timestamp.
- Observed workflows include direct stock adjustment, QR receive/pick processing, low-stock warnings, expected delivery acknowledgement, delivery confirmation, product creation/editing, media reordering, movement history, and basic user administration.
- The Suite prototype's material quantities, locations, and scanner results remain illustrative and are not Papirlager requirements.
- Suite preserves Papirlager's whole-item media count and records the requested full-roll length in metres on each media purchase order or receipt group.
- Metres per roll are chosen by the project owner when ordering; they are not permanently fixed on the substrate type. A normal order such as `12 × 4,000 m` requests twelve full rolls containing 4,000 metres each, while a special order may use another length.
- Available metres for a substrate equal the sum of full-roll count multiplied by metres per roll across its received purchase groups.
- Multiple full-roll lengths may coexist for one substrate. Suite must keep separate whole-roll counts for each metres-per-roll group and also show combined roll and metre totals for the substrate.
- A media pick removes one whole roll from the length group actually taken. When only one group exists it is selected automatically; when multiple groups exist the operator must select the actual metres-per-roll group before confirming.
- The movement history must retain the selected metres per roll and metre change in addition to the substrate, roll quantity, before/after group count, and timestamp.
- A media purchase order does not add available stock until physical receipt is confirmed. The receiving operator must confirm actual roll quantity and actual metres per roll against the ordered values.
- Suite adds only the confirmed actual rolls and retains the ordered values, actual values, and any quantity or length variance. A changed roll length is assigned to its matching stock group.
- Receipt history must retain actual roll quantity, metres per roll, metre increase, before/after group count, timestamp, and associated order context where available.
- Each media/substrate type has an owner-editable low-stock threshold expressed as a number of full rolls.
- Media low-stock status begins when the combined available full-roll count reaches or falls below that substrate's configured threshold. Available metres remain visible but do not trigger the warning.
- Dies and coatings/adhesives retain item-count minimums unless separately approved otherwise.
- In the initial version, Suite alerts the project owner to low stock but does not create or send the supplier purchase order. The project owner purchases through the existing external process.
- After ordering externally, the project owner records a pending media order in Suite for tracking through physical receipt.
- The current Papirlager date-only `Bestilt` prompt is replaced by a structured `Register order` record. Substrate is prefilled; roll quantity, metres per roll, and expected delivery date are required; order date defaults to today and is editable; supplier, order/reference number, and notes or special-order details are optional.
- The order record displays total ordered metres as roll quantity multiplied by metres per roll. Saving a pending order does not add stock.
- Inventory email events are: immediate first low-stock threshold crossing; expected-delivery-date reminder; one daily overdue-delivery digest until resolved; and immediate ordered-versus-actual receipt variance. Do not repeat low-stock email while an active pending order exists and do not email for a matching successful receipt.
- Inventory notification recipients must be configurable from the initial release through protected system configuration without code changes or redeployment. Recipient changes must be audited.
- Multiple recipients are supported. Each recipient independently subscribes to low-stock alerts, delivery reminders, overdue summaries, and receipt-variance alerts.
- Substrate-specific and inventory-category-specific recipient routing are excluded from the initial version.
- Email-provider selection and technical delivery architecture remain deferred; credentials and secrets must not be stored in Git.
- Pending media order states are `Awaiting delivery`, `Partially received`, `Received`, `Overdue`, and `Cancelled`. Overdue is derived when the expected date passes with quantity still open.
- Partial receipt adds only confirmed physical rolls and retains the remaining ordered quantity as open.
- Authorized actions are edit order details, change expected delivery date, receive full or partial delivery, cancel with a required reason, and close an undelivered remainder with a required reason.
- Order edits, date changes, receipts, cancellations, and remainder closure must retain actor, timestamp, before/after values, and required reasons in the audit history.
- Rolls shown in available media stock are normally full rolls. Initial scope does not identify individual rolls or track partial-roll remaining length; picking removes one whole roll.
- Metre length and the derived metre total apply to media/substrates, not dies or coatings/adhesives unless separately approved.

## Die library

**2026-12-15 update (D-176/D-177):** The owner will create die records from scratch. No existing die records, designer data or files are to be imported. Earlier references below to copying and reconciling Papirlager die records are superseded for establishing the Suite library; physical verification, the source-of-truth transition and cutover safeguards still require a separately approved plan. A label preset may optionally have one active die plate; the same plate may not be active on multiple presets, and the link does not affect calculator values or calculations. Ordinary operators may remove the assignment and activate a replacement without administrator permission. Replacing a damaged plate records its discard and reduces its usable quantity, with the reason and audit required by D-054. The precise replacement flow and archiving and unavailable-plate handling remain to be decided.

Define die identity, dimensions, shape, lanes/across, gap, pitch, compatible equipment, location, availability, condition, maintenance history, files/images, and retirement rules.

- Die cuts are separate from substrate and coatings/adhesives inventory.
- Die Cut Designer / Die Library owns die usable physical quantity, dimensions, WINK number, geometry, equipment compatibility, supplier specification, files, and discard history.
- Identical physical dies use one shared record with a whole-number usable quantity. One is the working die; additional quantity represents new spares. A quantity of one is normal for infrequently used dies.
- Damaged dies are discarded immediately through an audited quantity adjustment and do not remain in damaged stock or enter repair/maintenance workflows.
- If a damaged active plate has no replacement, an operator may confirm its reasoned discard without administrator approval; save the discard, quantity decrease and active-assignment removal together, leaving the preset usable with no active plate. A decrease from one usable plate to zero must raise a persistent in-app alert to purchase a replacement (D-178); it does not automatically create or send an order. Handle stale concurrent changes and uncertain retries without double-discard or partial updates.
- If a damaged plate is replaced with an available spare of the same type, the operator reviews and confirms a reasoned audited discard, reduces usable quantity by one and keeps the same die type active. A decrease from two usable plates to one must also raise a persistent in-app purchase alert, independently of the configurable low-stock threshold (D-179). No automatic supplier purchase order or email is authorized.
- Die purchase alerts use needs-ordering, ordered/awaiting-delivery and overdue states; acknowledgment records user and time but does not resolve the need. A confirmed receipt increases stock, and the purchase alert resolves when the ordered replacement quantity has been received; a partial delivery leaves the balance visible. Maintain one open purchase alert per die type and prevent duplicate receipts on retry. The affected die's own low-stock warning remains while quantity is at or below its threshold, even if the purchase alert has resolved (D-180).
- The owner or a user with die-purchasing permission records and manages externally placed orders; a named operator with a separate die-receipt permission can confirm actual receipts without administrator approval, and signed-in users can view status. An authorized purchaser can review and confirm order changes with before/after history; ordered quantity cannot be reduced below received quantity. Cancellation or closure of an undelivered remainder requires a reason, preserves received stock and history, and returns to Needs ordering if the need remains (D-181). Concurrent changes require fresh review and retries must not duplicate receipt. Exact permission codes and MFA remain for implementation review.
- Die permissions and MFA (D-182): any signed-in named user views/searches, uses the designer and personal drafts, views orders/alerts and acknowledges alerts. Without MFA: `dies.designs_edit` (shared design save, file upload/archive, die archive/restore), `dies.plates_operate` (plate assignment and damaged-plate flows), `dies.receive` (actual receipt). With MFA: `dies.records_manage` (record creation with opening quantity, free quantity corrections), `dies.settings_manage` (thresholds, machine profiles), `dies.orders_manage` (orders, closing no-longer-needed alerts).
- Die records (D-189, D-190): every die record has a required WINK number. Name and WINK number are each unique among non-archived records, compared without regard to letter case and surrounding spaces; archived values may be reused, and restoring a die whose name or WINK number is taken is refused. Archive and restore require a reason. Before a shared save the browser validates the design with the unchanged legacy normalizer; the database enforces structural rules (D-188). A design save never changes usable quantity, and saving pins the die to the currently active machine-profile versions (D-185).
- Die plates and alerts (D-192–D-195): from the die record, holders of `dies.plates_operate` (no MFA) assign a die to one active label preset without a plate, remove it with a reason, or record a damaged plate with a reason as one atomic discard (−1) with one outcome: keep the same type (only with 2+ usable before), no replacement (preset shows No active plate) or switch the preset to another free active die. Retries reuse the request id and never discard twice. Holders of `dies.records_manage` (MFA) correct usable quantity with a reason. Purchase alerts follow the threshold rule in D-193 (superseding the fixed 2→1/1→0 alerts of D-178/D-179); any signed-in user may acknowledge, and holders of `dies.orders_manage` (MFA) close No longer needed alerts with a reason. Archiving clears the plate's preset link after showing the preset (D-186). The Label Calculator shows each preset's plate read-only and its calculations are unchanged.
- Die files (D-184, D-199, D-200): every signed-in user can list a die's files and download them through private links that last one minute. Holders of `dies.designs_edit` add PDF, PNG, JPEG or WebP files of at most 20 MB under a name; the server checks the file's real type, not only its name. A file with the same name (ignoring letter case and extra spaces) becomes the next version and earlier versions are kept. Archiving and restoring a version require a reason; nothing is deleted. Files cannot be added to an archived die. Files never affect purchase readiness.
- Personal die drafts (D-183, D-201): only for existing dies. A designer saves the open design as a personal draft in this browser; it is visible only to its author while signed in, is not encrypted (the drafts page says so), and is deleted 30 days after its last edit, with a warning in the last 7 days. Opening a draft works offline. Saving submits it to the shared record against the version it started from; if the record changed since, a side-by-side review (name, label, layout, gaps, profile versions) is shown and the author must explicitly choose to submit over the current version or keep editing. A successful submit removes the draft. Drafts hold design values only.
- Die orders and receipts (D-196–D-198): holders of `dies.orders_manage` (MFA) record an externally placed supplier order (ordered plates, expected delivery date, optional supplier reference) only against a purchase alert in Needs ordering, which then shows Ordered; a die has at most one open order. They may change the quantity (always above what was received), date or reference with before/after history, cancel an unreceived order with a reason, or close the undelivered remainder of a partly received order with a reason; both return the alert to Needs ordering while the threshold is still reached (D-181). Holders of `dies.receive` (no MFA) confirm the plates that actually arrived, from 1 up to the outstanding quantity, only against an open order; retries never add plates twice. A full receipt resolves the alert when it lifts the quantity above the threshold, otherwise the alert returns to Needs ordering with acknowledgment cleared (D-197). Overdue is shown when the expected date (Copenhagen) has passed. An open order blocks archiving its die and closing its alert. Nothing is sent to suppliers and no email is sent.
- Personal design drafts (D-183) remain on the device after sign-out, are usable only by their author's signed-in session, expire 30 days after last edit, disclose unencrypted local storage, require the author's live online session for shared save, stop on stale versions and cannot prepare stock, assignment, order or receipt actions. No manager adoption.
- Die attachments (D-184): PDF, PNG, JPEG, WebP up to 20 MB each; replacement keeps prior versions; private signed-link download for signed-in users; upload/archive with `dies.designs_edit`; included in backup/restore scope; legacy reference-file readiness unchanged.
- Machine profiles (D-185) are immutable versions entered manually with MFA, starting empty; saved designs keep their pinned version and show when a newer version exists; adoption requires an editor's preview and re-save. Calculations are unchanged.
- The shared library (D-186) has no JSON import and no permanent deletion; records are archived/restored with audit. Archiving an assigned plate clears its preset assignment in the same audited operation.
- Purchase alerts (D-187) are re-flagged and their acknowledgment cleared when the need increases while open; when the need disappears they show No longer needed until a die purchaser closes them with a reason.
- Individual die IDs, per-die QR codes, per-die locations, conditions, availability states, and maintenance histories are excluded from initial scope.
- Each die record has an independently editable low-stock trigger expressed as usable die quantity. Low-stock begins at or below that count.
- Die low-stock uses persistent in-app alerts. *(The configurable email recipient/event policy originally listed here is superseded by D-166: operational alerts are in-app only and no email is sent.)*
- Changing a die low-stock trigger is protected system configuration and must be audited.
- *(Superseded by D-176 for establishing the library: die records are created manually in Suite and nothing is copied or imported from Papirlager.)* Papirlager die records are copied and reconciled while Papirlager remains unchanged and authoritative. Suite becomes authoritative only after project-owner approval of the migrated records and rollback readiness.
- Users stop operating Papirlager's die section only through a separately approved later migration step; Suite does not edit or disconnect it and permanent dual operational use is not allowed. *(Still applies under D-176: the physical-count check, source-of-truth transition and cutover need a separately approved plan.)*

## Scanner

Define barcode standards, scanner devices, phone/camera support, actions after scanning, offline needs, validation, error recovery, and label-printing requirements.

## Integration

PrintLab Suite must remain technically independent from the existing PrintLab app and Papirlager.

- Suite must not use a runtime API, database connection, shared authentication/session, shared file storage, service dependency, direct read/write access, or automatic synchronization with either legacy application.
- Legacy source code may be inspected without editing the legacy application. Useful code or behavior may be copied into an isolated Suite module and validated there.
- Improvements apply only to the Suite copy and must follow approved decisions. Proven production calculations remain unchanged unless a specific difference is explicitly approved.
- Owner-provided offline exports/files may be used for controlled one-time migration and reconciliation without granting Suite technical access to the source application.
- A future cutover changes which independent application users operate for a workflow; it does not connect, synchronize, or edit the legacy application.
- PrintLab and Papirlager remain untouched and do not depend on Suite.
- PrintLab Suite is the sole authority for all records stored inside Suite, including records created from approved owner-provided offline imports.
- Imported records become independent Suite records governed by Suite validation, permissions, audit, backup, and change rules.
- Suite must not depend on legacy identifier lookup, database joins, fallback requests, runtime verification, or legacy-system availability.
- Offline migration begins only when the authorized project owner manually supplies/uploads a file; Suite never fetches a file automatically from a legacy application.
- Under D-149, the initial preview accepts CSV with explicit mappings, requires the designated owner, a live session, and MFA, and keeps preview data only in memory until closed. File and approval-evidence retention is deferred to task 30.
- Under D-150, retain the original CSV and reconciliation evidence in protected database records accessible to the designated owner with MFA, without automatic deletion until a separate policy is approved. Withdraw only before dependent operational activity, using recorded reversing changes and retaining both attempts.
- Under D-151, matching substrate rows represent separate length groups only when supplier, product code and mapped product details match. Flag conflicting details and potential existing-product matches for explicit review, without automatic overwrite.
- Validate file structure, required values, duplicates, and mappings before authoritative change; list invalid, duplicate, and unmapped rows without silent guesses.
- Preview imports in an isolated non-authoritative review area with create/skip/flag counts and reconciliation against approved rules and physical counts.
- Only the project owner initially approves final import. Retain the supplied file, validation/mapping/exception evidence, approver/time, and final summary under the later approved retention/security policy.
- At migration time, provide step-by-step non-technical guidance through file acquisition, upload, mapping, exception resolution, physical reconciliation, review, approval, or safe cancellation.
- A non-authoritative test import may be cancelled and discarded. An owner-approved opening import may be withdrawn and rerun only before any real Suite operation depends on it, retaining both attempts and the reason.
- After a real receive, pick, correction, count, order, or other dependent event, never delete, overwrite, or silently rerun the opening import; use approved append-only correction/amendment workflows.

## Maintainability and developer handoff

- Before every implementation task, reread the approved implementation plan and mandatory project records; implement only the active slice and trace material behavior to approved requirements/decisions.
- Do not invent uncovered production behavior. Stop before any material deviation or newly discovered case that affects behavior, calculations, units, data, permissions, workflow, architecture, provider boundaries, recovery, or acceptance; obtain project-owner approval and update the governing records first.
- Follow `DEVELOPMENT-STANDARDS.md` for all production Suite code.
- Organize code by clear domain/application responsibility with narrow documented interfaces and no hidden cross-module dependency.
- Use descriptive names, explicit units, documented data ownership/permissions/failure behavior, and decision references for important business rules.
- Comments explain non-obvious reasoning, constraints, edge cases, and safety boundaries rather than repeating trivial syntax.
- Each copied legacy module records its exact source revision/snapshot, files/functions used, regression baseline, approved differences, and decision references. It never auto-updates from the legacy application.
- Maintain proportionate automated tests and approved characterization/regression evidence for production behavior.
- Maintain developer setup, module/architecture maps, data-contract/schema, migration, operating, and troubleshooting guidance as implementation progresses.
- A feature is incomplete if required documentation, provenance, tests, decision links, or future-developer handoff information is missing.

## Initial MVP scope

- D-165 supersedes the first-release module exclusions below: the first release is now planned to include stock viewing, online/offline Receive and Pick, Label Calculator, Die Cut Designer and Die Library with reconciled Papirlager die records. Release readiness, security, recovery, migration and explicit approval gates still apply; other modules may be released later. The following D-097 scope statements are historical where inconsistent with D-165.
- The first release target is the Operational Inventory MVP under D-097.
- Include Suite accounts/permissions/security/audit foundations, responsive bilingual shell, substrates and Lak & Lim Material Inventory, receive/pick, orders, email notifications, QR labels, corrections, stock counts, movement history, action-first dashboard, and guided offline import/reconciliation.
- Defer Suite calculator and Die Cut Designer / Die Library copies to later regression-tested releases without removing them from final scope.
- MVP sequencing never authorizes a connection to or change in the existing PrintLab or Papirlager applications.
- The MVP excludes Suite calculators, Die Cut Designer, and Die Library; consequently its dashboard excludes their alerts, activity, and shortcuts.
- Show no disabled coming-soon modules, fake prototype data, simulated production actions, or unfinished navigation.
- Include no legacy-application link, button, embedded view, or automatic handoff.
- MVP navigation shows only completed modules; its dashboard covers substrate/Lak & Lim stock, orders, deliveries, receipt variances, and inventory activity.
- Later calculator/die interface elements appear only after those modules pass their approved regression and release gates.

### MVP functional release gate

- Demonstrate included workflows for up to five users on approved shared Windows PCs, personal PCs, and phones, onsite and remotely.
- Verify approved identity, permission, MFA, session, protected-action, and audit behavior.
- Verify complete substrate/Lak & Lim product, stock, QR, order, email, dashboard, correction, count, history, export, and guided offline-import workflows against their approved decisions.
- Test representative concurrent operations and prove they do not create negative stock, duplicate movements, lost updates, or silent quantity corruption.
- Verify English/Danish, responsive layouts, keyboard use, text/icon status cues, and supported phone-camera workflows.
- Demonstrate backup and restoration before accepting real operational data.
- Require an end-to-end project-owner acceptance run and explicit go-live approval; automated tests alone do not authorize production use.
- Do not go live with a known defect that can cause incorrect/lost stock, duplicate movement, permission bypass, missing required audit/history, failed restore, credential/protected-data exposure, or a blocked core workflow on an approved device.
- Allow a minor visual/convenience issue only when its impact and safe workaround are documented and explicitly accepted by the project owner.
- Common pages and confirmed actions should normally respond within three seconds under representative reasonable onsite/remote conditions; report exceptions.
- Dashboard changes must satisfy the approved 60-second visible refresh behavior.
- Immediate inventory emails should normally be handed to the configured provider within five minutes; provider delay/failure must be visible, recorded, and safely retryable.

## Application delivery

- Deliver PrintLab Suite as one responsive browser-based web application for supported desktop and mobile browsers.
- Do not require native Windows, Android, or iPhone applications and do not make PWA installation an MVP dependency.
- Preserve the same approved functionality and permission behavior on the responsive mobile web interface.
- Phone QR scanning uses the secure HTTPS web application and normal browser camera permission.
- Optional browser-provided home-screen shortcuts do not create a separate application or codebase.
- Allow temporary offline capture only for substrate and Lak & Lim Receive/Pick movements; corrections, counts, imports, QR replacement, order administration, identity/permissions, recipients, and configuration remain online-only.
- Store offline movements locally with unique idempotency IDs and required actor/session/device, product/action, quantity/group/package, local-time, and last-known-version context.
- Under D-145, the minimum offline snapshot and pending queue use unencrypted browser-local storage and the last verified named session. Pending items survive restart and sign-out; remote revocation must be checked after reconnection.
- Label offline movements `Pending sync`; they are not authoritative shared stock until the server confirms synchronization.
- Sync when connectivity returns while the app is available and provide `Sync now`. Do not rely solely on browser background sync.
- The server processes each operation once atomically, rechecks permission/non-negative stock/current state, and returns `Synced`, `Rejected`, or `Needs review` with a reason.
- Never silently lose, duplicate, or overwrite pending movements. Conflicts remain visible for approved review and cannot create negative stock.
- Under D-146, synchronize only against the matching currently authorized session; retain other-session items and conflicts for separately permissioned MFA-protected review and audited cancellation. The browser-stored capture session is not tamper-proof evidence.
- Implement the frontend with React, TypeScript, and Vite as a client-side responsive web application without server-side rendering.
- Produce portable static assets that can run on compatible Simply.com HTTPS webhosting or another static host/company server.
- Keep static hosting provider concerns outside domain/business modules and do not require a persistent Node.js frontend server.
- Use service-worker/cache support and IndexedDB for approved offline behavior without requiring PWA installation.

## Initial backend platform

- Use managed Supabase initially for PostgreSQL, Suite authentication/sessions/TOTP MFA, protected file storage where required, and trusted server-side/database functions.
- Apply least-privilege grants and tested Row Level Security; do not rely on frontend visibility to enforce authorization.
- Execute stock-changing, offline-sync, order, correction, count, import, and protected administrative operations atomically in the trusted backend with permission, validation, idempotency/concurrency, history, and audit enforcement.
- Version schema, migrations, grants, policies/tests, functions, types, safe fixtures, and configuration templates in Git while excluding every secret, credential, and production record.
- Prefer standard PostgreSQL and isolate Supabase-specific Auth/Storage/function APIs behind documented adapters for later company-server migration.
- Maintain approved independent logical exports and restoration tests in addition to provider backups.
- Reserve the existing blank hosted `PrintLab Suite` Supabase project as the real production project and leave it untouched until a separately approved production-release step.
- Use a separate hosted `PrintLab Suite Development` project in the same organization and Frankfurt region for development, fake seed data, database/policy testing, and later separately approved non-production acceptance work.
- Keep production secrets/data out of the development project; mark all test users, emails, QR labels, imports, and fixtures as non-production.
- Treat version-controlled migrations/configuration as the source of truth and apply the exact reviewed set to production only after explicit release approval; never build or alter production manually through the dashboard.
- The hosted-development exception under D-126 replaces the local CLI/Docker and former staging/production assignment in D-106 because the current Windows computer cannot install the required container runtime.
- Do not deploy automatically to production; require validation evidence and explicit approval.
- Present username/password login even though Supabase Auth internally authenticates by its supported identifier. A trusted adapter maps normalized username to a hidden internal Auth identity.
- Never store/log passwords or hashes in Suite application/profile tables, logs, audit metadata, or Git; pass credentials only through the protected Auth verification flow.
- Keep optional real email separate from username/internal login identity and use it only for approved contact/recovery purposes.
- Keep registration owner-controlled, return generic login failures, apply approved rate limiting/monitoring, and enforce TOTP assurance after password verification where required.
- Isolate username mapping and session translation behind a documented replaceable identity interface while preserving recovery, break-glass, revocation, and audit rules.
- Permit offline Receive/Pick capture only after the browser/device has established an approved online named session.
- Record the named or shared named-account attribution and a stable non-secret device/session identifier on each queued movement and label it `Pending sync — not yet confirmed`.
- At sync, recheck current account/session, permission/context, product/group/package, idempotency, and stock; only accepted server results change shared stock/history.
- Reject or flag for protected review any queued movement whose account, session or permission was revoked while offline; never silently accept or discard it.
- Offline operation cannot bypass MFA or expose online-only protected actions. Pending items survive ordinary browser restart, and voluntary sign-out warns about unsynchronized work.

## Transactional email platform

- Use Brevo initially through trusted server-side adapters for inventory notifications and approved Auth/recovery mail; never expose provider credentials to the browser.
- Use a durable Suite-owned outbox with deterministic event identity, recipient/event data, attempt/result timestamps, provider ID, and status to prevent duplicate logical notifications and support safe retry.
- Under D-147, retain uncertain sends for review without automatic resend until delivery is confirmed or a protected reviewer explicitly approves a resend; confirmed failures may be retried.
- Validate Brevo webhooks and record delivery, delay, bounce, blocked/suppressed, complaint/spam, and error outcomes required for operational visibility.
- Authenticate a separate transactional sender/subdomain without moving ordinary company mailboxes. Restrict staging to approved test recipients and clearly mark non-production messages.
- Keep templates, outbox/retry logic, and provider mapping replaceable; do not place Brevo/Supabase secrets in Git.

## Frontend hosting

- Build and validate locally, then use Vercel's official 14-day Pro trial only for the final hosted acceptance period while Supabase remains the separate backend/database/auth platform.
- Do not use Vercel Hobby for the company application and do not add a payment method or recurring Vercel charge under the approved initial delivery path.
- Move the accepted static frontend to the approved company host before the trial expires; if that cannot be completed, stop for a new hosting decision rather than silently changing plan.
- Preserve provider-neutral static output so the frontend can move later to Simply.com, another static host, or a company server.
- Use preview deployments only with staging-safe configuration and no production data/secrets.
- Production release requires the exact intended commit/build to pass required checks and receive explicit promotion/release approval; a normal push is not production authorization.
- Keep preview/staging and production configuration separate. Only public frontend values may enter the browser; privileged provider/database/email credentials remain server-side.
- Support frontend rollback to a known-good build without automatically changing database state.

## Backup and recovery

- Use free company-controlled local logical exports rather than paid Supabase automatic backup or Point-in-Time Recovery for the initial application.
- Back up database roles, schema, application/authentication data, and any other required restorable database state through the supported Supabase export process.
- Back up Storage file content separately from its database metadata.
- Keep backup credentials and production data out of Git, protect backup custody, and document the complete backup and restore procedure.
- Demonstrate a successful full restore before go-live.
- Provide a documented owner-run backup tool on the designated company Windows computer; do not require an automatic Windows schedule.
- Manually back up at the end of every working day in which operational data may have changed and immediately before imports, database migrations, major configuration changes, Supabase-project moves, or hosting migrations.
- Report an unmistakable success or failure for the complete database/authentication and Storage backup set; never count a partial or failed export as a valid backup.
- Guide the project owner through the first backup and restore rehearsal.
- Retain four complete local backup sets per calendar month for six rolling months, with successful manual runs updating the current weekly slot and previous weekly slots preserved.
- Limit the retained history to 24 complete sets. Expire the oldest month only after a successful current backup and retained-set verification; never expire a valid set because a replacement run failed or was partial.
- Store retained backup sets only on the designated removable company USB drive, not on the company computer. Temporary computer-side working files may be removed only after the complete USB set is verified.
- Require the intended USB drive to be present, writable, sufficiently spacious, and completely verified. Fail visibly rather than silently redirecting to another destination.
- Disconnect and securely store the USB drive after backup. Document that a single USB drive remains a non-redundant physical failure/loss risk.
- Under D-154, unencrypted files may be retained on the designated USB; keep it in controlled custody because its authentication and business data are readable by anyone with the drive.
- Verify backup write and recovery access as part of the backup/restore evidence.
- Restore a complete USB backup into an isolated local or non-production environment before go-live and at least every six months afterward; never overwrite live production merely for a rehearsal.
- Verify database roles/schema/data, authentication records, Storage content when applicable, and usable application recovery. Record the set/date/operator/target/result/checks/issues/actions/retest without committing secrets or production-sensitive content.
- Block go-live after a failed or incomplete initial rehearsal. Treat a failed recurring rehearsal as an immediate recovery issue and require a successful corrective retest.
- On backup-run failure, preserve all previously valid sets, avoid expiry/deletion/overwrite, identify the failed stage with safe corrective guidance, and require the project owner to retry after correction.
- Do not label a partial set successful, silently redirect its destination, or retain an unapproved PC archive. Keep Suite operational use available while the visible unresolved backup task awaits a complete successful retry.
- Identify the designated company USB by both a clear owner-assigned label and a stable unique volume/device identity; a drive letter alone is not sufficient. Stop safely on either mismatch.
- Disconnect the drive after verified use and keep it in the secure owner-selected company location. Never record its exact physical location or custody secrets in Git, Suite, committed runbooks, screenshots, manifests, or backup content.
- Review the final owner runbook and implementation evidence before production use.

## Technical error monitoring

- Use a protected Supabase technical-event store within the free-plan limits rather than a paid external monitoring service initially.
- Show users a clear bilingual non-technical error plus a unique reference ID; do not expose stack traces, SQL, provider responses, or secrets.
- Record only the diagnostic minimum: reference ID, time, environment/build, module/operation, severity, stable code, sanitized correlation/result, and necessary user/shared-session/device/browser context.
- Never log passwords/hashes, MFA material, session/access/refresh tokens, provider/database/email keys, recovery or backup secrets, complete request bodies, or unnecessary production/customer content.
- Keep technical diagnostics separate from immutable security audit, inventory/order history, import evidence, and backup evidence.
- Send deduplicated/rate-limited critical-failure email through the approved Brevo outbox to configurable technical recipients using safe summary/reference context only.
- Under D-148, technical-alert recipients use a separate list managed under the protected `system.configure` permission; incident review remains protected by `technical.integrations`.
- Logging/alert failure never changes the atomic business result or silently treats a failed operation as successful.
- Retain technical events for 90 days with a hard maximum of 10,000 events. Remove expired events and then the oldest noncritical events first; if still over the cap, remove the oldest remaining technical events while preserving separate Brevo delivery evidence.
- Restrict cleanup to the technical-event store; never shorten security audit, stock/order/import history, outbox, backup, or restore evidence through technical-log retention.
- Run deterministic trusted cleanup and retain a non-sensitive run summary. Permit approved sanitized export before expiry for an active investigation.
- Classify technical events as Warning when the operation succeeds with nonessential degradation/retry/fallback, Error when it fails safely without an incorrect partial result, and Critical when stock/data integrity, authorization, secret exposure, core availability, or backup recovery may be compromised.
- Show/log isolated Errors without immediate email; create an immediate Brevo alert for Critical events. Map stable codes/outcomes to severity in trusted reviewed rules rather than trusting browser-supplied severity.
- Permit related repeated Warnings/Errors to escalate only through approved grouping/rate rules; never send one email for every identical repeat. Severity never changes the business operation's authoritative result or required audit/history.
- Show ordinary users only the safe bilingual message/reference ID. Require protected Technical integrations permission for sanitized technical-log search, view, and export; the project owner holds it initially.
- Keep authorized access read-only at the individual-event level and subject to the 90-day/cap cleanup. Apply the same secret/content exclusions to every screen/export.
- Security-audit protected log views/exports with actor, time, action/result, filters/scope, and export identifier without duplicating diagnostic payloads. Do not merge this permission with audit, user, formula, or other protected permissions.
- Email the first Critical incident immediately. Group only the same stable incident/environment signature for 30 minutes, retaining repeat count, first/last time, and representative references instead of emailing every occurrence.
- If unresolved, send one reminder four hours after the first alert and no further automatic recurring reminders. Send one recovery email only after trusted evidence or authorized technical review confirms resolution.
- Use deterministic outbox identities for alert/reminder/recovery retries and safe content only. Treat different Critical signatures as separate incidents.
- Complete exact recipient configuration during implementation/operating setup before production use.

