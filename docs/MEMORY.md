# Project Memory

Last updated: 2026-11-11

## Current project phase

Phase 3 — requirements discovery. The visual foundation is approved; production implementation is gated by functional discovery and validation.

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
- Signed-in users can change their own passwords.
- Named users sign in with a unique project-owner-assigned username rather than an email address.
- Email is optional account metadata for recovery or contact and is not required for sign-in.
- Passwords require at least 15 characters; at least 64 characters, spaces, and passphrases are supported.
- Character-composition formulas are not required, and new or changed passwords are checked against common, expected, and known-compromised values.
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
- Supabase implementation details, username format and change rules, password blocklist and rate-limiting implementation, temporary-password expiry and trusted delivery channels, TOTP implementation, break-glass pack generation, custody, storage medium, verification and testing, session-identification fields, revocation propagation, event-driven reauthentication, technical workstation and trusted-network recognition, additional remote-access controls, device-management expectations, supported browser or operating-system versions, and audit export format, retention, system-level archival and integrity controls remain for operating policy and architecture review.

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
- Completed an initial read-only source inventory of the six active calculators in `Madfox88/PrintLab-App` at commit `3d4ca9bf7181d08f15926e3b471812799d481cbc` and recorded it in `docs/PRINTLAB-CALCULATOR-INVENTORY.md`.

## Provisional

Prototype records, metrics, formulas, calculation outputs, fields, actions, workflows, module names, administrative ownership and configuration permissions, data models, integrations, and technical architecture remain illustrative and unapproved.

## Current task

Maintain the approved local prototype foundation and begin Die Cut Designer characterization without starting production architecture.

## Known blockers

- Security implementation details remain for operating policy and Phase 4 architecture review but no longer block functional discovery.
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
- Papirlager data ownership and workflows are not mapped.
- Inventory, die-library, scanner, dashboard, and integration requirements remain unapproved.

## Last completed action

Received project-owner approval for the complete Corona & UV regression baseline after approving the explicit `0–40 m/min` speed-validation rule.

## Next recommended action

Begin Die Cut Designer characterization while preserving its established operational behavior and the approved Digital Die Designer production constraints.

## Repository and deployment references

- Local repository: `C:\Users\Printlab\Documents\MD\PrintLab Suite`
- GitHub repository: `https://github.com/PrintLab26/PrintLab-Suite.git`
- Protected review build: `https://printlab-suite-mockup.multimarketi-6480.chatgpt.site`
- Hosting configuration: `.openai/hosting.json`
- Static prototype: `dist/`
- Original brand archive: `brand/source/PrintLab-Brand-Kit-v1.1.zip`
- No production deployment architecture has been selected.
