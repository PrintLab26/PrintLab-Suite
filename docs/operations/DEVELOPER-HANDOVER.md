# Developer handover

Updated 15 December 2026. Start with `AGENTS.md`, the required project records it names, [the first-production roadmap](FIRST-PRODUCTION-ROADMAP.md), and [the die implementation scope](DIE-IMPLEMENTATION-SCOPE.md). Preserve unrelated work and keep PrintLab and Papirlager operational applications independent and untouched. If any older record conflicts with a later approved decision, follow the later decision and report unresolved conflicts.

## Handoff availability and Git state

The 14 December application checkpoint was `86171edd2f9e0fe9a1d3e34dea249df74886d717`; die decisions D-176–D-181 and this updated handover were added after it. Check `git log -1`, `git status --short`, branch and remote to identify the actual checkout and any later uncommitted work. A fresh clone includes only committed and pushed material. This handoff does not itself authorize a new commit, push or deployment.

## Current state

- **Implemented with partial synthetic Development evidence:** inventory and stock workflows, access and protected actions, offline Receive/Pick, in-app incident alerts, import, HERMA Receive, Label Calculator and UI improvements. The latest full app suite passed 182 tests before this handover; rerun it in your clone. Development evidence is not production acceptance.
- **In progress:** task 36 end-to-end, device, permission/security and operational acceptance; responsive visual review; HERMA integration evidence. The real expired-token check returned HTTP 400 and was inconclusive.
- **Not yet integrated:** Die Cut Designer / Die Library in Suite. Under D-176 the owner will create die records from scratch; no Papirlager die records, legacy designer records or files are to be imported. Physical verification and the source-of-truth transition need a separate approved plan. The legacy designer *behavior and code baseline*, not legacy user data, remain relevant under D-040. Do not change legacy applications.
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

**15 December update:** D-182–D-187 resolve the permission/MFA, draft, attachment, profile, library-action and alert questions. Review [the die integration architecture](DIE-INTEGRATION-ARCHITECTURE.md) with the owner and obtain approval of it and of slice 1 before implementing.

Review D-176 through D-181 and the [die implementation scope](DIE-IMPLEMENTATION-SCOPE.md). Prepare a concrete owner-reviewable architecture and implementation slices for the designer, shared library, operator plate replacement, die orders and in-app purchase alerts. The owner has approved functional directions, but the exact technical architecture, permission/MFA matrix, offline/shared-device safeguards, profile versioning, attachment rules and some lifecycle details remain to be reviewed before dependent implementation. Do not create a die-data import/reconciliation workflow. Then complete task 36 and production readiness as recorded in the roadmap.

## Critical die behavior to preserve

- A label preset may optionally have one active die type; the same plate cannot be active on multiple presets. The association never changes label-calculator values. Ordinary operators can remove an assignment and activate a replacement without administrator approval.
- Damaged-plate replacement records a reasoned audited discard and decreases usable quantity. When no replacement exists, confirmation atomically clears the association and leaves the preset usable with no active plate. With a same-type spare, the shared die type remains active. Require online authorization, protect against stale changes and make uncertain retries idempotent.
- Quantity drops 2→1 and 1→0 trigger persistent in-app purchase alerts, including when a configured threshold would not otherwise trigger. Separately keep each die's low-stock warning while quantity is at or below its configured threshold. No automatic supplier order or email.
- One open purchase alert per die type moves through needs ordering, ordered/awaiting delivery and overdue. Acknowledgment records actor/time but does not resolve it. Confirmed receipt increases stock; partial receipt leaves a balance and full ordered receipt resolves the purchase alert, independently of any remaining threshold warning.
- Owner or authorized die purchaser records and manages external orders; a separately authorized named operator can confirm actual receipts. Edits retain history, ordered quantity cannot fall below received, and cancellations/remaining closure require a reason and preserve receipt history. See D-181 for precise boundaries.
- Open design questions include shared-device draft confidentiality/ownership and revocation, actual permission codes and MFA, file format/limits, profile-version semantics, archived or unavailable linked plates, alert repeat/closure presentation, and physical verification/cutover. Do not invent these decisions or silently change the approved legacy calculations.
