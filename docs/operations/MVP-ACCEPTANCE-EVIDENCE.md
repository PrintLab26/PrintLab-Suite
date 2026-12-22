# MVP acceptance evidence — partial

## Acceptance session 1: access and security — 22 December 2026

Under D-207 the owner signed every account in and entered every MFA code;
Claude checked each step read-only on fake Development (`wfthuzatvwvcfyszyogu`)
and handled no password or code. Desktop: the local build on port 5173 in
Microsoft Edge, with a private window for the second account. Phone: the
published phone build of 2026-12-14. Times are UTC.

- **Operator (`dev.inventory.receive`).** Access management and substrate
  settings were refused (no `users.manage` or `inventory.products_manage`).
  Correct stock asked for MFA; the session moved from aal1 to aal2 at 07:14
  and the owner left without saving.
- **Account creation (owner).** `test.noperm` ("TEST No permissions", no
  permissions, no email) was created with the owner's approval. A first
  attempt was refused by the password screening (`account.create_rejected`,
  `PASSWORD_PREDICTABLE_PATTERN`, 07:24:36); the second succeeded
  (`account.created`, 07:26:38). Users 103 → 104.
- **No-permission account.** On the computer and on the phone, Substrates and
  the die library were viewable, and Correct stock and Access management were
  refused. No MFA was needed to sign in (D-140).
- **Revocation.** The owner revoked `test.noperm`'s sessions at 07:40:24
  (`sessions.revoked`). Its open window then got no stock data ("No substrate
  products are available") and the die library asked to sign in again; the
  restrictive live-session policies check `session_revocations`. A first
  revocation at 07:37:33 hit the synthetic `test.authrestore.*` by mistake
  (defect 4).
- **Sign-out.** On the phone, signing out through HERMA Receive removed the
  `test.noperm` session from Auth. Sign-out is not audited; the requirements
  do not ask for it.
- **Owner on the phone.** Signed in at 08:25:14; Access management asked for
  MFA (aal2 at 08:25:26).
- **Registration.** Direct requests to Auth: email sign-up refused (422
  `signup_disabled`) and anonymous sign-in refused (422
  `anonymous_provider_disabled`); no account was created.
- **Expired-token check.** A first run (positive control passed at about
  07:09) was lost when its browser pane closed. Rerun started at 08:28 after a
  fresh sign-in as `dev.inventory.receive` (session 08:27:24) on the
  published phone build; positive control passed. **PASS at about 09:29:**
  after expiry the original access token was rejected by the gateway with
  HTTP 401 (expired-token category). This replaces the INCONCLUSIVE HTTP 400
  result of 14 December. No token was logged.
- **Unchanged:** 108 stock movements throughout. Added: `test.noperm`, its
  sessions, two revocations and the audit events above.
- **Observation:** earlier `dev.inventory.receive` sessions disappeared from
  Auth after later sign-ins, without a Suite revocation. The cause is not yet
  known.

Defects 1–6 are listed in `ACCEPTANCE-RUN-PLAN.md`; defect 6 (no general
sign-out or own-session screen) is blocking.

## Revised combined label scan-only check — 9 December 2026

The owner reported printing the revised 100 × 35 mm synthetic label and checking
both Receive and Pick scans without confirming a movement. Read-only Development
verification found stock unchanged at six 4,000 m rolls, 52 movements and latest
movement 207. The owner subsequently reported that the revised headings are
fully readable. Print and phone observations are owner-reported; task 36 remains
open.

## Printed combined QR scan check — 9 December 2026

The owner reported both printed synthetic Receive and Pick codes scanned and
subsequently confirmed that both movement confirmations were pressed. Read-only
Development checks found the expected owner-attributed Pick 6 to 5 (206), then
Receive 5 to 6 (207), leaving six 4,000 m rolls and 52 movements. The records
remain. Local mocked opening-and-cancellation tests submitted no movement RPC;
a separate physical scan-only cancellation check has not been verified. The
revised print layout also still requires a physical test. Task 36 remains open.

## Owner-led offline unavailable-stock conflict — 9 December 2026

The owner reported capturing an offline Pick and later seeing Needs review when
stock was unavailable. Fake Development checks verified the approved synthetic
corrections 7 to 0 and 0 to 7, with no Pick movement while stock was zero. After
the owner retried and pressed Sync now again, stock remained six 4,000 m rolls,
the product had 50 movements, and exactly one Pick movement (205) and one synced
offline result existed for the operation. No unresolved outbox messages were
found. Phone steps are owner-reported; synthetic evidence remains. This checks
unavailable stock, not automatic rejection whenever a stock count changes.

## Owner-led synthetic receipt variance review — 9 December 2026

The owner reviewed Task 19 QR receipt movement 201 with note `TEST ONLY -
partial receipt reviewed`. Read-only Development checks verified the owner,
one matching successful review audit, unchanged stock of seven 4,000 m rolls,
47 product movements and an outbox count of one with none unresolved. The
review and audit remain; this does not complete task 36 acceptance.

## Owner-led synthetic order to stock — 9 December 2026

The Development owner created a two-roll Task 19 QR order, received one roll,
picked one roll and closed the unreceived remainder with a labelled test reason.
Read-only checks confirmed order 4e68006b-bcc1-439f-bbda-9141d5468b5a closed
with one received and one remainder; create and close audits identify the owner.
Movements 201 and 202 recorded 7 to 8 and 8 to 7 rolls, and stock remained seven
4,000 m rolls with 47 movements. The outbox count stayed one with none unresolved.
The order had no supplier reference or notes. Task 36 remains open.

## Owner-led import evidence download — 9 December 2026

The owner opened the approved synthetic import evidence and downloaded its CSV.
The downloaded file's SHA-256 matched the prepared original, and one successful
`inventory.import.evidence_viewed` audit identified the Development owner and
the import. This verifies the protected evidence download; task 36 remains open.

## Owner-led synthetic import approval — 9 December 2026

The owner approved the synthetic substrate import after reconciling source 3
against physical 2 and skipping the invalid row. Read-only Development checks
found exactly one matching product with two 4,000 m rolls, one opening movement
from 0 to 2 (+8,000 m), and no product for the skipped row. The original file's
SHA-256 matched the retained file; mapping, counts and skip reason were retained
with one successful owner approval audit. The outbox count stayed at one and no
unresolved email was present. Synthetic records remain; task 36 remains open.

## Owner-led in-app incident check — 9 December 2026

The owner reported checking and resolving the approved synthetic incident;
screenshots show it open, then resolved, and no open-incident message on Home.
Read-only fake-Development verification found the incident resolved by
`dev.owner.47599414`, successful incident-view and matching resolution audit
events, and zero open incidents. The outbox count stayed at one, with no pending
or processing messages and no entries for this incident. The event, resolved
incident and audit evidence remain. The screenshots do not establish that the
Home count was seen while the incident was open; full acceptance remains open.

## Test discovery fix — 9 December 2026

Vitest now excludes the Node-only guarded restore test and uses thread workers.
The exact `npm test` command passed 45 files and 133 tests; lint passed, and the
separate guarded restore Node test passed all 11 tests with isolation disabled.
The first default-worker attempt failed with Windows sandbox spawn EPERM before
the thread configuration was added. Task 36 acceptance remains open.

## Local regression recheck — 9 December 2026

ESLint passed. The full Vitest command reported 133 passing tests but failed
overall because it discovered `scripts/restore-guarded.test.mjs`, a Node test,
as a Vitest suite. Excluding that file gave 45 passing files and 133 tests;
running the restore test with Node and isolation disabled passed all 11 tests.
The first normal Node run could not spawn a child process (EPERM). These local
results do not replace end-to-end, device, timing or live-email acceptance.

## Owner-led phone language check — 9 December 2026

The owner reported that stock and movement history worked correctly in English
and Danish on their phone. This is owner-reported evidence for those pages,
not an independent accessibility audit or the full supported-device matrix.

## Owner-led phone offline Pick — 9 December 2026

The owner reported saving a synthetic offline Pick, reloading while offline,
reconnecting, seeing Synced and pressing Sync now again. Read-only fake
Development verification found Task 19 QR stock changed from eight to seven
4,000 m rolls and its movement count from 44 to 45. Exactly one new Pick,
movement 195, recorded 8 to 7, −4,000 m and `dev.owner.47599414` as actor.
The phone steps were owner-reported; this does not complete the device matrix
or the full task 36 acceptance.

## Owner-led synthetic stock correction — 8 December 2026

The owner saved the approved Task 18 Count substrate correction in fake
Development. Read-only verification found four 4,000 m rolls, up from three,
and exactly one additional movement: correction 3 to 4, +4,000 m, attributed
to `dev.owner.47599414`, reason `other`, note `TEST ONLY – task 36 correction`.
The movement is the correction's audit record; no separate security audit event
for that owner was found around the correction time. Task 36 remains open.

## Owner-led unchanged stock count — 8 December 2026

The owner confirmed an approved synthetic count for Task 18 Count substrate.
Fake Development retained a new entry for the owner with expected three, actual
three and no linked movement. Stock remained three 4,000 m rolls; product count
entries increased from one to two and movement count remained one. The first
read-only verification query used a nonexistent timestamp column; it was
corrected to `confirmed_at` and passed. The synthetic count remains. This does
not replace the full physical-stock-count and device acceptance matrix.

## Owner-led synthetic import preview — 8 December 2026

The owner subsequently reported that entering a pretend physical count of two
for the valid row displayed source three, physical two and difference minus
one. A follow-up read-only check again found no matching synthetic products.
This verifies the reported preview comparison only; no physical count or
import approval was recorded.

The owner mapped the prepared synthetic substrate CSV in the local
fake-Development preview. The supplied screenshot showed the valid row as
ready for review and the second row's nonnumeric full-roll quantity as invalid.
A read-only database check found neither synthetic product name or code was
created. No import was approved; physical reconciliation, approval and the
full owner-led import acceptance are not established by this preview check.

## Owner-led Development dashboard refresh — 8 December 2026

The owner's screenshot showed the fake-Development Operational attention
dashboard with a successful update time, an overdue demo order, a receipt
variance and a warning that some stock was unrecorded. The owner reported that
clicking Refresh worked without an error. This is owner-reported local desktop
evidence; live timing, remote use and full acceptance remain unverified.

## Owner-led language and keyboard check — 8 December 2026

The owner reported that the guided English/Danish switching and keyboard
navigation check on fake-Development stock and movement history worked as
expected. This is owner-reported evidence for the checked local desktop flow,
not an independent accessibility audit or the full supported-device matrix.
Task 36 remains open.

## Owner-led Development history export — 8 December 2026

The Development owner downloaded a CSV filtered to the synthetic Task 19 QR
product from the local fake-Development preview. The downloaded file contained
44 rows, all for the selected synthetic product, with Receive, Pick, physical
count and correction entries. A matching successful `inventory.history.exported`
audit event identified the Development owner and the file's export reference.
This verifies the owner-led fake-Development download and audit, not the later
acceptance or production environments. Task 36 remains open.

Task 36 remains open. This record covers local synthetic checks on 2026-12-02,
not owner acceptance, production readiness, or completion of D-099/D-100.
No real provider data or emails were used in these runs.

| Area | Environment and evidence | Result and limits |
| --- | --- | --- |
| Application tests | `npm test -- --pool=threads --reporter=dot` | 42 files, 101 tests passed. The first run failed because Vitest discovered five Node-only backup test files; the test configuration was corrected and the run passed. |
| Static checks and build | `npm run lint`; `npm run build` | Passed. Build warns that the main minified JavaScript chunk exceeds 500 kB. |
| Backup unit checks | `node --test --experimental-test-isolation=none scripts/backup-{manifest,storage,retention,finalize,runner}.test.mjs` (individual paths supplied to Node) | Seven synthetic tests passed; not a USB backup or restore. |
| Offline shell | `node scripts/test-offline-shell.mjs` | Cached shell and assets passed; remote responses were not cached. |
| Offline workflow | `scripts/test-offline-browser.py`, headless Edge, local built preview `http://127.0.0.1:5192/` | Offline reload, synthetic Receive/Pick, persistence, reconnect, retry and conflict checks passed with intercepted responses. |
| Dashboard | `scripts/test-dashboard-browser.py`, headless Edge, local preview, synthetic backend | Desktop and 390×844 mobile layout, priority filtering and stale refresh passed. Timing and actual remote operation were not measured. |
| Import | `scripts/test-import-preview-browser.py`, headless Edge, 390×844, local preview | Synthetic CSV mapping, count, approval, evidence and withdrawal passed with intercepted backend. |
| History archive | `scripts/test-legacy-archive-browser.py`, headless Edge, 390×844, local preview | Synthetic archive and original download passed with intercepted backend. |
| QR cutover | `scripts/test-qr-cutover-browser.py`, headless Edge, 390×844, local preview | Synthetic image scans, archive and rehearsal passed with intercepted backend. This is not a physical label or camera test. |

The three import/archive/QR scripts normally use port 5173; their source was
run with that localhost port substituted in memory with 5192 because 5173
was already in use. All browser tests used the existing isolated Playwright
runtime and installed Edge, with provider responses intercepted. The initial
offline browser launch was denied by the sandbox; the same test passed when
run with the required process access. The temporary preview server was stopped.

## Additional backup-independent checks — 2026-12-02

| Area | Environment and evidence | Result and limits |
| --- | --- | --- |
| Protected challenge | `scripts/test-local-protected-gate-browser.py` with localhost port substituted in memory to 5194; headless Edge, intercepted synthetic responses | Passed 390×844 and 1280×720 layouts, keyboard focus, accessible labels and page-error checks. This does not establish a real MFA session. |
| MFA failure handling | `node scripts/test-mfa-recovery-outages.mjs` | Simulated unavailable audit, unavailable provider and audit failure after provider action failed closed; repeated enrollment used distinct factor names. |
| Email adapter | `npm test -- --pool=threads --reporter=dot` with the five Brevo, webhook, dispatch, integration and outbox test files | Nine tests passed with fake transports and synthetic events, including ambiguous delivery and no repeated send after uncertain recording. No email was sent. |
| Named-access boundary | `supabase/tests/database/require_named_session.test.sql` against fake-data Development | Anonymous reads and protected RPC calls were denied; test transaction rolled back. |
| Inventory and controls | Development SQL tests `online_receive`, `online_pick`, `protected_stock_correction` and `physical_stock_count`, each wrapped in `BEGIN` / `ROLLBACK` | All four passed with synthetic fixtures; not a new concurrent-request or device acceptance run. |
| Offline, QR, orders and alerts | Development SQL tests `offline_sync`, `qr_scan_movements`, `email_outbox_delivery`, `purchase_orders` and `notification_recipients`, each wrapped in `BEGIN` / `ROLLBACK` | All five passed with synthetic fixtures. This does not test physical QR scanning, real email delivery or live timing. |
| Catalogue, history and system controls | Development SQL tests `substrate_product_records`, `coating_adhesive_product_records`, `inventory_history_actor_names`, `dashboard_variance_review`, `technical_event_view`, `technical_incident_alerts` and `material_qr_identity` | All seven passed in rollback-only transactions with synthetic fixtures; these checks do not replace authenticated end-to-end acceptance. |

The named Development project was checked before executing SQL. No production
project or existing application was changed. The temporary localhost server was
stopped. The previous known bundle-size warning and all outstanding acceptance
items below remain applicable.

## Concurrency and further checks — 2026-12-02

- `node scripts/test-development-stock-concurrency.mjs` passed against the
  labelled synthetic Development product: simultaneous duplicate Receive,
  Pick and correction; competing last-roll Picks; stale corrections; and
  duplicate and competing stock counts. The first sandboxed launch failed
  before account creation because child-process creation was denied; the
  authorized unsandboxed run passed.
- The run retained seven synthetic movement records for its temporary actor;
  the synthetic 4,000 m group ended at five rolls. Independent database checks
  confirmed the temporary account inactive and banned, with zero permissions,
  MFA factors, or sessions. The product and movements are not production data.
- Development SQL tests `import_preview_owner_gate`, `import_reconciliation`,
  `legacy_history_archive`, `staged_qr_cutover`, `protected_action_step_up`,
  and `email_inventory_events` passed in rollback-only transactions. A
  before/after fingerprint confirmed that the designated owner binding was
  unchanged. These do not replace owner-led or real-device acceptance.

## Further access and recovery checks — 2026-12-02

- Against fake-data Development, the rollback-only `foundation_schema`,
  `rls_and_trusted_operations`, `slice3_access`, `slice3r_mfa_audit_proxy`,
  `slice3r_mfa_unready_login`, `slice3r_password_reset_workflow`, and
  `slice3r_recovery_state` SQL tests passed.
- The RLS and access regressions initially assumed the database contained
  only the two original products; both now target those fixture IDs. The RLS
  regression also now expects direct technical-event reads to be denied and
  checks the exact recorded event through the protected reader introduced in
  task 28. Both revised tests passed when rerun.
- These SQL checks use synthetic data and do not demonstrate provider-backed
  recovery, complete real-device acceptance, or a backup restore. The
  designated-owner tests were subsequently run with a temporary synthetic
  binding as described below, not against the existing owner.

## Synthetic owner recovery state checks — 2026-12-02

- The Development SQL regressions `slice3r_owner_break_glass`,
  `provider_admin_recovery` and `provider_admin_retry` each passed inside a
  separate rolled-back transaction. Each transaction created a synthetic
  `TEST ONLY` owner and temporarily bound that owner before running the test;
  no existing owner account was used by the tests.
- A before/after fingerprint confirmed that the original designated-owner
  binding was unchanged, and the synthetic owner profile was absent after
  rollback. The checks exercise database gates, failure states and replay
  denial; they do not call the authentication provider or demonstrate a real
  owner recovery rehearsal.

## Further shell and dashboard checks — 2026-12-02

- `scripts/test-acceptance-shell-browser.py` passed in headless Edge against
  localhost at 390×844 and 1280×720. External requests were blocked. It checked
  the keyboard skip link and main-content focus, English/Danish switching,
  sign-in labels, page errors and horizontal overflow. It does not replace
  testing on actual phones, keyboards or assistive technology.
- `npm test -- --pool=threads --reporter=verbose` with
  `src/features/foundation/dashboardModel.test.ts` and
  `src/features/foundation/FoundationPage.test.tsx` passed six tests. These
  cover Copenhagen dates, urgency, overdue orders, stale refresh and a
  60-second refresh using simulated time; they are not live timing measurements.
- The localhost development server used for the browser test was stopped.

## Further scanner-input check — 2026-12-02

- `scripts/test-acceptance-scanner-browser.py` passed in headless Edge at
  390×844 against `http://127.0.0.1:5197/`, with synthetic intercepted
  responses and all other external requests blocked. An invalid code sent no
  request; scanned Pick and Receive each showed a review and submitted one
  correctly associated movement only after explicit confirmation.
- The temporary localhost server was stopped. This check did not use an
  actual scanner, camera, printed label, live backend or real stock.

## Movement-history CSV export gap — 2026-12-02

- D-062 and D-099 require separately permission-protected, audited CSV export
  of Suite inventory movement history. The history page provides viewing and
  filters, but the reviewed page has no export action. The migration search
  found the `inventory.history_export` permission but no movement-history
  export implementation; a read-only Development database catalog search also
  found no matching export function or function using that permission.
- The dated legacy-history archive download is a separate workflow and does
  not satisfy this requirement. Treat movement-history export as an unresolved
  acceptance gap: implement it under separately approved scope, then verify
  permission, MFA, filtering, CSV contents and audit behavior before task 36
  can pass. No export or audit behavior was changed during this check.
- After owner approval, the export migration was applied to fake-data
  Development. The rollback-only synthetic SQL regression passed permission,
  MFA, filtering, CSV safety and audit checks; subsequent queries found no
  retained fixture profiles, products or audit records. The full local
  application suite passed 103 tests, lint and build; the build retains its
  large-bundle warning. An authenticated Development browser download and
  matching audit record subsequently passed as described below.
- The Development security advisor reported 15 public authenticated
  security-definer warnings, one RLS-with-no-policy informational finding and
  the disabled provider leaked-password protection warning. The new public
  export wrapper is security-invoker and was not among those warnings; the
  findings still require the project's broader security review.

## Authenticated movement-history download — 2026-12-02

- `scripts/test-development-history-export.mjs` and its headless browser
  helper signed into fake-data Development with a temporary account, its
  dedicated history-export permission and TOTP. At localhost:5174, the test
  selected the labelled synthetic product, substrate category and Receive
  type, downloaded the CSV, and checked that every row matched those filters.
- The export identifier, actor, CSV format and filters matched one retained
  security-audit event. Independent database queries confirmed that all five
  temporary accounts created during test development were inactive and banned,
  with no permissions, MFA factors or sessions.
- Initial attempts failed because an unapproved localhost origin could not
  sign in and because an exact label selector could not target the select
  control. The corrected test passed without weakening origin or access rules.
  Browser and temporary preview processes were closed after the test.
- A later read-only Development configuration check found the export permission
  is protected, but the currently designated Development owner profile is
  inactive and does not hold it; no other active Development profile holds it.
  The earlier test used a temporary account and remains valid. An owner-led
  Development export requires separately authorized account/permission setup.
  This is fake-data Development only and is not a production configuration
  assessment; no account or permission was changed by the check.

## Revoked-session export check — 2026-12-02

- Extended `supabase/tests/database/history_csv_export.test.sql` and reran it
  in a rolled-back fake-Development transaction. A revoked AAL2 session with
  the export permission was denied, and the denied request did not create a
  successful export audit entry. The existing permission, MFA, filtering, CSV
  safety and audit assertions also passed.
- Follow-up queries confirmed no synthetic profiles, session revocation or test
  audit entries remained. This does not replace the live-device or owner-led
  acceptance run.

## Security-advisor metadata review — 2026-12-02

- A read-only catalog query in fake-data Development found 15 public
  security-definer functions executable by the authenticated role. None had
  an anonymous execute grant; all set an empty search path and their stored
  function bodies contained a reference to an authorization or session guard.
  This text-pattern check is not a proof that each guard is sufficient.
- The MFA recovery evidence table had RLS enabled and forced, no policies,
  and no direct SELECT grant for anonymous, authenticated or service roles.
  This explains the shape of the advisor's no-policy finding without replacing
  a review of its trusted access paths.
- D-128 separately approves local server-side password screening and records
  that it is not an exhaustive live breach feed. The provider's disabled
  leaked-password protection warning remains visible and must not be described
  as provider-backed screening. No provider settings were changed.

## Protected mutation denial checks — 2026-12-02

- `supabase/tests/database/task36_protected_mutation_denials.test.sql` passed
  against fake-data Development inside a rolled-back transaction. It exercised
  eight protected product and user-management mutations twice: first as an
  AAL1 user holding the relevant permissions, then as an AAL2 user lacking
  them. Every call was denied before mutation.
- Follow-up queries confirmed no synthetic profiles, Auth users or sessions
  remained. This covers selected mutation paths, not all advisor findings or
  the complete security review.

## Session isolation checks — 2026-12-02

- `supabase/tests/database/task36_session_isolation.test.sql` passed in a
  rolled-back fake-Development transaction. Synthetic AAL1-with-permission
  and AAL2-without-permission users could not list protected management data;
  each saw only its own session. One user could not revoke the other's session,
  and revoking their own session removed subsequent access.
- A follow-up check after the first run found no synthetic profiles, Auth users,
  sessions or revocations. The strengthened own-session identity assertion was
  then rerun successfully in the same rollback-only form. These checks do not
  replace a real-provider session review or the complete security acceptance.

## Append-only history check — 2026-12-02

- `supabase/tests/database/task36_history_immutable.test.sql` passed in a
  rolled-back fake-Development transaction. Anonymous SELECT and authenticated
  UPDATE/DELETE table privileges were absent; direct UPDATE and DELETE of a
  synthetic movement were rejected by the immutable-evidence trigger, and the
  original row remained intact until rollback.
- A follow-up query found no retained synthetic product or movement. This
  database check does not replace the owner-led workflow or real-device test.

## Security-advisor test coverage mapping — 2026-12-02

- Compared the current Development advisor's 15 authenticated public
  security-definer findings with the function calls in
  `task36_protected_mutation_denials.test.sql` and
  `task36_session_isolation.test.sql`. All 15 names occur in those previously
  passed synthetic rollback regressions: eight mutation functions are checked
  for insufficient assurance or permission, and seven access/session functions
  are checked for restricted reads, isolation or revocation.
- This is a coverage mapping, not a new test run or proof that all function
  behavior is secure. Complete security acceptance and review of authorized
  paths, the provider warning, and release configuration remain outstanding.
- A later read-only check of the installed function source found the expected
  guard reference in each of the 15 flagged functions: `users.manage` for user
  administration, `inventory.products_manage` for product settings, or the
  appropriate current-session/permission helper for self-service functions.
  This is a source-pattern check, not an execution trace or proof that a guard
  is reached on every path; the earlier denial tests and remaining review still
  apply.
- The previously passed `slice3_access` regression also exercises authorized
  manager reads, user creation, permission changes, account activation and
  session revocation with synthetic users. The previously passed
  `substrate_product_records` and `coating_adhesive_product_records` regressions
  exercise authorized create, edit and archive operations, including selected
  stale-version and fixed-specification denials. This is a review of existing
  test coverage, not a new execution or complete authorized-path audit.

## Audit metadata field-name check — 2026-12-02

- A read-only recursive field-name check examined `safe_metadata` in 812
  Development security-audit records and `safe_context` in four technical
  records. No records had a field name matching the checked password, secret,
  access/refresh token, API/recovery key, TOTP code or authorization patterns.
  Only counts were returned; no metadata values were retrieved.
- The first JSON-path query failed because `.keyvalue()` was applied to a
  non-object; a type-aware recursive query succeeded. This limited check does
  not inspect values, other columns or provider logs, and cannot prove that
  any record is secret-free. Broader security and provider review remain open.

## Development public-signup configuration gap — 2026-12-02

- The read-only `scripts/check-development-auth-settings.mjs` check against
  fake-data Development reported `disable_signup=false` and the email provider
  enabled. This conflicts with D-014 and the repository's
  `supabase/config.toml` setting `auth.enable_signup=false`. No signup request
  was made, so actual public identity creation was not exercised.
- `task36_auth_without_profile.test.sql` passed in a rolled-back Development
  transaction: a synthetic Auth identity without a Suite profile could not
  read inventory, list managed users, obtain protected permissions or change a
  product. Follow-up queries found no retained test Auth user or session. This
  limits what the signup setting demonstrates; it does not make public signup
  compliant with D-014 or prove every application boundary is safe.
- After explicit owner approval, only `disable_signup` was set to `true` in
  fake-data Development. The public settings endpoint confirmed the change
  after a short propagation delay, and a synthetic public-signup attempt was
  rejected with `signup_disabled`.
- `scripts/test-development-closed-signup.mjs` then verified that an
  MFA-verified synthetic manager could create and sign into a synthetic account
  through the owner-controlled function, with an `account.created` audit event.
  Across two successful runs, four synthetic accounts were independently
  verified inactive and banned, with zero permissions, factors or sessions;
  two labelled creation-audit events remain. Production is a separate release
  gate and was not inspected or changed for this finding.

## Development anonymous-sign-in configuration — 2026-12-02

- A subsequent live synthetic anonymous-sign-in request using
  `scripts/test-development-anonymous-sign-in.mjs` was rejected with
  `anonymous_provider_disabled`. No identity or session was returned. Script
  syntax and lint checks passed; no settings or accounts were changed.
- The read-only `scripts/check-development-auth-settings.mjs` check reported
  public signup disabled and anonymous sign-in disabled in fake-data
  Development. This is a provider-configuration check, not an actual anonymous
  sign-in attempt or an assessment of eventual production configuration.
- The existing named-session denial regressions remain separate evidence; no
  Auth settings or accounts were changed during this check. Script lint passed.

## Owner phone QR receipt — 2026-12-04

- The owner repeated the phone offline Receive test and reported `Synced`.
  The read-only baseline was seven rolls and six account movements for the
  synthetic product. One new 4,000 m Receive, movement 193, changed stock from
  seven to eight; the account had seven movements afterward. Its offline result
  was `synced` and linked to exactly one movement. The owner's phone steps were
  reported, not independently observed. Synthetic data remains unchanged by the
  verification; the wider task 36 acceptance remains open.

- The owner reported completing the guided phone offline Receive test, including
  offline reload and reconnect. Before the test the synthetic 4,000 m group had
  six rolls and this account had five movements for the product. Read-only
  Development verification found one new Receive, movement 192, for one roll:
  stock changed from six to seven and remained seven at the check. The offline
  result was `synced`, linked to movement 192, matched the account and had one
  movement for the operation. The owner's offline steps were reported, not
  independently observed. The account and movement remain; full device and
  acceptance coverage remains open.

- The owner later reported a synthetic phone Pick. At 10:46 UTC, movement 191
  for `test.phone.4d7be1a0` recorded one 4,000 m Pick and stock changed from 7
  to 6; current stock was 6 at the read-only check. An earlier distinct Pick,
  movement 190, was also present at 10:23 UTC and changed stock from 8 to 7.
  These have different operation IDs; neither was removed. The owner described
  the Pick review display, but phone camera input and final confirmation were
  not independently observed in this verification. This does not complete the
  broader real-device acceptance matrix.

- The owner reported scanning the active synthetic Receive QR on a phone; the
  supplied phone image showed the Receive form for `TEST ONLY - Task 19 QR`.
  The owner then reported confirming the receipt. A read-only Development query
  found exactly one matching movement for `test.phone.4d7be1a0`: one 4,000 m
  roll, count 5 to 6, movement ID 187; current group count was 6 at the check.
  The first query used an incorrect timestamp column and was corrected; no data
  changed during verification. The account and synthetic movement remain.
- The owner-provided image showed cramped Receive-form labels and inputs on the
  phone. A local fix stacks labels and controls and passed mocked headless Edge
  Receive/Pick workflow and layout checks at 375×812 and 320×812, plus the
  focused Receive regression and lint. The first browser test failed because it
  inspected the form before asynchronous loading; after adding a wait it passed.
  The approved fix was published to the fake-data preview and the published
  version passed the 375-pixel mocked browser check; it has not yet been
  retested on the owner's phone.
- The owner subsequently reported the Receive form looked much better. A local
  follow-up found that the Pick length selector also needed stacked styling and
  mobile navigation could exceed the page's reserved bottom space. Local fixes
  passed mocked Receive/Pick workflow checks at 320 and 375 pixels, navigation
  spacing and 44-pixel link checks in English and Danish at 320, 375 and 430
  pixels, focused form tests and lint. These follow-up fixes were subsequently
  published with owner approval; the served files and a 375-pixel mocked browser
  check passed. They still need a real-phone check; no Development data changed.
- The owner subsequently reported that the Pick form and bottom navigation look
  good on their phone. This is a layout observation, not confirmation of a new
  Pick movement or the complete device/accessibility acceptance matrix.
  The earlier QR was displayed on a screen. The owner later reported printing
  and scanning the synthetic Receive QR and seeing the matching Receive form
  on their phone. This was an owner-reported scan, not an independently observed
  test or a reported additional stock confirmation. Complete device and owner
  acceptance, plus all other task 36 gates, remain open.

## Still required before task 36 can pass

- After the local GitHub Pages project-path fix, the complete application test
  suite passed on 2026-12-03: 43 files and 103 tests. Full ESLint also passed.
  These local automated checks do not replace the owner-led acceptance below.

- Tasks 34 and 35 are complete: the coordinated fake-Development USB backup
  and isolated restore were verified. Production recovery configuration and
  release approval remain separate before real operational use.
- Verify the approved closed-registration configuration in the eventual
  acceptance and production environments before accepting real data.
- Include the verified history CSV download in the owner-led end-to-end
  acceptance run in the approved acceptance environment.
- Complete owner-led end-to-end acceptance, supported real-device and remote
  use, physical label printing and phone camera scanning, and accessibility
  and bilingual checks across the approved devices.
- Verify live approved email configuration, real delivery and failure handling,
  and measure the agreed interaction, dashboard and email timing targets.
- Verify all D-099 security, audit, stock, order, inventory and concurrency
  requirements in the approved acceptance environment. Prior task-specific
  Development results are useful evidence but are not a fresh full acceptance.
- Obtain the separately required staging/recipient and release approvals where
  applicable. Resolve and retest any blocking defect before go-live.
