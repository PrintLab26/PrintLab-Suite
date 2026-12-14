# HERMA local PostgreSQL test environment

Prepared 2026-12-10 for synthetic tests only. This is a standalone PostgreSQL
cluster, not Supabase and not a production or Development connection.

- PostgreSQL 17.12, EDB Windows binaries under ignored `tmp/herma-postgres/`.
- Database `herma_synthetic`; server listens only on `127.0.0.1:55439`.
- SCRAM password authentication; the password file is under the ignored
  temporary directory, with its Windows ACL restricted to the current account.
  Never commit, print, or copy that password into a command or test fixture.
- No Windows service was registered. The server was started manually. Its
  data directory and the password must be preserved while tests rely on them.
- `pgcrypto` is available. The synthetic database was empty after a successful
  create/insert/rollback probe. TCP listening address, port and SCRAM rules were
  verified; executables and bundled DLLs had valid EnterpriseDB signatures.

## Synthetic compatibility harness — 2026-12-10

`scripts/herma-synthetic-auth.sql` defines test-only Auth tables, claim helpers,
and non-login roles. `scripts/test-herma-local-postgres.ps1` verifies the exact
loopback address, port, database name and data directory before running. Its
`install` action refuses a nonempty harness and applies the synthetic bootstrap
and all 58 current migrations in one transaction. It does not reset or delete
the cluster. The `receive` and `offline` actions run existing SQL regressions
inside transactions that roll back, using only synthetic fixtures.

Both regressions passed on the local harness. A repeat install was rejected as
intended; after the tests, `auth.users` and `inventory_movements` each contained
zero rows. The harness and migrations remain installed locally for further
work. Do not treat this as provider-backed sign-in or MFA evidence.

The guarded runner's `herma-new-width` action runs all three local HERMA draft
migrations and synthetic batch/new-width tests in a transaction that rolls back.
Separately, retained local synthetic database `herma_race_77851bd92fd1` contains
labelled concurrency evidence for same-draft adoption and competing drafts for
the same width. It is not a production or Development project; do not remove or
reset it implicitly. Its test results do not replace provider-backed testing.

## Important limitations

Stock PostgreSQL does not provide Supabase Auth, its roles or JWT functions.
The current Suite migrations and security tests depend on those components. The
synthetic harness supports the verified database tests above; it is not a full
Supabase stack and may need extensions for other tests. Stubbed Auth behavior
cannot establish provider-backed authentication or MFA security.
Do not point local scripts at any hosted project, real data or USB backup.

Before each test verify the server data directory and `127.0.0.1:55439`, the
database name `herma_synthetic`, and the intended synthetic fixture. Preserve
existing files and pending tests; do not reset or delete the cluster implicitly.
Production migrations and hosted deployment still require separate approval.
