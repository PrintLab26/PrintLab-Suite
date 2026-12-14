# Operational Inventory MVP Implementation Plan

**2026-12-08 scope update:** D-165 approves a phased first release including stock viewing, online/offline Receive/Pick, Label Calculator, Die Cut Designer and Die Library with reconciled Papirlager die records. The inventory-only scope and calculator/die exclusions below are historical where inconsistent with D-165. This does not authorize deployment, production changes, data import or cleanup; the existing acceptance, recovery and separate release approval gates remain.

Status: active implementation; Slice 3R-2 hosted-development verified and pending complete diff/commit approval
Last updated: 2026-11-19

## Purpose

This plan turns the approved requirements and architecture into small, locally testable implementation slices. It covers only the Operational Inventory MVP approved under D-097 through D-101. It does not authorize deployment, production data, legacy-application access, or later calculator/die modules.

## Non-negotiable boundaries

- Before every implementation task, reread this plan plus `AGENTS.md`, `README.md`, `docs/MEMORY.md`, `docs/PROJECT-STATUS.md`, `docs/DECISIONS.md`, `docs/REQUIREMENTS.md`, and `docs/NEXT-STEPS.md`.
- Implement only the active approved slice and its cited decisions. Do not invent missing production rules, fields, calculations, permissions, workflows, integrations, or acceptance criteria.
- When development reveals an uncovered material case, conflicting records, or a proposed deviation, stop before changing behavior or architecture, present the finding and options to the project owner, and obtain explicit approval. Update the governing records before implementation resumes.
- Keep PrintLab and Papirlager untouched, disconnected, and operationally independent.
- Use only fake, clearly non-production data during development.
- Keep the existing blank hosted `PrintLab Suite` Supabase project reserved for production and completely untouched until a separately reviewed production-release step.
- Do not configure Brevo, Vercel, DNS, company hosting, production Supabase, USB backup media, or secrets during initial scaffolding.
- Preserve PrintLab Brand Kit v1.1 and the approved responsive desktop/mobile direction.
- Keep business rules, units, permissions, error behavior, and data ownership explicit and linked to decisions.
- No code slice is complete without proportionate tests and maintained developer documentation.

## Approved architecture snapshot

- Frontend: React, TypeScript, and Vite; client-side static build with no SSR or persistent frontend Node server.
- Backend: managed Supabase initially, using PostgreSQL, Auth/TOTP, Storage where needed, and trusted database/server functions.
- Environments: separate hosted Supabase development and production projects under D-126 because the current Windows computer cannot install the required local container runtime. The development project uses fake data; the existing blank project is reserved untouched for production.
- Identity: username-first Suite interface through an isolated adapter to hidden Supabase Auth identities.
- Offline: IndexedDB/service-worker support for Receive/Pick capture only, with idempotent server reauthorization on sync.
- Email: Brevo through a trusted replaceable adapter and durable Suite outbox.
- Hosting: local-first development; official 14-day Vercel Pro trial for final hosted acceptance; portable migration to company hosting before trial expiry.
- Recovery: manual encrypted USB backups, four retained sets per month for six months, with pre-live and six-monthly restore rehearsals.
- Monitoring: protected Supabase technical events, safe reference IDs, 90-day/10,000-event retention, and grouped Critical Brevo alerts.

## Planned source organization

Use a feature-oriented structure with explicit shared and domain boundaries. Final names may be adjusted during scaffolding when the complete generated tree can be reviewed.

```text
src/
  app/                 Application bootstrap, routing, providers, layout
  domain/              Framework-independent types, units, invariants, rules
  features/
    access/             Session, permissions, MFA-facing flows
    inventory/          Products, groups, stock views, Receive/Pick
    orders/             Purchase-order tracking and receiving
    scanner/            QR generation, parsing, and scan workflows
    dashboard/          Approved action-first operational dashboard
    imports/            Guided offline import and reconciliation
    monitoring/         Safe reference messages and protected log views
  shared/
    api/                Typed provider interfaces/adapters
    components/         Approved reusable interface components
    i18n/               English/Danish message catalogues
    offline/            Queue/storage/synchronization infrastructure
    validation/         Shared input and contract validation
    testing/            Safe fixtures and test helpers
supabase/
  migrations/           Versioned schema, grants, RLS, functions
  functions/            Trusted provider adapters where required
  seed.sql               Fake local seed data only
tests/
  integration/          Database/policy/adapter tests
  e2e/                  Browser workflow tests
docs/
  architecture/         Evolving module/data/operation maps
  operations/           Setup, backup, recovery, migration runbooks
```

Rules proven by the operational database remain in versioned SQL/functions where atomic enforcement is required. Framework-independent calculation/validation rules remain in `src/domain`. UI components never become the sole authorization or stock-integrity boundary.

## Delivery slices

### Slice 0 — Documentation and repository checkpoint

- Review the accumulated requirements/architecture diff.
- Commit only after explicit project-owner approval.
- Confirm a clean, recoverable baseline before adding production source code.

Gate: complete diff reviewed, validation reported, and explicit commit approval received.

### Slice 1 — Local frontend foundation

- Scaffold the React/TypeScript/Vite application with a reproducible npm lockfile.
- Establish feature-oriented folders, strict TypeScript, linting, unit tests, and build checks.
- Implement the approved branded responsive shell, light/dark themes, English/Danish infrastructure, routing, and accessible base components.
- Use fake local content only; do not expose unfinished MVP modules in navigation.
- Document local setup, commands, structure, and naming/unit conventions.

Gate: local build/tests pass; desktop and phone shell are browser-tested; no external service is connected.

### Slice 2 — Supabase development and trusted data foundation

- Create the separately approved hosted development project and initialize versioned Supabase configuration plus fake seed data without touching production.
- Add versioned identity/profile/permission, audit, technical-event, email-outbox, and core inventory migrations.
- Establish least-privilege grants, RLS, atomic trusted operations, stable reference/error codes, and policy tests.
- Implement provider interfaces so Supabase-specific boundaries stay isolated.

Gate: the development project can be rebuilt from the versioned migrations/fixtures; schema/policy tests prove allowed and denied paths; the reserved production project remains untouched.

### Slice 3 — Access and protected administration foundation

- Implement username-first authentication adapter behavior, closed registration, TOTP assurance boundaries, session management/revocation, and protected permission checks.
- Add owner-controlled user/permission administration and security-audit evidence using fake local users.
- Require a named Suite session for ordinary operational access everywhere; enforce MFA and permission checks for protected actions under D-140 and D-141.

Gate: browser/API/database tests cover named and shared named accounts, remote, protected, revoked, and denied scenarios without exposing internal identities or secrets.

Recovery implementation is split into the separately gated 3R-0 through 3R-5
sequence approved under D-134 in
`docs/architecture/SLICE-3-RECOVERY-PLAN.md`. Local and fake-data development
work passed the 3R-0 provider-capability proof. The approved 3R-1 state and
database gates are implemented locally, durably applied to the fake-data
development project, and passed the installed SQL regression. Production, real recovery
material, deployment/release, commit, and push remain separately gated.

### Slice 4 — Inventory catalogue and stock model

- Implement substrate and Lak & Lim product/configuration records using approved fields and units.
- Implement purchase/receipt groups, roll/package quantities, metres per roll, total metres/kg, low-stock thresholds, and read-only stock/history views.
- Keep dies separate and outside the inventory MVP.

Gate: approved examples and boundary tests validate totals, units, grouping, thresholds, and permissions.

### Slice 5 — Online Receive/Pick, correction, count, and QR workflows

- Implement atomic online Receive/Pick movements, multi-length selection, receiving variance, corrections, stock counts, and append-only movement/history behavior.
- Add embedded QR generation, label presentation/replacement, secure parsing, confirmation, and phone-camera/scanner workflows.
- Prove concurrency/idempotency/non-negative-stock behavior.

Gate: automated and real-browser tests cover desktop/phone, camera or scanner alternatives, concurrent actions, duplicates, and failure recovery.

### Slice 6 — Offline Receive/Pick synchronization

- Add the approved IndexedDB pending queue and service-worker/cache behavior without requiring installation.
- Implement `Pending sync`, manual `Sync now`, retry, rejection, review, revoked-session, conflict, restart, and sign-out-warning behavior.
- Keep all excluded workflows online-only.

Gate: browser tests prove no silent loss/duplication, correct server reauthorization, visible conflicts, and recovery after restart/network interruption.

### Slice 7 — Orders, email, and dashboard

- Implement structured orders, expected delivery, actual receipt, variances, and status history.
- Implement configurable recipients, durable outbox, replaceable Brevo adapter contract, delivery webhook/status model, and safe fake provider tests.
- Implement the approved action-first dashboard, counters, priority, 60-second visible refresh, staleness, shortcuts, recent activity, and all-clear state.
- Implement protected technical-event view/export and Critical incident grouping with fake delivery only.

Gate: end-to-end fake-provider workflows pass; no real email is sent and no Brevo secret exists locally or in Git.

### Slice 8 — Guided import and cutover rehearsal

- Implement owner-uploaded offline import, validation, preview, physical reconciliation, approval, retained evidence, rerun-before-live behavior, and append-only post-live correction.
- Add legacy history import/archive fallback and QR replacement mapping without runtime legacy access.
- Produce the required non-technical step-by-step owner guidance.

Gate: repeatable fake migration rehearsal proves cancellation, rerun, reconciliation, cutover, rollback evidence, and permanent legacy independence.

### Slice 9 — Backup tooling, staging, acceptance, and release preparation

- Implement the documented manual encrypted USB backup/restore tool and owner runbook.
- Review and separately approve acceptance/staging use of the hosted development project, test recipients, and non-production environment configuration.
- Run device/remote/offline/email/QR/import/security/concurrency/restore acceptance evidence.
- Prepare—but do not automatically start—the Vercel Pro trial and company-host migration checklist.

Gate: all D-099/D-100 release evidence passes and the project owner gives explicit go-live approval. Deployment and production configuration remain separate approvals.

## Verification strategy

- Unit tests: framework-independent domain rules, formatting/units, validators, queue state transitions, and safe error mapping.
- Database tests: schema constraints, RLS, grants, atomic operations, concurrency, idempotency, append-only history, retention, and cleanup boundaries.
- Integration tests: frontend/provider contracts, the isolated hosted Supabase development project, fake email/webhooks, import validation, and backup manifests.
- Browser tests: approved desktop and phone workflows, English/Danish, light/dark, keyboard/touch, QR/camera alternatives, offline/reconnect, and visible errors.
- Manual evidence: real supported devices, shared/personal/remote sessions, migration rehearsal, encrypted backup restore, and owner acceptance.

No test claim is considered verified without recorded evidence from the relevant layer. Automated tests do not replace the project-owner go-live run.

## Initial coding batch after the checkpoint

The first approved implementation batch should contain Slice 1 only:

1. Create the local React/TypeScript/Vite scaffold and npm lockfile.
2. Establish the feature/domain/shared directory boundaries.
3. Configure strict local build, lint, and unit-test commands.
4. Implement the branded responsive application shell and typed English/Danish catalogue infrastructure.
5. Add local developer setup and architecture-map documentation.
6. Validate build/tests and the shell through real desktop/phone browser workflows.

It must not connect Supabase, Brevo, Vercel, GitHub Pages, company hosting, DNS, legacy applications, or production data.

## Deferred beyond the Operational Inventory MVP

- Label, Flowpack, Candy Jar, Roll Length, and Corona & UV calculators.
- Die Cut Designer and Die Library.
- Any runtime connection or synchronization with PrintLab or Papirlager.
- Supplier ordering automation.
- Native Windows/mobile applications or required PWA installation.
- Paid monitoring, paid backup/PITR, or recurring Vercel hosting.
