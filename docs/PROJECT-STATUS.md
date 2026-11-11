# Project Status

Last updated: 2026-11-11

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
- Named users use PrintLab Suite-managed usernames and passwords. Supabase is the preferred initial provider, pending architecture review, and future migration to a company-managed server is required.
- Registration is closed: the project owner manages account creation, deactivation, permissions, and password resets; signed-in users can change their own passwords.
- Named users sign in with a project-owner-assigned unique username; email is optional account metadata and is not required for sign-in.
- Passwords use a NIST-aligned policy: minimum 15 characters, support for at least 64 characters and passphrases, compromised-password screening, no composition formula, and no routine expiry.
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
- Final dashboard metrics
- Calculation catalogue and verified formulas
- Inventory data model and transaction rules
- Barcode formats and scanner hardware
- Die-library fields and lifecycle
- Security operating-policy and architecture implementation details, including provider configuration, device recognition, break-glass operations, session metadata, and audit retention/export/storage controls
- Data ownership and database technology
- PrintLab and Papirlager integration method
- Deployment and backup architecture
- Reporting, audit history, and export requirements

## Immediate next milestone

Begin Die Cut Designer characterization without changing its established operational behavior or the approved Digital Die Designer production constraints.

