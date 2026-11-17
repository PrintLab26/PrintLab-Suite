# Slice 2 Data Foundation

Status: implementation in progress
Decision references: D-010–D-027, D-041–D-071, D-105–D-109, D-120–D-126

## Environment boundary

- `PrintLab Suite Development` is the only writable Supabase target for Slice 2.
- It contains fake data only and may be rebuilt while this remains true.
- The existing `PrintLab Suite` project is reserved for production and remains untouched.
- Migration SQL in `supabase/migrations` is the source of truth; dashboard edits are not.
- Project IDs, credentials, access tokens, and generated keys are not committed.

## Ownership and module boundaries

| Area | Owner | Direct browser writes | Trusted boundary |
| --- | --- | --- | --- |
| Profile and permissions | Access | None | Slice 3 identity/administration adapter |
| Security audit | Access | None | `append_security_audit_event` |
| Technical events | Monitoring | None | `record_technical_event` derives severity from reviewed codes |
| Email outbox | Notifications | None | `enqueue_email` with deterministic identity |
| Product catalogue and stock | Inventory | None | Slice 4/5 atomic inventory operations |
| Movement history | Inventory | None | Append-only trusted inventory operations |

The database exposes read policies only where requirements already approve
visibility. Writes are denied to `anon` and `authenticated` until the owning
slice implements and tests its complete trusted operation.

## Data safety rules

- Passwords, password hashes, MFA material, sessions, provider credentials, and
  backup secrets never enter Suite profile, audit, technical, or seed tables.
- Security audit, movement history, and email delivery attempts reject update
  and delete operations through immutable-evidence triggers.
- Technical-event severity is selected from `technical_error_catalog`; a caller
  cannot submit an authoritative severity.
- Technical cleanup affects only technical events and records its counts.
- Foreign-key columns used for joins and policies are indexed.
- All application tables have RLS enabled and forced, with explicit grants.

## Deferred behavior

Slice 2 does not implement username authentication, MFA/session workflows,
owner administration, product screens, stock changes, orders, QR codes, or
offline synchronization. Those remain owned by Slices 3–7.

## Rebuild and test evidence

The Slice 2 gate requires:

1. applying all migrations in timestamp order to the empty development project;
2. loading only `supabase/seed.sql` fake fixtures;
3. running the schema and RLS/trusted-operation tests;
4. running Supabase security and performance advisors; and
5. confirming the reserved production project has no PrintLab migrations.

Results are recorded in `docs/architecture/SLICE-2-VALIDATION.md` before commit approval.
