# Slice 2 Validation

Date: 2026-11-17
Environment: hosted `PrintLab Suite Development`, fake data only
Production boundary: existing `PrintLab Suite` project reserved and untouched

## Implemented foundation

- Versioned Supabase configuration and seven ordered migrations.
- Identity profile and independently assignable permission catalogue.
- Immutable security audit, inventory movement, and email-attempt evidence.
- Trusted technical-event severity, 90-day/10,000-event cleanup, and durable
  idempotent email outbox operations.
- Approved substrate and Lak & Lim master/specification/stock foundations.
- RLS, explicit grants, direct-write denial, protected audit/technical reads,
  and explicit no-browser-access outbox policies.
- Provider-neutral TypeScript contracts and documented Supabase boundary.
- Fake-only seed fixtures with `DEMO` names and `.invalid` test addresses.

## Database evidence

| Check | Result |
| --- | --- |
| Fresh project preflight | Healthy; no application tables or migrations |
| Ordered migration application | 7/7 succeeded |
| Local filenames vs hosted migration history | Exact version/name alignment |
| Schema/RLS assertions | Passed |
| Allowed/denied policy assertions | Passed |
| Immutable audit update assertion | Denied with stable database error |
| Unapproved correction reason assertion | Denied by check constraint |
| Outbox deterministic-key retry | Returned the same logical record |
| Security advisor | No findings |
| Health advisor | No findings |
| Performance advisor | No missing-FK or RLS findings; only expected unused-index INFO on fresh data |
| Fake substrate derivation | 5 × 4,000 m = 20,000 m |
| Fake Lak & Lim derivation | 15 × 5 kg = 75 kg |
| Post-test evidence rows | Audit/movement test rows rolled back |
| Production migration history | Empty (zero PrintLab migrations) |

## Frontend/repository evidence

- `npm run lint`: passed.
- `npm test -- --run`: 1 file, 4 tests passed. The sandbox initially blocked
  worker creation (`spawn EPERM`); the same local test command passed when
  worker-process execution was allowed.
- `npm run build`: passed with TypeScript project build and Vite production build.
- `git diff --check`: passed; only existing Windows LF/CRLF conversion warnings.
- Secret/project-reference scan: no hosted project IDs or credential values in
  source. Configuration contains environment placeholders and role names only.

## Known limitation and accepted deviation

Docker cannot be installed with the current Windows user's permissions. D-126
therefore replaces the local-Docker environment assignment with a separate
hosted development project. The clean-build evidence is the successful ordered
application to that newly created empty project. A second destructive reset was
not performed merely to repeat the same first-build evidence.

## Deferred by slice boundary

Slice 2 intentionally does not implement username authentication, MFA/session
behavior, owner user administration, product screens, stock-changing workflows,
orders, QR workflows, offline synchronization, Brevo delivery, production
configuration, or deployment.
