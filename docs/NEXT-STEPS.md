# Next Steps

This queue is ordered. Each discovery area should produce reviewed requirements and clearly distinguish validated facts from prototype assumptions.

1. **User, access, and security baseline** — Core requirements approved. Initial scope is up to five users with onsite and remote full functionality on shared Windows PCs, personal PCs, and phones. Named accounts, permissions, TOTP MFA, recovery, persistent-session controls, audit boundaries, and initial ownership are defined. Remaining technical and operating-policy details are deferred to Phase 4 and do not block functional discovery.
2. **Current PrintLab calculator inventory** — Initial six-calculator source catalogue completed. Five live Label Calculator cases are approved as its initial regression baseline. Continue operational details one calculator at a time, beginning with Flowpack.
3. **Formula and example validation** — Record authoritative formulas, precision and rounding rules, waste/allowance rules, and at least five approved input/output regression examples for each remaining calculator. Historical production examples may supplement the approved Label baseline later.
4. **Papirlager workflow and data mapping** — Map materials, identifiers, stock transactions, locations, ownership, interfaces, and the actual receiving/picking/adjustment workflows without changing Papirlager.
5. **Material inventory requirements** — Define material types, rolls, batches, suppliers, quantities, units, thresholds, reservations, returns, counts, write-offs, and audit needs.
6. **Die-library requirements** — Define identifiers, dimensions, shapes, lanes, pitch, equipment compatibility, location, condition, maintenance, files, availability, and retirement.
7. **Scanner and barcode requirements** — Confirm barcode standards, devices, camera support, scan actions, offline needs, error recovery, and label printing.
8. **Dashboard requirements** — Define the decisions, real metrics, alerts, permissions, refresh behaviour, and linked actions the dashboard must support.
9. **Integration boundaries** — Confirm system ownership, stable identifiers, APIs/exports/databases, authentication, read/write limits, synchronization, failure handling, testing, rollback, and support.
10. **MVP prioritization** — Select the smallest valuable release from approved requirements and define measurable acceptance criteria.
11. **Technical architecture** — Only after requirements approval, select and review frontend, backend, database, authentication, hosting, integration, observability, backup, recovery, and deployment approaches.
