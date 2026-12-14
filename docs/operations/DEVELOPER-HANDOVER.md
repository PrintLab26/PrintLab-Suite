# Developer handover

Updated 14 December 2026. Start with `AGENTS.md`, the required project records it names, and [the first-production roadmap](FIRST-PRODUCTION-ROADMAP.md). Preserve unrelated work and keep PrintLab and Papirlager operational applications independent and untouched.

## Current state

- **Implemented with partial synthetic Development evidence:** inventory and stock workflows, access and protected actions, offline Receive/Pick, in-app incident alerts, import, HERMA Receive, Label Calculator and UI improvements. The latest full app suite passed 182 tests before this handover; rerun it in your clone. Development evidence is not production acceptance.
- **In progress:** task 36 end-to-end, device, permission/security and operational acceptance; responsive visual review; HERMA integration evidence. The real expired-token check returned HTTP 400 and was inconclusive.
- **Not yet integrated:** Die Cut Designer / Die Library in Suite, and Papirlager die-data reconciliation. The approved legacy baseline and remaining work are described in the roadmap. Do not copy real data or change legacy applications without the applicable approvals.
- **Release blockers and gates:** complete included features and acceptance, verify hosting, closed registration, production security, backup and recovery, resolve blockers, review real-data cutover and obtain separate owner go-live and production-release approvals. Existing USB backup sets must be preserved. In-app notifications are preferred; email delivery and handheld-scanner integration are not required for the first release under current decisions.
- **Dependency audit:** 14 December 2026 `npm audit` reported two transitive development-dependency findings: critical `cross-spawn` and low `minimatch`. `npm audit --omit=dev` reported no production-dependency findings. Review updates and compatibility before release; no automatic fix was applied.

## Fresh-clone setup

1. Install Git, Node.js 24 and npm (the last local checks used Node 24.13.0 / npm 11.6.2).
2. Clone the repository, enter the checkout and run `npm ci`.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` privately to an owner-approved synthetic Development project. These are browser-visible values; never use service-role keys as `VITE_` variables. Obtain configuration and test-account credentials through an approved private channel; they are not in Git.
4. Run `npm run dev`, then use the local Vite URL. Without the configured backend the app cannot exercise sign-in or live data-dependent screens. Use a separate approved synthetic environment, never production.
5. Run `npm test`, `npm run lint`, and `npm run build`. The production build command only generates local `build/`; it does not deploy. A large-bundle warning has been observed.

## Backend and optional tools

- Supabase-compatible Auth, PostgreSQL, migrations and functions are needed for integrated workflows. The local example environment lists variable names but does not provision a project, users, MFA, data or secrets. Hosted Development is not recreated by a frontend clone. Check function configuration and allowed origins for the actual preview; changes to provider settings and applying migrations require the project's applicable approvals.
- Node dependencies include the Supabase CLI. Local Supabase workflows normally require Docker; database regression tests require a compatible PostgreSQL/Supabase environment and appropriate privileges. These tests may mutate a target or create fixtures: inspect each script and target before running, and do not point them at production.
- Some browser, backup and restore scripts need Python, Playwright/browser binaries, PowerShell, PostgreSQL tools, explicitly configured test accounts or owner-controlled backup media. Read each script and the relevant operations guide first; no USB/restore action is implied by installing the app.
- Server-side email variables in `.env.example` document optional integration only. Email remains disabled; do not enable a worker, sender or recipient without explicit approval.
- A clone does not include ignored `.env` files, credentials, local browser drafts, synthetic database records, USB backups, generated builds, local certificates, temporary files or ignored browser caches. Obtain approved non-secret test data and private credentials separately.

## Next developer task

Prepare an owner-reviewable Die Cut Designer / Die Library integration architecture and synthetic reconciliation plan against the pinned legacy baseline. Do not implement new architecture, change production, import real records, deploy, or modify the existing applications without the applicable approvals. Then complete task 36 and production readiness as recorded in the roadmap.
