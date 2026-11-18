# Slice 3 Access Validation — In-Progress Evidence

Date: 2026-11-18
Environment: local frontend plus fake-data `PrintLab Suite Development` project

## Automated checks

- `npm run lint` — passed.
- `npm test` — passed, 27 tests in 4 files.
- `npm run build` — passed with Vite 8.3.8.
- `foundation_schema.test.sql` — passed against development.
- `rls_and_trusted_operations.test.sql` — passed against development.
- `slice3_access.test.sql` — passed in full against development, including the
  D-128 account-creation assertions.

Database scenarios cover onsite named AAL1, remote AAL1 denial, remote AAL2
access, protected AAL1 denial, protected AAL2 permission access, self session
revocation, owner-driven user-session revocation, denial after revocation,
self-deactivation denial, last-manager protection, verified-TOTP successor
enforcement, account activation/deactivation, independent permission changes,
and audit evidence. The owner test also verifies protected user and permission
listing plus per-user session visibility. The versioned SQL regression now also
covers atomic managed-profile creation, initial permissions, normalized
duplicate-username denial, and account-created audit evidence. The hosted run
exposed and corrected a test-only RLS mismatch: post-creation assertions now
use the protected management RPC instead of directly reading RLS-hidden base
tables. All SQL test users and records are synthetic and roll back.

Local unit tests cover accepted long passphrases, minimum length, reviewed
common/compromised values, PrintLab/company/user context, numeric/sequential/
repeated patterns, and the absence of character-composition rules. The
responsive account-creation form is covered through its provider-neutral
adapter contract.

## Real browser checks

URL: local Vite development build.
Viewports: `1280 × 720` and `390 × 844` for the final management check; the
earlier complete sign-in/shell check used `1019 × 883` and `390 × 844`.

- Username/password form contains no email sign-in field.
- Unknown username receives the same generic failure response.
- English/Danish and light/dark presentation passed.
- Phone layout has no horizontal overflow and two equal-width bottom routes.
- Keyboard skip link moves focus to main content without changing route.
- Console warnings/errors: none.
- Direct protected-management navigation without an authorized session shows
  only the safe access-unavailable state and exposes no user/session action.
- The protected-management route has no horizontal overflow at desktop or
  phone sizes. A stale second preview tab caused a duplicate Auth-client
  warning; the adapter was consolidated onto one shared browser client, the
  stale preview was closed, and no new warning appeared after reload.
- The D-128 create-user dialog was rendered with intercepted fake read-only
  management responses at `390 × 844`: all fields and initial permissions are
  scrollable, there is no horizontal overflow, focus enters the username field,
  Escape closes the dialog, and the browser console contains no errors.
- When protected management is denied, the create-user action is absent rather
  than exposing a form that the trusted backend would later reject.
- Brand Kit v1.1 typography, graphite/cyan hierarchy, focus treatment, error
  colour, responsive shell, and touch targets passed the changed-surface review.

## Hosted boundary evidence

- Development access, owner-visibility, D-127 lifecycle/permission, and D-128
  managed-user-creation migrations applied successfully.
- Development `username-login` and JWT-protected `create-managed-user` Edge
  Functions are active. The deployed D-128 bundle matches the reviewed local
  entrypoint and password-screening dependency.
- A real hosted fake-user path passed: username login returned the expected MFA
  requirement, TOTP verification raised the owner session to AAL2, account
  creation returned HTTP 201, the protected management RPC listed the new user
  with `audit.view`, the Auth email remained an internal hidden address, and
  immutable `account.created` evidence was present.
- The created fake user was removed after validation. The temporary owner actor
  remains only as an inactive, permanently banned, permissionless profile/Auth
  record because immutable audit evidence correctly uses an `ON DELETE
  RESTRICT` actor reference. Its sessions, MFA factor, access context, known
  password, and permissions were removed.
- Post-change health advisor: clear.
- Post-change security advisor: the eleven intentionally callable,
  permission-checked `SECURITY DEFINER` RPC warnings remain, including the new
  authenticated-only finalization RPC. Supabase leaked-password protection is
  disabled; D-128 deliberately uses the approved free local server-side screen
  and does not claim exhaustive live-breach coverage.
- Post-change performance advisor: only expected unused-index information in
  the low-activity development database remains; all missing foreign-key
  indexes were added.
- Edge/function logs showed no function errors and no submitted password value.
  The only password-related log text was the standard Auth route parameter
  `grant_type=password`.
- Reserved production project still has zero PrintLab migrations and received no
  function, seed, account, configuration, or data change.

## Limitations

This is not complete Slice 3 acceptance. D-128 hosted migration, SQL, TOTP,
account-creation, audit, and cleanup evidence is complete, but the remaining
approved access scenarios and recovery operating details still require their
own gate evidence. Password recovery, MFA recovery, break-glass operating
details, and production configuration remain outside this change. Production
is not configured or authorized.
