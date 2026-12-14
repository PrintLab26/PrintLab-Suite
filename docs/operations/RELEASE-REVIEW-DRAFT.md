# Operational Inventory release review — draft

This is preparation only. It is not a release candidate, deployment plan or
authorization to change production. Tasks 34–38 remain open. No real operational
data may be imported under this draft.

## Release identity still required

- On 2026-12-03 the local checkout's HEAD was `a5bd9ed` and its worktree had
  extensive existing changes and untracked files. HEAD alone does not identify
  the application tested or a production artifact. Review the complete diff,
  obtain separate approval for any commit/push, and record the exact resulting
  revision and build digest before requesting a production release.
- The checkout contained 54 SQL migration files and 16 function directories
  other than `_shared`. These are an inventory, not an approved deployment
  list. Compare each migration and function with the intended production target,
  review dependencies and configuration, and present exact versions for approval.
  In particular, do not enable email dispatch or webhooks by implication.
- Identify the approved HTTPS origin, hosting account and Pages suitability,
  frontend build/base path, public client configuration, rollback procedure and
  separate production backend. The local project-path fix has only local test
  evidence. The target's present state is not certified clean or release-ready.

## Evidence required before approval

1. A successful normal owner-run USB backup that preserves all sets the owner
   requires retained, followed by complete isolated restore and application,
   authentication, permission and Storage checks. The current slot would replace
   an existing set; recheck the inventory before any future run.
2. Owner-led acceptance across supported devices, including printed labels and
   phone camera, online and offline inventory, import, permissions, audit and
   concurrency. See `MVP-ACCEPTANCE-EVIDENCE.md` for detailed outstanding checks.
3. If alerts are needed, separately reviewed email configuration, real test
   delivery and failure handling; fake-provider checks alone do not prove this.
4. Production signup, access, MFA, secret custody, database security and Storage
   configuration reviewed and verified against the approved settings. Under
   D-133, the first production owner recovery pack must be rehearsed and replaced
   before real data is accepted; this needs a separately approved production plan.
5. A reviewed migration/cutover and rollback plan that keeps the existing
   operational apps unchanged until their separately approved cutover.

Once the evidence and exact artifacts exist, present them for the owner's
explicit go-live approval and the separately required production release
approval. Do not treat preparation or prior Development approvals as either.
