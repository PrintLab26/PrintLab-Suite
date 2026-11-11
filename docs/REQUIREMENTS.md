# Requirements Workbook

Status values: `Not started`, `In discovery`, `Draft`, `Validated`, `Approved`.

## Cross-cutting requirements

| Area | Questions to resolve | Status |
| --- | --- | --- |
| Users | Initial launch is limited to five users, with onsite and remote access from shared Windows PCs, personal PCs, and fully functional phones. Device-management and platform-support details remain unresolved. | In discovery |
| Roles | Which actions require operator, manager, or administrator rights? | In discovery |
| Authentication | Suite-managed named usernames and passwords with closed registration, TOTP MFA where required, owner-managed recovery, and migration-ready Supabase preference. Core requirements are defined; technical implementation is deferred to architecture review. | Draft |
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
- Ordinary operational use must open without sign-in on company workstations.
- Unsigned ordinary operational access is limited to eligible onsite company workstations.
- An eligible onsite company workstation is a company-owned or explicitly company-approved Windows PC connected to the onsite company network.
- Personal PCs and phones must always require named-user sign-in, including when used onsite.
- Every remote session must require a named-user sign-in, including remote use of ordinary operational features.
- Named users must authenticate with usernames and passwords managed for PrintLab Suite rather than an existing company identity provider.
- Supabase is the preferred initial authentication provider, subject to the Phase 4 architecture review and approval before implementation.
- The authentication design must preserve a practical future migration path from Supabase to a company-managed server.
- Public self-registration must not be available.
- The project owner must create and deactivate named-user accounts and assign their permissions.
- The project owner must be able to initiate password resets.
- A signed-in user must be able to change their own password.
- Each named user must sign in with a unique username assigned by the project owner rather than an email address.
- An email address is optional account metadata for recovery or contact purposes and is not required for sign-in.
- Passwords must contain at least 15 characters, and the system must support passwords of at least 64 characters.
- Spaces and passphrases must be accepted.
- Passwords must not be subject to character-composition rules such as mandatory uppercase, lowercase, number, or symbol combinations.
- New and changed passwords must be checked against a blocklist of common, expected, or known-compromised values.
- Passwords must not expire on a routine schedule. A password change must be required when compromise is suspected or following a project-owner-initiated reset.
- Before resetting a password or MFA enrollment, the project owner must verify the user's identity directly.
- A password reset must issue a single-use temporary password through a separate trusted channel and require the user to replace it at the next sign-in.
- When an MFA factor is lost, the project owner may revoke the old factor only after identity verification; the user must enroll a new factor before resuming access that requires MFA.
- Password-reset and MFA-recovery events must be recorded in the security audit history.
- The security and administrative audit history must record successful and failed sign-in attempts; account and permission changes; password and MFA recovery; formula edits and approval or activation; system-configuration changes; and technical-integration changes.
- Each audit record must include a timestamp, action, result, affected target, and the named actor or attempted account identifier where available.
- Ordinary operational work may continue under the shared/general identity without attribution to an individual employee.
- Any named account used for remote access must be enrolled in multi-factor authentication.
- Any named account with one or more protected permissions must be enrolled in multi-factor authentication, regardless of access location.
- Unsigned ordinary access on an eligible onsite company workstation does not require multi-factor authentication.
- Named sessions must not expire or lock automatically because of inactivity or total elapsed time.
- The application must not require a fresh MFA challenge solely because a fixed amount of time has passed within an authenticated session.
- A named session continues until explicit logout, account deactivation, password or MFA recovery, break-glass recovery, an administrator-initiated revocation, or another security-driven revocation.
- Each named user must be able to view their active signed-in devices or sessions and revoke one session or all of their sessions.
- The project owner must be able to view and revoke active sessions for any named user.
- Account deactivation, password reset, MFA reset, and break-glass recovery must revoke all affected sessions.
- A lost or stolen device must be handled through immediate manual revocation of its session or, when identification is uncertain, all sessions for the affected user.
- Session creation and revocation events must be recorded in the security audit history.
- MFA must use standard authenticator-app time-based one-time passwords (TOTP).
- SMS must not be used as an MFA factor.
- A named user may enroll a second authenticator-app factor as an optional backup.
- PrintLab Suite must not implement custom MFA recovery codes. Ordinary-user recovery uses the approved project-owner reset process; project-owner recovery uses the approved break-glass pack.
- MFA factor enrollment, removal, and reset events must be recorded in the security audit history.
- Protected administration must require separate access from the unsigned-in operational area.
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
- A company-owned break-glass recovery pack must be stored securely outside PrintLab Suite, its application data, and the Git repository.
- Break-glass recovery material must be one-time use. Using it must revoke existing owner sessions, reset the owner password and MFA enrollment, record the incident in the security audit history, and require immediate generation and secure storage of a replacement recovery pack.
- Credentials, recovery codes, customer information, and other recovery-pack secrets must never be stored in Git.
- Remaining username-change details, temporary-password expiry and delivery, TOTP implementation, break-glass pack operations, session metadata, workstation recognition, audit retention/export/storage controls, and related technical safeguards are deferred to operating policy and Phase 4 architecture review. They do not block continued functional requirements discovery.

### Confirmed initial user and device scope

- The initial launch must support up to five users.
- Initial access devices are shared Windows PCs, personal PCs, and phones.
- Access must be supported both onsite and remotely.
- Phones must support the full application rather than a reduced set of workflows.
- Protected functions remain subject to their existing authentication and permission requirements on every device and from every location.
- Remote sessions require named-user sign-in. Additional remote-access controls, minimum browser or operating-system versions, and whether personal PCs or phones are company-managed remain unresolved.

## Dashboard

Define the decisions the dashboard must support. Confirm real metrics, alerts, permissions, refresh frequency, and links to actions. Prototype metrics are sample data.

## Calculators

The initial source-backed catalogue is recorded in `PRINTLAB-CALCULATOR-INVENTORY.md`. Six active production tools were verified in the current PrintLab `main` source: Label Calculator, Flowpack Calculator, Candy Jar Calculator, Corona & UV Calculator, Roll Length Calculator, and Die Cut Designer. Their current calculation and operational behaviour is the approved baseline. Five live Label Calculator cases and five corrected Flowpack cases are approved as initial regression baselines.

### Confirmed calculation preservation boundary

- The project owner is the operational authority for the existing PrintLab calculations.
- The project owner confirms that the existing calculations are running correctly and must not be changed during migration.
- Existing formulas, lookup tables, constants, exceptions, units, tolerances, rounding, warnings, and outputs are the authoritative behavioural baseline.
- Approved real examples are required to demonstrate migration parity, not to redesign or optimize the calculations.
- Any mismatch between an example and current application behaviour must be reported. Current behaviour remains unchanged unless the project owner explicitly approves a separate correction.
- The approved initial Label Calculator regression baseline is cases L-01 through L-05 in `PRINTLAB-CALCULATOR-INVENTORY.md`. It includes the existing `-720` waste displayed for each Design 1 lane in the multi-design case.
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

## Die library

Define die identity, dimensions, shape, lanes/across, gap, pitch, compatible equipment, location, availability, condition, maintenance history, files/images, and retirement rules.

## Scanner

Define barcode standards, scanner devices, phone/camera support, actions after scanning, offline needs, validation, error recovery, and label-printing requirements.

## Integration

For PrintLab and Papirlager, document data ownership, available exports/APIs/databases, identifiers, read/write expectations, synchronization frequency, failure handling, and rollback before selecting an integration design.

