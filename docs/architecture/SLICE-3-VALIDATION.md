# Slice 3 Access Validation — In-Progress Evidence

Date: 2026-11-18
Environment: local frontend plus fake-data `PrintLab Suite Development` project

## Automated checks

- `npm run lint` — passed.
- `npm test` — passed, 16 tests in 3 files.
- `npm run build` — passed with Vite 8.3.8.
- `foundation_schema.test.sql` — passed against development.
- `rls_and_trusted_operations.test.sql` — passed against development.
- `slice3_access.test.sql` — passed against development.

Database scenarios cover onsite named AAL1, remote AAL1 denial, remote AAL2
access, protected AAL1 denial, protected AAL2 permission access, self session
revocation, owner-driven user-session revocation, denial after revocation,
self-deactivation denial, last-manager protection, verified-TOTP successor
enforcement, account activation/deactivation, independent permission changes,
and audit evidence. The owner test also verifies protected user and permission
listing plus per-user session visibility. All test users and records are
synthetic and rolled back.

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
- Brand Kit v1.1 typography, graphite/cyan hierarchy, focus treatment, error
  colour, responsive shell, and touch targets passed the changed-surface review.

## Hosted boundary evidence

- Development access, owner-visibility, and D-127 lifecycle/permission
  migrations applied successfully.
- Development username-login Edge Function is active.
- Post-change health advisor: clear.
- Post-change security advisor: only the ten intentionally callable,
  permission-checked `SECURITY DEFINER` RPC warnings remain. The direct-table
  RLS warning was resolved with explicit deny policies.
- Post-change performance advisor: only expected unused-index information in
  the empty development database remains; all missing foreign-key indexes were
  added.
- Reserved production project still has zero PrintLab migrations and received no
  function, seed, account, configuration, or data change.

## Limitations

This is not complete Slice 3 acceptance. Owner account creation, fake-account
TOTP end-to-end evidence, hosted Auth configuration verification, and
compromised-password screening remain open. Production is not configured or
authorized.
