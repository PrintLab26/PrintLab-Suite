# Slice 3 Access Foundation

Status: implementation in progress
Decision references: D-010–D-027, D-071, D-105, D-107, D-108, D-125, D-127

## Boundaries

- `src/domain/access` owns provider-neutral decisions for shared versus named
  access, remote MFA, session state, and protected permissions.
- `src/features/access/infrastructure` translates those decisions to Supabase
  Auth without leaking provider payloads into other features.
- `supabase/functions/username-login` is the trusted username-to-internal-Auth
  mapping boundary. It never stores or logs passwords and always returns a
  generic authentication failure.
- `session_access_contexts` stores only trusted named-session context.
- `session_revocations` is append-only and makes Suite revocation immediate,
  even while a short-lived provider JWT remains cryptographically valid.
- Protected owner RPCs and a bilingual responsive interface provide user/session
  visibility, confirmed session revocation, account activation/deactivation,
  and independent permission assignment. D-127 safeguards run atomically in
  the database and prevent self-deactivation, loss of the last active manager,
  and owner self-demotion without another active verified-TOTP manager.
- Production workstation/network recognition is intentionally absent. An
  `unknown` eligibility result requires named sign-in.

## Assurance and permission enforcement

Remote named sessions and sessions belonging to users with protected
permissions require `aal2`. Protected permission lookup additionally requires
an active profile, an existing Auth session, no Suite revocation, the exact
permission grant, and `aal2`. Restrictive RLS policies apply live-session and
assurance checks to every existing authenticated Suite read policy.

## Incomplete gates

- Owner account creation, which remains gated by password screening.
- Fake-user end-to-end password/TOTP scenarios.
- A free compromised-password screening method. The proposed HIBP adapter was
  not approved, so the requirement remains incomplete rather than weakened.
- Production workstation and trusted-network recognition.
- Break-glass operating details and temporary-password expiry/delivery policy.

No incomplete item is treated as production-ready or exposed as an ordinary
operational workflow.
