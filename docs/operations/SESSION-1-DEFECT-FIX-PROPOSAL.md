# Fix proposal: acceptance session 1 defects 1–6

**Status:** Approved by the owner as written, 2026-12-22 (D-208). Built
locally on `fix/session-1-defects` and tested (unit, component, lint, build);
checked in the browser with the owner signed in (view only). Commit
approval is still open. One gap is
noted under "Built: differences from the proposal". The defects are listed in `ACCEPTANCE-RUN-PLAN.md` and the evidence
is in `MVP-ACCEPTANCE-EVIDENCE.md`.

## In short

All six fixes are in the app's screens. **No database, permission,
calculation or data change is needed.** The database already does the
security work correctly in every check: it refused the revoked session, the
predictable password and the missing permissions. What is missing is that the
screens tell the user what happened and offer the controls the requirements
ask for.

The fix is one change, built and tested locally, with these parts:

1. An account menu with sign-out and **My sessions** (defect 6, blocking).
2. A "your session has ended" notice across the app (defect 5).
3. A reworked Access management page (defects 1–4).
4. Two small cleanups seen in session 1.

## 1. Account menu, sign-out and My sessions (defect 6)

**Requirement not met.** Each named user must be able to view their active
signed-in devices or sessions and revoke one session or all of them, and a
session lasts until an explicit logout. Today only HERMA Receive and Offline
stock can sign out, and no screen lists your own sessions. The code to do
both already exists (`signOutCurrent`, `signOutAll`, `listMySessions`,
`revokeMySession` in the access adapter); no screen uses it.

**Proposed:**

- **Top bar, signed in:** show the user's display name in the top bar, with
  a small menu:
  - **My sessions:** a new page listing your sessions (started, last used,
    whether MFA was used, "this device"), with **End** on each other session.
  - **Sign out on this device**
  - **Sign out everywhere**, with a confirmation.
- **Top bar, signed out:** show **Sign in** instead.
- **Sidebar:** remove the fixed **Sign in** item. It stays reachable from the
  top bar and from the Home page.
- **Offline stock:** keep its existing check for unsynced movements before
  signing out, and apply the same check to the menu's sign-out: if movements
  are waiting to sync, the same review appears first.
- **HERMA Receive:** keeps its own sign-out button, unchanged.

## 2. "Your session has ended" (defect 5)

After a revocation or deactivation, the database correctly returns nothing.
Substrates then says "No substrate products are available", which reads as
empty stock.

**Proposed:**

- When the app starts, when the tab comes back into focus, and when the app
  moves to another page, it checks the existing access context
  (`get_my_access_context`, unchanged). This returns no row for a revoked or
  deactivated session.
- If it returns nothing while a sign-in is stored, show a clear notice on
  every page: "Your session has ended. Sign in again." The app then clears
  the stored sign-in on that device and links to the sign-in page.
- The die library message stays as it is.

## 3. Access management (defects 1–4)

- **Search and filter (defect 4).** Add a search box (name or username) and
  a filter: **Active** (the default), **Inactive**, **All**. Show the number
  of accounts matching.
- **Compact list (defect 4).** One row per account: name, username, status,
  session count and permission count. The actions move into the selected
  account's detail panel, so the buttons are no longer repeated on 104 cards.
- **Detail panel stays in view (defect 2).** Selecting an account opens its
  details and sessions in a panel that stays visible while the list scrolls.
  On a phone it opens as a full-screen view.
- **Confirmations name the account (defect 4).** Every confirmation (revoke
  sessions, deactivate, reset password) shows the display name **and**
  username, and opens as a centred dialog over the page.
- **Counts refresh (defect 3).**
  - The list reloads after every action and when the tab comes back into
    focus, and a **Refresh** button is added.
  - **Revoke all sessions** is shown for every active account. It is not
    hidden when the count is 0. If there turns out to be nothing to revoke,
    the result says so.
- **Errors where you look (defect 1).** In the create-user form, the error
  appears next to the **Create user** button. The form also scrolls to the
  error, which is announced for screen readers. A refused password shows the
  existing "Choose a less predictable password…" text.

## 4. Two small cleanups

- After sign-in, the "Named session verified" page shows **Open access
  management** only to users with `users.manage`, and **Manage owner
  recovery pack** only to the owner. Everyone else gets **Go to Home**.
- **Open substrate settings** is shown only to users with
  `inventory.products_manage`. It was refused for others already; now it
  isn't offered.

## What stays the same

- No migration, function, permission, RLS policy, password rule, MFA rule or
  calculation changes.
- Viewing your own sessions needs only a sign-in. Ending your own sessions
  needs no MFA, because it only reduces access.
- Bilingual text (English and Danish), keyboard access and the PrintLab
  Brand Kit v1.1 styles stay as they are.

## Testing

- **Unit and component tests:**
  - the account menu: signed in and signed out;
  - signing out on this device and everywhere, including the unsynced
    movements review;
  - My sessions: list and End;
  - the session-ended notice;
  - Access management: search, filter, the selected panel, confirmations
    naming the account, refresh after actions, and the create-user error
    placement.
- **Existing suites:** vitest, the script tests, die-legacy and lint.
- **Browser, local:**
  - the computer and a 375 px phone width;
  - English and Danish;
  - keyboard only.
- **Fake Development, with approval at the time:** repeat the session 1
  steps that found the defects, with the owner signing in.

## Rollout

1. Build and test locally on a new branch.
2. Show the results and the complete diff for commit approval.
3. Rebuilding the phone build from `main` is a separate approval, as already
   planned for session 3.
4. Retest in session 6, or earlier if the owner prefers.

## Separate: vanishing operator sessions

During session 1, earlier `dev.inventory.receive` sessions disappeared from
Auth after later sign-ins, with no Suite revocation. The likely causes are a
provider session setting or a sign-in path that ends other sessions. This
could matter for the requirement that sessions last until logout or
revocation.

**Proposed:** a read-only investigation first (Auth session settings,
sign-in function paths, the audit and session timestamps). Report the cause
before proposing any change.

### Investigation result (read-only, 2026-12-22)

- 15 session records exist for `dev.inventory.receive` (26 November to
  22 December). Only two are still in Auth: today's 07:10:48 and 08:27:24
  sessions. Only the 26 November one has a Suite revocation.
- All the others, including three from 07:06–07:08 today, left Auth between
  about 07:08 and 07:14 UTC with no Suite revocation. That pattern fits a
  provider "sign out everywhere" for that user.
- The only code paths that sign out everywhere are failure paths in the
  `username-login` function (password recovery, reset gate, MFA recovery and
  owner recovery errors), plus the adapter's `signOutAll`. No screen used
  `signOutAll` then.
- The Auth audit log on Development is empty, so the cause cannot be
  confirmed read-only.
- **Cause found (2026-12-22, read-only hosted logs and session data).**
  - The Auth logs for 07:04–07:16 UTC show four password sign-ins and no
    sign-out call.
  - The operator then completed MFA at 07:14:55. That is when the older
    sessions disappeared.
  - The live data matches this:
    - the owner, who uses MFA often, has 17 sessions, all with MFA and none
      without;
    - `dev.catalogue`, which never uses MFA, keeps all 16 of its non-MFA
      sessions;
    - the operator kept only the session that completed MFA, plus one
      created later.
  - So completing MFA makes Supabase Auth end the user's **other sessions that
    have not completed MFA**. Our code does not do it.
  - Since D-208, a device whose session was ended this way shows "Your session
    has ended". No change is proposed. The owner decides whether this provider
    behaviour is acceptable against the requirement that sessions last until
    sign-out or revocation.

## Built: differences from the proposal

- **Owner recovery pack link.** The browser cannot tell who the owner is
  without MFA, so the first build showed the link to every account with
  `users.manage`. The owner then approved a small read-only database function
  (D-209) that tells a signed-in user only whether they are the owner. The link
  now shows to the owner alone; applied to Development on 2026-12-22.

## Decisions needed

1. Approve the fix as proposed, or name the parts to change.
2. **Sign-out location:** the top-bar account menu (proposed) or a sidebar
   item.
3. **Access management default filter:** Active accounts (proposed) or All.
4. Approve the read-only investigation of the vanishing sessions.
