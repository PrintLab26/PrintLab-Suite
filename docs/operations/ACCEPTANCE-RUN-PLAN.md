# First-release acceptance run plan (task 36)

**Status:** Approved by the owner 2026-12-22 as proposed (D-207). Preparation
has started; no session has been run. It does not authorize production changes, real data, publishing,
new accounts, permission changes or secret changes; each of those still needs
the owner's approval at the time.

This plan brings the two open checklists together into one set of owner-led
sessions:

- [Task 36 owner checklist](TASK-36-OWNER-CHECKLIST.md): stock, Receive/Pick,
  orders, imports, QR, alerts, access, concurrency and speed.
- [Die acceptance checklist](DIE-ACCEPTANCE-CHECKLIST.md): the remaining die
  items.

Existing evidence is credited where its environment and scope match, as both
checklists require ([MVP acceptance evidence](MVP-ACCEPTANCE-EVIDENCE.md),
[HERMA rehearsal](HERMA-FAKE-DEVELOPMENT-REHEARSAL.md), the die run and
restore rehearsal of 2026-12-21). A session repeats an earlier check only
where the earlier one ran in a different environment, on a different build, or
did not cover the acceptance case.

## Ground rules

- Fake Development (`wfthuzatvwvcfyszyogu`) only, with made-up data. No real
  names, WINK numbers, customers or files. Production stays paused.
- The owner signs every account in and enters every MFA code. Claude drives
  the browser pane where useful, runs read-only checks before and after each
  step, and handles no password, key or code.
- Each session records: date, device, browser, account, build, expected and
  actual results, evidence (screenshots, read-only counts, audit rows) and any
  defect. Results go into the two checklists and `MVP-ACCEPTANCE-EVIDENCE.md`.
- A failed check becomes a numbered defect. Blocking defects are fixed in a
  separate change, regression-tested and retested in a later session.
- Synthetic data created by the runs stays in place unless the owner approves
  its removal.

## Decisions needed before the first session

The owner approved the proposals below on 2026-12-22 (D-207) and answered
the open points the same day:

- **Devices.** There is no shared PC. The owner uses one computer and one
  phone, and uses both for remote access. The shared-PC checks are recorded
  as not applicable by the owner's choice.
- **Accounts.** The owner cannot sign in to `dev.catalogue`, so it is left
  out. The catalogue permission is checked with the owner account, which also
  holds it. A catalogue-only account is not covered unless the owner later
  approves resetting that account's sign-in.
- **Expired-token check.** Included in session 1.

1. **Acceptance environment.** Proposed: fake Development as the acceptance
   environment, using the local build on `http://127.0.0.1:5173` for desktop
   and the published phone build for phones.
2. **Phone build.** The published phone build
   (`https://printlab26.github.io/PrintLab-Suite/`, from branch
   `codex/phone-preview`) was last built on 2026-12-14. It predates the die
   modules and the later fixes. Phone sessions need it rebuilt from current
   `main`, which is publishing and needs approval. The die upload function on
   Development must also accept that origin: check read-only first, and change
   the allowed-origins secret only with approval.
3. **Device and account matrix.** The owner names the devices: which shared
   PC, which personal PC, which phone(s), and what counts as remote access
   (another network, for example a phone on mobile data). Proposed accounts
   are the existing synthetic ones: the owner, `dev.inventory.receive`, one
   account with die access only, and one with no permissions. Creating or
   changing any account needs approval.
4. **Expired-token check.** The prepared HERMA expired-access-token check is
   still awaiting a run. Include it in session 1, or record that it is
   skipped and why.
5. **Speed targets.** The checklist's targets are common interactions normally
   under 3 seconds and dashboard updates within 60 seconds. Confirm that
   measurements on fake Development, over the normal office connection, count.

## Preparation (Claude, no owner time)

- Read-only inventory of fake Development: accounts and their permissions,
  stock, orders, dies, files, open alerts, recorded migrations, security
  advisor findings, sign-up and anonymous sign-in settings.
- List which checklist items existing evidence already covers, and which
  sessions below repeat them and why.
- Prepare an evidence sheet per session and a simple timing method (browser
  network timings, with the dashboard's last-update time).
- Review the open security advisor findings and propose fixes, each for
  separate approval, so session 1 can verify them.

## Preparation results — 2026-12-22

Read-only checks on fake Development; nothing was changed.

- **Accounts.** Five active accounts:
  - the owner account (`dev.owner.*`) holds every permission;
  - `dev.inventory.receive` holds `dies.designs_edit`, `dies.plates_operate`,
    `dies.receive`, `inventory.correct` and `inventory.qr_replace`;
  - `dev.catalogue` holds `inventory.products_manage`;
  - two hold no permissions: `test.authrestore.*` (MFA set up) and
    `test.phone.*` (no MFA).

  These three already have MFA: the owner account, `dev.inventory.receive` and
  `dev.catalogue`. Matrix used: the owner account (manager),
  `dev.inventory.receive` (operator, with die access) and `test.phone.*` (no
  permissions). `dev.catalogue` is left out because the owner cannot sign in
  to it. No account is created or changed.
- **Data on hand.**
  - Inventory: 19 products, 108 movements, 6 orders (4 open), 2 QR pairs.
  - Dies: 2 dies, 2 die orders, 2 purchase alerts, 2 files.
  - Other: 5 technical events, 964 audit events.

  This is enough to start sessions 1 and 2 without new fixtures.
- **Registration.** Development's public Auth settings report sign-up
  disabled and anonymous sign-in off. Phone sign-in is off; email is on.
- **Security advisors.** 16 warnings, the same set reviewed on 2026-12-02
  (see `MVP-ACCEPTANCE-EVIDENCE.md`):
  - 15 public security-definer functions callable by signed-in users. These
    are the intended protected operations, each with an authorization or
    session guard.
  - The provider's leaked-password protection is off. D-128 uses local
    password screening instead.

  The order-history sequence finding is fixed (D-206). No new fix is proposed
  before session 1; session 1 checks the guards by behaviour, not only by the
  earlier text review.
- **Phone build.** GitHub Pages serves branch `codex/phone-preview`, last
  built 2026-12-14. It needs a rebuild from `main` before session 3
  (decision 2).

### Existing evidence credited to each session

- **Session 1.** Desktop screens for the owner and `dev.inventory.receive`
  (die run, 2026-12-21). Revoked-session, session-isolation and
  protected-mutation denial tests (2026-12-02). Registration settings
  (above). Still open: the phone, the no-permission account and MFA prompts.
- **Session 2.** Each step has been done on its own: order to stock, partial
  receipt, variance review, correction, unchanged count, history CSV
  download, import approval and evidence download, incident view, dashboard
  refresh (8–9 December). Still open: one connected run, the import
  withdrawal and rerun boundary, alert visibility on return, and the stale
  and all-clear states.
- **Session 3.** Printed combined QR scan, phone offline Receive and Pick
  with reload and repeat sync, the offline unavailable-stock conflict, phone
  English and Danish (4–9 December), and HERMA phone-camera Receive and
  offline sync (14 December). Still open, all on the rebuilt phone build:
  reprint, protected replacement, duplicate prevention, the die views, and a
  repeat of the scan and offline checks.
- **Session 4.** Die run (2026-12-21): plate shown in the Label Calculator,
  PDF and PNG accepted, renamed file refused. Label Calculator regression
  baseline (2026-12-07, local). Still open: the five cases in the app on
  Development, the over-20 MB file, the expiry, the stale draft and the audit
  view review.
- **Session 5.** Local concurrency tests: the die races (2026-12-17), the
  HERMA races, and 2026-12-02. Still open: the same cases by two people on
  two devices, and all timings.

## Sessions

Each session takes roughly 60–90 minutes of owner time.

### Session 1 — Access and security (desktop, then phone)

- Sign in as each matrix account. Confirm what each sees and can do matches
  the approved permissions (D-182 for dies), including the no-permission
  account.
- Confirm that MFA is asked for protected actions: records, settings, orders,
  corrections and access management.
- Session checks: sign-out, a second session, a revoked session refused.
- Closed registration: sign-up and anonymous sign-in refused.
- The prepared HERMA expired-token check (included by the owner).
- Review the security advisor results after any approved fixes.

**Run 2026-12-22** (details in `MVP-ACCEPTANCE-EVIDENCE.md`). Every access
and session check behaved as required, and the expired-token check passed
(HTTP 401 after expiry). Six defects were found (below), and defect 6 is
blocking.

### Session 2 — Connected inventory run (desktop)

One continuous story:

1. View stock.
2. Create an order.
3. Receive part of it, with a variance.
4. Review the variance.
5. Pick.
6. Count.
7. Correct, with a reason.
8. Check the history and download the CSV.

Along the way, check that the dashboard priority, the stale and all-clear
states, and manual refresh reflect each step.

Then:

- Check the import withdrawal and rerun boundary.
- Check that inventory and technical alerts appear when the relevant user
  returns, including an outstanding critical issue (D-166).
- Read-only checks confirm counts, actors and audit after each step.

### Session 3 — Phone, QR and offline

This session needs the rebuilt phone build from decision 2.

- Generate, print, scan and reprint a QR label, and do a protected
  replacement. A repeat scan must not create a duplicate movement.
- HERMA phone-camera Receive on the current build.
- Offline Receive and Pick, reload, then sync. Include a conflict and a retry,
  and confirm there is no lost or duplicate movement.
- Both languages, phone layout, readable status cues, and keyboard access on
  desktop.
- Die views on the phone, with each account in the matrix.

### Session 4 — Label Calculator and dies

- Run the five approved Label Calculator baseline cases in the app. The
  results must match the baseline, including the known negative-waste output
  in the multi-design case. Check the mounted die plate shows.
- Die files: confirm a file over 20 MB is refused, open a downloaded file, and
  check that a download link stops working after it expires.
- Save a personal draft on one device, change the record on another, and
  confirm the stale review appears before submitting.
- The owner reviews the audit view for the run.

### Session 5 — Two people at once and speed

- Two devices act at the same time:
  - Pick the same stock.
  - Receive the same inventory order.
  - Receive the same die order.
  - An offline sync that meets an online change.

  Confirm stock is never silently lost, duplicated or corrupted.
- Time the common actions (open stock, Receive, Pick, the calculator, the die
  library) and the dashboard update. Record any exceptions.

### Session 6 — Retest and acceptance record

- Retest every fixed blocking defect.
- The owner records acceptance, lists any non-blocking issues with follow-up
  owners, and ticks task 36. Task 37 (hosting and production checklist)
  follows.

## Defects found

Numbered across the run. Each fix needs owner approval and a retest in
session 6.

| # | Found | Defect | Severity |
|---|---|---|---|
| 1 | S1 | Create user: a refused password's message appears at the top of the form, out of view; the form looks unresponsive. | Usability |
| 2 | S1 | Access management: the session panel updates at the top of the page, out of view of the user card that was clicked. | Usability |
| 3 | S1 | Access management: session counts on user cards do not refresh; a stale 0 hides **Revoke all sessions** for a session that just started. | Functional |
| 4 | S1 | Access management with 104 accounts: no search or filter, inactive test accounts mixed in, identical buttons on long cards; the owner revoked a neighbouring test account (`test.authrestore.*`, synthetic) by mistake. | Functional |
| 5 | S1 | After a revocation, Substrates says "No substrate products are available" instead of saying the session ended and asking to sign in (the die library does this correctly). | Usability |
| 6 | S1 | No general sign-out and no "my sessions" screen; only HERMA Receive and Offline stock can sign out. The requirement that each user can view and revoke their own sessions is unmet. | **Blocking** |

Also noted: the menu shows **Sign in** while signed in; the 2026-12-14 phone
build offered **Manage owner recovery pack** to a non-owner after sign-in.
Recheck both on the rebuilt phone build.

## Order and timing

Sessions 1 and 2 can start as soon as the decisions are made. Session 3 waits
for the phone build. Sessions 4 and 5 can run in either order. Session 6
follows the defect fixes. At one or two sessions a week, with no serious
defect, task 36 would close in about three weeks.
