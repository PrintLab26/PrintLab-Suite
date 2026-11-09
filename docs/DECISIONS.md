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
- Granularity: Protected permissions are assigned separately to support narrow access. Initial categories are user and permission management, system configuration, technical integrations, and production-formula management.
- Formula activation: Formula editing and formula approval/activation are separate permissions and explicit actions. Editing a formula cannot make it operational. One trusted user may initially hold both permissions, which remain independently assignable for future two-person control.
- Boundary: Production-formula changes and technical administration remain protected. Other finer-grained permissions, configuration ownership, authentication mechanism, the definition of an eligible company workstation, and non-user-specific audit requirements remain in discovery.

