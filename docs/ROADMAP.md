# Roadmap

The roadmap is phase-gated. A phase can be refined without committing the project to later implementation choices.

## Phase 1 — Direction

Status: complete

- Select greenfield application approach
- Approve product name and supporting line
- Adopt official brand kit
- Approve overall application style

## Phase 2 — Interactive concept

Status: complete as a visual foundation

- Desktop-first suite shell
- Dashboard concept
- Calculator concept and sample interaction
- Inventory concept
- Die-library concept
- Scanner concept
- English/Danish and light/dark demonstrations

## Phase 3 — Requirements discovery

Status: complete for the Operational Inventory MVP

- Map users, roles, terminology, and daily workflows
- Inventory all existing PrintLab calculations
- Validate formulas with known examples
- Map Papirlager materials and stock transactions
- Define die and scanner requirements
- Identify data ownership and integration constraints
- Prioritize a minimum viable release

Deliverable: approved functional specification and MVP scope.

## Phase 4 — Technical architecture

Status: complete for local MVP implementation; production setup remains gated

- Select frontend, backend, database, authentication, hosting, and observability
- Define bilingual content architecture
- Define integration adapters and security boundaries
- Define environments, deployment, backups, and recovery
- Produce migration and test strategies

Deliverable: reviewed architecture and implementation plan.

## Phase 5 — MVP implementation

Status: ready to start after the documentation/architecture checkpoint is reviewed and explicitly committed

Implement only approved modules and validated calculations. Use staged releases and representative test data.

The ordered implementation slices, validation gates, external-service boundaries, and initial coding batch are defined in `IMPLEMENTATION-PLAN.md`.

## Phase 6 — Pilot and integration

Status: not started

- Department pilot
- Calculation reconciliation
- Guided owner-provided offline migration/reconciliation only; no runtime legacy integration
- Operational monitoring and support process
- Controlled Suite-only corrections and cutover workflows where approved; no legacy writes

## Phase 7 — Expansion

Status: not started

Add prioritized modules, reporting, automation, and deeper integration based on measured department needs.

