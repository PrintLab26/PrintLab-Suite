# Requirements Workbook

Status values: `Not started`, `In discovery`, `Draft`, `Validated`, `Approved`.

## Cross-cutting requirements

| Area | Questions to resolve | Status |
| --- | --- | --- |
| Users | Who uses the suite, and from which devices or locations? | In discovery |
| Roles | Which actions require operator, manager, or administrator rights? | In discovery |
| Authentication | Company identity provider, local accounts, shared/general identity, or another method? | In discovery |
| Languages | Who approves Danish and English production terminology? | In discovery |
| Units | Which units, precision, rounding, and conversion rules are authoritative? | Not started |
| Audit | Which changes and calculations must be traceable? | In discovery |
| Data retention | What must be retained, archived, or deleted? | Not started |
| Exports | Required PDF, CSV, labels, job tickets, or integrations? | Not started |
| Availability | Required uptime, offline behaviour, backup, and recovery targets? | Not started |

### Confirmed access boundary

- All users may access all ordinary operational features. The suite will not divide routine operational access into operator and manager permission tiers.
- Production-formula changes and technical administration remain protected activities and are not part of the open operational-access rule.
- A shared/general user identity is acceptable. Saved calculations, stock corrections, and configuration changes do not need to identify the individual employee who performed them.
- Ordinary operational use must open without sign-in on company workstations.
- Protected administration must require separate access from the unsigned-in operational area.
- The project owner must be able to create users and assign their permissions.
- Named users may sign in and use both ordinary operational features and any protected functions for which the project owner has granted permission.
- Signing in remains optional for ordinary operational use but is required before using a protected function.
- Protected permissions must be assignable separately so access can be granted narrowly. The initial permission categories are user and permission management, system configuration, technical integrations, and production-formula management.
- Production-formula management must be divided into separate permissions for editing a formula and approving/activating it. Editing alone must never make a formula operational.
- One trusted user may initially hold both formula permissions, provided editing and approval/activation remain separate explicit actions. The permissions must remain independently assignable so future two-person control is possible.
- Ownership of system configuration, technical integrations, and formula-change approval beyond this user-administration responsibility is not yet confirmed.
- Any other finer-grained permissions, the authentication mechanism, definition of an eligible company workstation, and any non-user-specific audit requirements remain unresolved.

## Dashboard

Define the decisions the dashboard must support. Confirm real metrics, alerts, permissions, refresh frequency, and links to actions. Prototype metrics are sample data.

## Calculators

For every calculator, capture:

1. Business purpose and owner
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

