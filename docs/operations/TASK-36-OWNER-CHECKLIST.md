# Task 36 owner-led acceptance checklist

Use labelled synthetic data in the approved acceptance environment. Record the
device, account, date, expected and actual results, and any issue for each run.
Existing evidence is in [MVP acceptance evidence](MVP-ACCEPTANCE-EVIDENCE.md);
it is partial and does not by itself establish the full acceptance run.
The approved sessions for the remaining items (D-207), together with the open die
checks, are in the [acceptance run plan](ACCEPTANCE-RUN-PLAN.md).

## Evidence already collected

- [x] Coordinated fake-Development USB backup and isolated restore (tasks 34–35).
- [x] Owner reported phone English and Danish stock and history use, desktop
  language and keyboard use, and dashboard Refresh.
- [x] Owner reported printed synthetic Receive QR scan and phone offline
  Receive and Pick, including reload and sync; resulting stock movements were
  checked in Development, including repeat sync for Pick.
- [x] Owner-led synthetic stock correction, unchanged physical count, filtered
  history CSV download and audit, and import validation, reconciliation and
  approval with verified opening stock, evidence download and view audit. Prior rollback,
  concurrency, security and workflow tests are recorded separately in the
  evidence; they do not prove all acceptance paths.

## Remaining acceptance

- [ ] Agree the acceptance environment and device/user matrix; exercise onsite
  and remote access on approved shared and personal PCs and phones. Check
  responsive layout, readable status cues, keyboard access and both languages.
- [ ] Run the owner-led flow through synthetic stock viewing, Receive, Pick,
  history and CSV export, retaining evidence and checking counts and actor data.
  Check other included stock, catalogue, correction and count paths against the
  approved requirements. Reuse earlier results where they apply.
- [ ] Verify approved account permissions, MFA, sessions, protected actions and
  audit; inspect closed registration in the eventual acceptance and release
  environments before real data. Review outstanding security advisor findings.
  *Session 1 run 2026-12-22 on fake Development: the checks behaved as
  required and the expired-token check passed; defect 6 (no
  general sign-out or own-session screen) blocks this item. See the
  acceptance run plan.*
- [ ] Exercise synthetic orders through delivery, partial receipt, variance and
  review; check dashboard priority, stale/all-clear states and refresh.
- [ ] Exercise QR generation, printing, scanning, reprint and protected
  replacement; verify duplicate prevention and history. The existing printed
  Receive scan remains useful evidence for that specific step.
- [ ] Review the approved import withdrawal/rerun boundary. The synthetic import
  approval, retained reconciliation evidence and evidence download are verified;
  further acceptance remains open.
- [ ] Confirm representative concurrent operations and offline conflict/retry
  cannot silently lose, duplicate or corrupt stock; credit previous tests only
  where their environment and scope match the acceptance case.
- [ ] Verify operational and technical alerts are visible in the app when the
  relevant user returns, including outstanding critical issues (D-166). Email
  delivery is not required for this release; review any visibility gaps.
- [ ] Measure common interactions under representative conditions (normally
  under 3 seconds) and dashboard updates (within 60 seconds); record exceptions.
- [ ] Resolve and retest blocking defects, review production recovery and
  configuration, and obtain separate owner go-live and production approvals.

Do not treat unchecked items as passed or use real operational data before the
separate release approval. Synthetic changes and external configuration require
the applicable project and owner approvals.
