# Decision Log

This file records durable product decisions. Add a dated entry when a decision changes project scope, architecture, workflow, data ownership, or the approved experience.

## D-001 — Build a new application

- Date: 2026-11-06
- Status: approved
- Decision: Build PrintLab Suite as a new, independent application.
- Reason: Preserve the working PrintLab and Papirlager applications and avoid coupling the new suite to assumptions in either legacy implementation.

## D-002 — Preserve legacy applications

- Date: 2026-11-06
- Status: approved
- Decision: Do not modify or replace PrintLab or Papirlager during branding, discovery, prototyping, or initial suite development.
- Consequence: Integration must be planned as a separate, reversible phase.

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
- Boundary: Do not rewrite or optimise proven formulas without explicit approval. Isolate imported functionality where practical, report integration mismatches without silent logic changes, and do not modify the running PrintLab or Papirlager applications without separate authorization.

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
- Boundary: Username format, password-policy implementation controls, temporary-password expiry and trusted delivery channels, TOTP implementation, session-identification fields, revocation propagation, event-driven reauthentication, and any further sign-in protections remain for operating policy and architecture review. Implementation remains gated by the technical architecture review.

## D-015 — Multi-factor authentication boundary

- Date: 2026-11-11
- Status: approved
- Decision: Multi-factor authentication enrollment is mandatory for every named account used remotely and every named account holding one or more protected permissions. Unsigned ordinary access on an eligible onsite company workstation does not require MFA.
- Boundary: TOTP enrollment and recovery implementation, session-identification fields, revocation propagation, event-driven reauthentication, and emergency recovery controls remain for architecture review.

## D-016 — Eligible onsite workstation boundary

- Date: 2026-11-11
- Status: approved
- Decision: Unsigned ordinary operational access is allowed only from a company-owned or explicitly company-approved Windows PC connected to the onsite company network. Personal PCs and phones always require named-user sign-in, including when used onsite.
- Boundary: The technical method for recognizing an approved workstation and trusted onsite network remains for architecture and security review. Protected functions still require named-user sign-in and the relevant permission on every device.

## D-017 — Username-based sign-in with optional email

- Date: 2026-11-11
- Status: approved
- Decision: Named users sign in with a unique username assigned by the project owner, not with an email address. Email is optional account metadata for recovery or contact purposes.
- Boundary: Username format and change rules, temporary-password delivery when no email is stored, and the provider-specific mapping needed to support username-based sign-in remain in discovery and architecture review.

## D-018 — Password policy

- Date: 2026-11-11
- Status: approved
- Decision: Passwords require at least 15 characters; the system supports at least 64 characters, spaces, and passphrases. Character-composition formulas are not required. New and changed passwords are screened against common, expected, and known-compromised values.
- Lifecycle: Passwords do not expire on a routine schedule. A change is required after suspected compromise or a project-owner-initiated reset.
- Basis: The policy follows the password guidance in NIST SP 800-63B-4: https://pages.nist.gov/800-63-4/sp800-63b.html
- Boundary: Password blocklist source and update process, rate limiting, reset delivery, and secure verifier configuration remain for architecture and security review.

## D-019 — Password and MFA recovery

- Date: 2026-11-11
- Status: approved
- Decision: Before a password or MFA reset, the project owner verifies the user's identity directly. Password recovery uses a single-use temporary password delivered through a separate trusted channel and forces replacement at the next sign-in. A lost MFA factor may be revoked only after identity verification, and the user must enroll a replacement factor before resuming access that requires MFA.
- Audit: Password-reset and MFA-recovery events are recorded in the security audit history.
- Boundary: Temporary-password expiry, approved delivery channels, identity-verification procedure, TOTP implementation, security-log retention, and emergency owner-account recovery remain for operating policy and architecture review.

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
- Boundary: Delegation procedures, owner-account emergency recovery, temporary access, and periodic access review remain in discovery.

## D-023 — No second human recovery administrator at launch

- Date: 2026-11-11
- Status: approved
- Decision: No second trusted person will act as a recovery administrator for the initial launch.
- Consequence: Owner-account recovery is a single-person availability risk. The architecture must provide a secure emergency recovery method that does not depend on another PrintLab Suite user.
- Boundary: Break-glass pack generation, custody, storage medium, identity verification, rotation, testing, provider-support escalation, and technical implementation remain in discovery and architecture review.

## D-024 — Company-owned break-glass recovery pack

- Date: 2026-11-11
- Status: approved requirement; implementation pending architecture review
- Decision: Owner-account emergency recovery uses a company-owned break-glass recovery pack stored securely outside PrintLab Suite, its application data, and the Git repository. Recovery material is one-time use.
- Recovery effects: Use revokes existing owner sessions, resets the owner password and MFA enrollment, records the incident in the security audit history, and requires immediate generation and secure storage of a replacement recovery pack.
- Secret boundary: Credentials, recovery codes, customer information, and recovery-pack secrets must never be stored in Git.
- Boundary: Pack generation, custody, storage medium, authorized physical access, identity verification, test schedule, provider-support escalation, and technical implementation remain in discovery and architecture review.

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

