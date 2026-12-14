# PrintLab Suite overview

PrintLab Suite is a planned web workspace for managing printing materials and related production work. Under D-165 its planned first release includes stock viewing, online/offline Receive and Pick, Label Calculator, Die Cut Designer and Die Library with reconciled Papirlager die records; other features can follow in later releases.

The application is still being developed. The current app includes basic screens, user access and recovery, plus substrate and coating/adhesive catalogue settings. Their database migrations are applied to fake-data Development only.

## Main folders

- `src/` — the application screens, shared components, and business rules.
- `supabase/` — database changes, secure server functions, and database tests.
- `docs/` — the approved requirements, decisions, implementation plan, and project history.
- `public/` — brand assets used by the application.
- `brand/` — the original brand kit.
- `dist/` — the approved interactive design prototype, kept separate from the application build.

## Where to find things

- Label Calculator source review and proposed migration: `docs/LABEL-CALCULATOR-MIGRATION-PLAN.md`; implementation and integration choices remain subject to approval.
- Draft local Label Calculator routes and shared-preset migration are under `src/features/label-calculator/` and `supabase/migrations/`; the migration and rollback-only security test passed in fake-data Development, with no preset permissions granted. Full workflow and release verification remain outstanding.
- Login, authenticator setup, and user management: `src/features/access/`.
- Substrate catalogue, protected settings, and its Supabase adapter: `src/features/inventory/`; routes are `/inventory/substrates` and `/inventory/substrates/settings`.
- Coating and adhesive catalogue and protected settings are in the same feature at `/inventory/coatings` and `/inventory/coatings/settings`.
- Inventory cards display recorded substrate roll-length groups and full-container quantities; stock-changing workflows are still forthcoming.
- Inventory cards show stock totals and thresholds; read-only history is at `/inventory/history`. The actor-name migration is installed in fake-data Development.
- Online Receive and purchase orders are verified in fake-data Development; order administration and delivery status are at `/inventory/orders`.
- Protected notification-recipient settings are at `/inventory/notification-recipients`; the migration and synthetic workflow are verified in fake-data Development.
- Email outbox migrations and fake-provider integration are verified in fake-data Development. The Brevo worker, webhook and scheduler still require separately approved configuration and deployment.
- Online Pick and its database migration are verified in fake-data Development, including roll-length selection and movement history.
- Protected stock correction is at `/inventory/correction`; its migration and an MFA-authenticated workflow are verified in fake-data Development.
- Physical stock count is at `/inventory/count`; its migration and an MFA-authenticated workflow are verified in fake-data Development.
- Material QR labels are at `/inventory/qr`; protected generation and replacement are verified with synthetic data in Development.
- Material scanning is at `/inventory/scan`; its confirmation migration and scanner-input movements are verified in fake-data Development, while camera scanning remains unverified.
- Offline capture, synchronization and protected conflict review are at `/inventory/offline`; the migration and a synthetic browser-to-server receipt are verified in fake-data Development.
- The operational dashboard at `/` and its protected variance review are verified in fake-data Development; frontend code is in `src/features/foundation/`.
- Protected technical-event viewing and sanitized export are at `/technical-events`; separate technical-alert recipients and incident alert queueing are verified in fake-data Development. Email delivery and scheduling remain disabled pending separate configuration.
- The CSV import preview is at `/inventory/import`; its designated-owner access migration and rollback security tests are verified in fake-data Development. Preview data stays in memory; final import and evidence retention remain task 30.
- Import physical reconciliation, owner approval, protected evidence, and pre-live withdrawal are at `/inventory/import`; fake-data Development database, authenticated browser, and competing order/withdrawal checks passed.
- The protected dated legacy-history CSV archive is at `/inventory/legacy-history`; its migration and synthetic owner upload/download checks passed in fake-data Development.
- Migration QR staging, rollback archive, rehearsal, and separately confirmed activation are at `/inventory/qr-cutover`; fake-data Development checks passed, with physical printing and phone scanning still pending.
- Main page layout and navigation: `src/app/`.
- English and Danish text: `src/shared/i18n/`.
- Database structure and access rules: `supabase/migrations/`.
- Server endpoints such as username login and password recovery: `supabase/functions/`.
- Owner recovery screens: `/owner-security` for AAL2 pack management and `/owner-emergency-recovery` for the public sealed-pack flow.
- Development recovery operating instructions are in `docs/operations/RECOVERY-RUNBOOK.md`; production recovery and rehearsal remain separately gated.
- Owner import and cutover instructions are in `docs/operations/IMPORT-CUTOVER-GUIDE.md`; real export, backup, restore, and physical label checks remain separately gated.
- The USB backup runner is `scripts/run-usb-backup.ps1`; its guide is `docs/operations/USB-BACKUP-GUIDE.md`. The draft uses portable PostgreSQL and Git Bash without Docker; D-154 permits unencrypted backup files. A complete backup and restore remain unverified; do not rely on it for real data.
- New backup sets capture application permission snapshots; the draft restore reapplies and checks them, while older sets remain readable without permission-complete restore support.
- A separate fake-data version-2 USB verification set passed file and Storage checks without replacing the prior set; its full isolated restore remains outstanding.
- That verification set was restored to a separate fake-data project with permissions, one Storage file and a limited sign-in/inventory app check; complete operational recovery remains unverified. The reserved project is paused and no cleanup or release has occurred.
- Partial MVP acceptance results and remaining checks are recorded in `docs/operations/MVP-ACCEPTANCE-EVIDENCE.md`.
- Production preparation and pending recovery/hosting decisions are summarized in `docs/operations/PRODUCTION-READINESS-CHECKLIST.md`.
- The reserved project contains an owner-authorized synthetic restore and remains quarantined; cleanup and release need separate approval. See `docs/operations/PRODUCTION-RESTORE-REHEARSAL-PLAN.md`.
- A review-only plan for restored MFA and synthetic owner recovery is in `docs/operations/SYNTHETIC-AUTH-RESTORE-PLAN.md`.
- A separate synthetic Auth restore proved the original fake password and MFA factor and a provider-backed synthetic owner recovery; the target and test artifacts remain, while complete operational recovery is still unverified.
- Protected movement-history CSV export is at `/inventory/history/export`; rollback authorization/audit checks and an authenticated synthetic browser download passed in fake-data Development.
- Application tests are beside their source files; database tests are in `supabase/tests/database/`.
- The Development-only stock concurrency test is in `scripts/test-development-stock-concurrency.mjs`; its stale-conflict fix is applied and verified in fake-data Development.

## Run and check the app

Install Node.js and npm, open a terminal in this folder, and run `npm install` once. Run `npm run dev` and open the address shown in the terminal, normally `http://localhost:5173/`.

Run `npm test` for the automated application tests, `npm run lint` for code checks, and `npm run build` to check the production build. Database tests need a suitable separate test environment; see `docs/architecture/SLICE-2-VALIDATION.md` and `docs/architecture/SLICE-3-VALIDATION.md`.

## Things to be careful with

- The existing PrintLab and Papirlager applications must stay untouched and disconnected from this app.
- Use fake data in development. The production Supabase project is reserved until a separately approved release; never put passwords or other secrets in Git.
- `dist/` is the protected prototype; the generated application build goes into `build/`.
- Some project status documents may lag behind completed checkpoints. Check Git and the implementation plan, and follow `AGENTS.md` before making changes.
- Recovery work is in progress and must be tested before anyone relies on it. Existing production calculations must not be changed during future migration.
- Slice 3R-4 passed its fake-data Development gate; Production release remains separate. Never place a readable pack key in Git, email, Suite records, screenshots, or backup media.
- Development requires named sign-in for ordinary work everywhere and MFA for protected actions. Approved shared named accounts remain possible.
# Restore prototype

`scripts/restore-guarded.mjs` and `scripts/run-guarded-restore.ps1` provide a guarded restore prototype. The plan-and-confirm path passed an isolated fake-data database and Storage rehearsal; production recovery and release remain separately gated. Tasks 34 and 35 are complete for the fake-data backup and isolated rehearsal.

The owner recovery instructions are in `docs/operations/OWNER-RECOVERY-RUNBOOK.md`; the evidence assessment is in `docs/operations/SLOT2-RESTORE-PREPARATION.md`.
The proposed operational recovery target and the two-target task 35 assessment are in `docs/operations/OPERATIONAL-RECOVERY-PROPOSAL.md`.
The proposed tool, safeguards, tests and runbook changes are in `docs/operations/RECOVERY-TOOL-CHANGE-REVIEW.md`.

# In-app critical alerts draft

The local dashboard includes a protected critical-incident count, and the
technical page separates and pages open and resolved incidents. The accompanying
database migration is applied and rollback-tested in fake Development; the UI
changes remain local and have not been deployed.
