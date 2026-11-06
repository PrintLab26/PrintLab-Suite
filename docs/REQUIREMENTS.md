# Requirements Workbook

Status values: `Not started`, `In discovery`, `Draft`, `Validated`, `Approved`.

## Cross-cutting requirements

| Area | Questions to resolve | Status |
| --- | --- | --- |
| Users | Who uses the suite, and from which devices or locations? | Not started |
| Roles | Which actions require operator, manager, or administrator rights? | Not started |
| Authentication | Company identity provider, local accounts, or another method? | Not started |
| Languages | Who approves Danish and English production terminology? | In discovery |
| Units | Which units, precision, rounding, and conversion rules are authoritative? | Not started |
| Audit | Which changes and calculations must be traceable? | Not started |
| Data retention | What must be retained, archived, or deleted? | Not started |
| Exports | Required PDF, CSV, labels, job tickets, or integrations? | Not started |
| Availability | Required uptime, offline behaviour, backup, and recovery targets? | Not started |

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

Candidate tools shown in the prototype are illustrative: label, roll, ink, layout, cost, and waste calculations.

## Inventory

Define materials, rolls, batches, locations, suppliers, quantities, units, thresholds, receiving, picking, adjustments, reservations, returns, counts, and write-off workflows. Identify which data currently belongs to Papirlager.

## Die library

Define die identity, dimensions, shape, lanes/across, gap, pitch, compatible equipment, location, availability, condition, maintenance history, files/images, and retirement rules.

## Scanner

Define barcode standards, scanner devices, phone/camera support, actions after scanning, offline needs, validation, error recovery, and label-printing requirements.

## Integration

For PrintLab and Papirlager, document data ownership, available exports/APIs/databases, identifiers, read/write expectations, synchronization frequency, failure handling, and rollback before selecting an integration design.

