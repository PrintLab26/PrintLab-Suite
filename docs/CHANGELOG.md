# Changelog

This file records completed project changes. Planned work belongs in `NEXT-STEPS.md` or the requirements records.

## 2026-11-11

- Confirmed an initial launch scope of up to five users.
- Confirmed initial device support for shared Windows PCs, personal PCs, and phones.
- Confirmed that the application must work onsite and remotely.
- Confirmed that phones must support the full application rather than a reduced workflow set.
- Limited unsigned ordinary operational access to eligible onsite company workstations.
- Required named-user sign-in for every remote session, including ordinary operational access.
- Confirmed PrintLab Suite-managed usernames and passwords instead of an existing company identity provider.
- Recorded Supabase as the preferred initial authentication provider, pending technical architecture review.
- Required an authentication design that can migrate to a company-managed server in the future.
- Disabled public self-registration and assigned account creation, deactivation, permission assignment, and password-reset initiation to the project owner.
- Allowed signed-in users to change their own passwords.
- Required MFA enrollment for named accounts used remotely and for all accounts with protected permissions.
- Exempted unsigned ordinary access on eligible onsite company workstations from MFA.
- Defined eligible unsigned-access workstations as company-owned or explicitly approved Windows PCs connected to the onsite company network.
- Required named-user sign-in on personal PCs and phones even when they are used onsite.
- Required named users to sign in with a unique project-owner-assigned username rather than an email address.
- Made email optional account metadata for recovery or contact purposes.
- Approved a NIST-aligned password policy with a 15-character minimum, support for at least 64 characters and passphrases, and no character-composition formula.
- Required common and compromised-password screening and event-driven password changes instead of routine expiry.
- Required direct identity verification before password or MFA recovery.
- Defined password recovery through a single-use temporary password, separate trusted delivery, and forced change at the next sign-in.
- Required identity-verified MFA revocation, replacement enrollment, and security-audit logging for password and MFA recovery events.
- Required named, timestamped audit records for authentication, account and permission administration, recovery, formula governance, system configuration, and technical integrations.
- Preserved shared/general identity without individual employee attribution for ordinary operational work.
- Added separately assignable protected audit access for viewing and export, initially held by the project owner.
- Made individual audit events immutable through the application for every user, including the project owner.
- Assigned every protected permission to the project owner for the initial launch while preserving independent assignment.
- Preserved separate formula editing and approval/activation actions despite their shared initial owner.
- Confirmed that no second trusted person will act as recovery administrator at launch.
- Required a secure owner-account emergency recovery method that does not depend on another PrintLab Suite user.
- Approved a company-owned one-time-use break-glass recovery pack stored securely outside PrintLab Suite, application data, and Git.
- Required break-glass use to revoke owner sessions, reset owner password and MFA, log the incident, and trigger immediate pack replacement.
- Rejected automatic inactivity and overall session timeouts and time-only MFA re-prompts.
- Defined named-session termination through explicit logout, account deactivation, credential recovery, break-glass recovery, administrator revocation, or another security-driven action.
- Added active-session visibility and one-or-all session revocation for named users plus session revocation for any user by the project owner.
- Required all affected sessions to be revoked after account deactivation, password reset, MFA reset, or break-glass recovery.
- Added lost-device session revocation and audit logging for session creation and revocation.
- Selected authenticator-app TOTP for MFA, excluded SMS and custom recovery codes, and allowed an optional second authenticator factor.
- Required audit logging for MFA factor enrollment, removal, and reset.
- Marked the access and security requirements baseline sufficient and deferred remaining implementation details to operating policy and Phase 4 architecture review.
- Deferred remaining remote-access, device-management, platform-support, and security implementation details to operating policy and Phase 4 architecture review.
- Added an initial read-only source inventory of the six active calculators in `Madfox88/PrintLab-App` at commit `3d4ca9bf7181d08f15926e3b471812799d481cbc`.
- Documented apparent purposes, inputs, outputs, implementation sources, validation state, and the recommended characterization order without changing the existing PrintLab application.
- Confirmed the project owner as operational authority for the existing PrintLab calculations.
- Approved the current calculations as the authoritative no-change migration baseline, with real examples used to prove parity rather than redesign formulas.
- Exercised the deployed Label Calculator through its real browser workflow and captured five exact characterization cases covering a standard job, multiple designs, maximum-lane enforcement, the Penta-Petit special path, and zero-label validation.
- Recorded the current multi-design negative-waste output exactly as observed so migration work cannot silently change existing behavior.
- Initially recorded the five captured cases as observed evidence pending project-owner acceptance.
- Approved the five captured Label Calculator cases as the initial regression baseline, including the existing negative-waste output in the multi-design case.
- Exercised the deployed Flowpack Calculator through its real browser workflow and captured five exact characterization cases covering a normal lookup, fractional table basis and rounding, multiple designs, maximum-lane enforcement, three-across mode, and zero-input validation.
- Recorded both the current per-row diecut-stop values and the overall operator stop reference, which is 15 m lower in the four calculated cases.
- Left the five Flowpack cases as observed evidence pending project-owner approval.
- Confirmed that the die-cut stop indicator belongs only to Flowpack and Candy Jar and marks the point 15 m before the final job length.
- Classified the deployed Flowpack row value that repeats final length under the die-cut-stop label as a non-authoritative display mismatch; the correct indicator remains the overall final-length-minus-15 m value.
- Approved the five corrected Flowpack cases as the initial regression baseline while explicitly excluding the deployed row-level die-cut-stop display mismatch.
- Exercised the deployed Candy Jar Calculator across all 14 configured Midi and Maxi overrides, both fallback paths, both small-job zero-stop boundaries, fractional input, zero, and negative input.
- Confirmed that the deployed Candy Jar Calculator does not currently report how many kilograms the printed foil can wrap.
- Added the approved derived output requirement `Printed foil enough for: X kg`, calculated from total clicks, 45 wrappers per click, and 190 pieces per kilogram, rounded to one decimal place.
- Preserved all existing Candy Jar overrides, adjustment, safety factors, clicks, length, and die-cut-stop behavior unchanged.
- Verified 20 positive live Candy Jar cases against the current source rules with zero mismatches and no console warnings or errors.
- Recorded the existing Maxi 1,296-jar override result of 8,041 clicks exactly as configured.
- Initially recorded that fractional jar quantities are currently accepted despite the piece unit and `min=1`, pending an owner decision.
- Required positive whole-number Candy Jar quantities and explicitly excluded the deployed fractional-input behavior from migration.
- Left the complete Candy Jar matrix as observed evidence pending project-owner approval.
- Approved the complete configured Candy Jar matrix as the initial regression baseline, with C-17 and C-18 retained only as excluded fractional-input evidence.
- Exercised the deployed Roll Length Calculator through both core modes, six positive geometry cases, four validation paths, and reset behavior.
- Verified all six positive results against the current source formula, unit conversions, and rounding with zero mismatches and no console errors.
- Recorded the explanatory-line floating-point artifact `7.699999999999999 cm` separately from the correct primary result of `7.7 cm`, pending owner direction.
- Required the Roll Length explanatory line to use the same authoritative rounded inner-diameter display as the primary result and excluded the raw floating-point artifact from migration.
- Approved cases R-01 through R-10 as the initial multi-core-size Roll Length regression baseline.
- Exercised all 99 configured Corona & UV substrate/coating/surface combinations at 15 m/min and matched every displayed UV and corona result to the current source-backed rules with zero mismatches.
- Exercised 132 Corona & UV speed-boundary combinations at 0, 0.5, 15, and 40 m/min with zero target-value mismatches or configured-output failures.
- Captured six representative exact Corona & UV cases covering fresh and aged PP, PE at maximum declared speed, heat-limited thin BOPP lamination, high-risk contamination guidance, power-cap warnings, and the stopped-web path.
- Recorded that the deployed speed field declares 0–40 m/min in 0.5 steps but accepts blank, negative, above-maximum, and off-step values; left the authoritative validation behavior pending owner direction.
- Required an explicit Corona & UV speed from 0 through 40 m/min in 0.5 m/min increments, retained explicit 0 as the stopped-web case, and rejected blank, negative, above-maximum, non-numeric, and off-step inputs without changing valid calculations.
- Approved the complete configured Corona & UV matrix and representative cases U-01 through U-06 as the initial regression baseline, with invalid speed acceptance excluded under D-037.
- Renamed the user-facing die-design module to Die Cut Designer while retaining legacy `DieCutCalculator` identifiers where they refer to existing source code.

## 2026-11-09

- Added three repository-specific Codex skills for architecture/integration review, Brand Kit v1.1 compliance, and workflow/regression testing.
- Added approved migration and behaviour-preservation rules to `AGENTS.md`.
- Recorded the two-level skills decision and preservation of imported production behaviour.
- Recorded the approved open-operational-access boundary while keeping formula changes and technical administration protected.
- Recorded that a shared/general identity is acceptable and individual employee attribution is not required.
- Recorded unsigned-in operational access on company workstations with separate access for protected administration.
- Recorded that the project owner can create users and assign their permissions.
- Recorded that named accounts can be used for both ordinary and permitted protected functions while sign-in remains optional for ordinary use.
- Recorded separately assignable protected permissions for user management, system configuration, technical integrations, and production-formula management.
- Separated formula editing permission from formula approval/activation so editing alone cannot make a formula operational.
- Allowed one trusted user to hold both formula permissions initially while preserving independent assignment for future two-person control.
- Preserved all application and prototype code unchanged.

## 2026-11-06

- Added permanent local working instructions in `AGENTS.md`.
- Added concise project memory and an ordered requirements-discovery queue.
- Added a Windows-friendly script for serving the existing static prototype locally.
- Verified the repository identity, approved design milestone, static asset references, documentation references, HTML structure, and JavaScript syntax.
