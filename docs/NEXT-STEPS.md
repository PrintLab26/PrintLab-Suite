# Next Steps

## Acceptance session 1 — 2026-12-22

- Session 1 is done; the rerun expired-token check passed (HTTP 401 after expiry). Six defects were found; defect 6 (no general sign-out or own-session screen) is blocking. The fix for defects 1–6 is approved (D-208) and built locally on `fix/session-1-defects`, awaiting commit approval; retest it in session 6 or earlier. The owner is to check the `username-login` logs for the vanishing sessions. Then session 2.

## Acceptance run plan — 2026-12-22

- The owner approved `operations/ACCEPTANCE-RUN-PLAN.md` (D-207). The read-only preparation is done (results in the plan). The owner answered the open points (one computer and one phone, no shared PC; `dev.catalogue` left out; expired-token check included). Session 1 (access and security, with the expired-token check) is next.

## HERMA approved exception design — 2026-12-10

- Follow D-173 and the updated `operations/HERMA-RECEIVE-IMPLEMENTATION-SCOPE.md`: prepare local implementation and synthetic regression coverage, including transactional adoption and mixed-length allocation. Review a decoder before dependency installation. Handheld integration is post-launch; production and hosted changes require separate approval.

## HERMA phone-first planning — 2026-12-10

- Review D-172 and `operations/HERMA-RECEIVE-IMPLEMENTATION-SCOPE.md`. Define the secure cross-session adoption mechanism and over-delivery review actions, review the phone decoder and offline retention controls, then seek approval for a local implementation slice. Dedicated handheld integration follows launch; production changes remain separately approved.

## Current first-release direction — 2026-12-08

- D-165 approves the revised phased first-release scope: stock viewing, online/offline Receive/Pick, Label Calculator and Die Cut Designer / Die Library, with reconciled Papirlager die records. Review the reserved rehearsal project and GitHub Pages production sign-in before separate release approval.
- Recheck the designated USB inventory when connected; run the normal fake-Development backup only if every existing set can be preserved. Complete backup, isolated restore and relevant acceptance checks; tasks 34–38 remain open.

## Current handoff — task 13 locally verified

- Task 14 is now complete locally and its actor-name migration is installed in fake-data Development; task 15 is next. See `MEMORY.md` for verification and the permanently retained labelled test movements.

- Task 13 shows existing stock groups and package counts read-only; see `MEMORY.md` and `TASKS.md` for evidence and boundaries.
- The working tree remains uncommitted. Review the complete diff and obtain explicit commit/push approval before creating a Git checkpoint.
- With owner approval, the substrate and coating/adhesive migrations were applied to Development and their installed rollback-only regressions passed. Task 14 is the next unfinished task.
- Production configuration and release remain separately approved steps.

## Historical queue

The Operational Inventory MVP requirements and local implementation architecture are approved. The active queue now follows `IMPLEMENTATION-PLAN.md`.

1. **Review the complete Slice 3R-2 evidence and Git diff** — Include local checks, installed SQL regression, function versions, full disposable AAL2 recovery proof, cleanup evidence, advisor results, and the synthetic fixture-log caveat.
2. **Commit and push only after explicit approval** — Keep the reviewed migration, trusted functions, UI, tests, and maintained documentation as one traceable checkpoint.
3. **Start Slice 3R-3 only after a separate approval** — MFA-recovery provider operations, endpoints, UI, and tests remain outside the current slice.
4. **Keep production reserved and blank** — The `PrintLab Suite` production project remains at zero migrations and zero public tables until a separate release approval.

Production setup details such as exact recipient addresses, workstation/network recognition, the physical USB identity/location, secrets, production connection/configuration, DNS, hosting, and deployment remain outside Git and outside the current Slice 3 development work.
