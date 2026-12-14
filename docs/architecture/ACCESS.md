# Slice 3 Access Foundation

Status: implementation in progress
Decision references: D-010–D-027, D-071, D-105, D-107, D-108, D-125, D-127, D-128, D-140, D-141

## Boundaries

- `src/domain/access` owns provider-neutral named-session and protected
  permission decisions.
- `src/features/access/infrastructure` translates those decisions to Supabase
  Auth without leaking provider payloads into other features.
- `supabase/functions/username-login` is the trusted username-to-internal-Auth
  mapping boundary. It never stores or logs passwords and always returns a
  generic authentication failure.
- `supabase/functions/create-managed-user` is the authenticated AAL2
  `users.manage` account-creation boundary. Its pure local screen rejects
  reviewed common/compromised values, predictable patterns, and expected
  company/product/user context without an external password request.
- Auth identity creation and Suite profile finalization are deliberately split
  across provider and database boundaries. The database finalization RPC is
  atomic; a failed finalization triggers compensating Auth-user deletion and a
  sanitized failed-attempt audit event.
- `session_access_contexts` stores only trusted named-session context.
- `session_revocations` is append-only and makes Suite revocation immediate,
  even while a short-lived provider JWT remains cryptographically valid.
- Protected owner RPCs and a bilingual responsive interface provide user/session
  visibility, confirmed session revocation, account activation/deactivation,
  and independent permission assignment. D-127 safeguards run atomically in
  the database and prevent self-deactivation, loss of the last active manager,
  and owner self-demotion without another active verified-TOTP manager.
- D-141 requires named sign-in everywhere for ordinary operational work; no
  unsigned workstation/network recognition is needed.

## Assurance and permission enforcement

D-140 permits ordinary named-session access at `aal1`, while protected
permission lookup requires an active profile, an existing Auth session, no
Suite revocation, the exact permission grant, and `aal2`. Development has
validated this server-side enforcement and the protected-route step-up.

## Incomplete gates

- Production release, real-user acceptance, and the owner-led physical recovery
  rehearsal remain separately gated.

No incomplete item is treated as production-ready or exposed as an ordinary
operational workflow.
