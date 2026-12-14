# Slice 3 Recovery Implementation Plan

Status: approved under D-134 and D-135; Slice 3R-1 applied and verified in development, pending commit/push approval
Decision references: D-014, D-015, D-018 through D-027, D-105, D-107, D-125, D-128 through D-135
Last updated: 2026-11-18

## Purpose

This document maps the approved password-reset, lost-MFA, owner break-glass,
provider-administrator, and rehearsal requirements into the smallest reversible
Slice 3 implementation steps. D-134 authorizes this staged slice in local and
fake-data hosted development only. It does not authorize production
configuration, real recovery material, deployment, release, commit, or push.

## Evidence and current baseline

- Username-first sign-in already keeps Supabase's hidden Auth identity behind
  `supabase/functions/username-login`.
- The trusted `create-managed-user` function already enforces AAL2 plus
  `users.manage`, reuses the local D-128 password screen, and keeps the service
  credential outside the browser.
- `session_revocations` and restrictive RLS already make Suite access fail
  immediately for a revoked session even while a provider access token remains
  cryptographically valid until its short expiry.
- Supabase's current Admin API can update an Auth user's password and delete a
  selected MFA factor. Current provider documentation states that deleting a
  verified factor logs the user out of all active provider sessions.
- The hosted `PrintLab Suite Development` project contains the twelve reviewed
  migrations through `managed_user_creation` and fake/test data only. The
  reserved `PrintLab Suite` production project still contains no migrations or
  public tables.

### 3R-0 provider finding — D-135 denial proof passed

On 2026-11-18 a disposable fake development user was created, mapped through
the username adapter, signed in remotely, enrolled with TOTP, verified at AAL2,
and kept active for the provider-session proof. Before removal, the current
Supabase Dashboard warning stated that removing all MFA factors drops the
user's assurance level to AAL1 but **does not sign the user out**. The removal
was cancelled, so no factor or provider session was changed.

This conflicts with the earlier current Admin `deleteFactor` documentation,
which states that deleting a verified factor logs the user out of all active
sessions. D-135 resolves the mismatch: the approved Suite
`session_revocations` gate is the authoritative immediate revocation and must
make every known session unusable for Suite data/RPC/operational access while a
provider token remains until expiry or supported cleanup. Physical deletion of
every provider session is best-effort cleanup, not the security gate. The
disposable-user proof resumes against this interpretation.

The resumed proof then removed the disposable verified factor successfully.
Supabase retained the provider session, matching the Dashboard warning. A fresh
disposable AAL2 session was also established, recorded in
`session_revocations` with reason `mfa_reset`, and left physically present in
`auth.sessions` so the two boundaries could be tested independently. Under the
same authenticated AAL2 claims, `get_my_access_context`, `list_my_sessions`,
and `list_managed_users` returned zero rows and `users.manage` returned false.
The browser could still render the static administration shell, but it received
no protected user/session data and held no protected permission. This proves the
authoritative Suite denial while a provider session still exists; it does not
claim physical provider-session deletion.

The Admin password-update proof also passed through a temporary development-only
Edge Function that was JWT-protected, locked to the exact disposable user, and
required the calling session to already exist in `session_revocations`. The old
password was rejected after the update; the new password completed username
sign-in and TOTP verification at AAL2. The temporary function was then deleted,
and the temporary local form/adapter method were reverted without entering the
repository diff.

The disposable identity could not be deleted without removing its immutable
audit events and append-only revocations or weakening their restrictive foreign
keys. With owner approval it was therefore retained only as an inert evidence
fixture: the Auth identity is banned until 2126, the Suite profile is inactive,
it has zero permissions and zero MFA factors, and every remaining provider
session is Suite-revoked. One sanitized system audit event records that cleanup.
The development project again contains only the permanent `username-login` and
`create-managed-user` functions. Production remains at zero migrations and zero
public tables.

## Non-negotiable boundaries

- The browser receives only the public project URL/key and minimum recovery
  result. Service credentials, Auth identifiers, readable break-glass keys,
  temporary passwords, MFA secrets/codes, and provider credentials never enter
  Suite tables, audit metadata, technical logs, Git, screenshots, or runbooks.
- Recovery-only access never grants ordinary, remote, protected, offline, or
  operational application access.
- Password changes continue to use the unchanged D-128 local screen. No
  external password-screening service is introduced.
- Public responses remain generic and do not disclose whether a username,
  recovery case, pack, or MFA factor exists.
- Existing PrintLab and Papirlager applications remain untouched and
  disconnected.
- All implementation and regression work uses fake users in the development
  environment. Production stays blank until a separate release approval.

## Proposed module boundary

### Provider-neutral domain

`src/domain/access/recovery` will own the recovery kinds, state transitions,
expiry decisions, allowed next actions, and safe error codes. It will not know
Supabase table names, Auth payloads, service credentials, or UI components.

Proposed recovery kinds:

- `password_reset`
- `mfa_recovery`
- `owner_break_glass`
- `provider_admin_recovery`

Only one unfinished recovery case may exist for one user. Starting a newer
approved case invalidates the older unfinished case and records that transition
without deleting its audit evidence.

### Trusted provider adapter

Supabase-specific password updates, factor listing/deletion, session cleanup,
and Auth-user lookup remain in trusted Edge Functions. Each function validates
the caller or recovery capability independently and calls narrowly granted
database operations; the browser never calls an Admin API.

### Database authority

The database owns recovery state, expiry, one-time consumption, Suite session
revocation, pack status, safe audit events, and the ordinary-access gate. Auth
continues to own password verifiers, provider sessions, TOTP secrets, and factor
verification.

### Frontend

The access feature presents bilingual responsive owner actions and recovery
screens. It renders only provider-neutral contracts and safe codes from the
adapter. Recovery routes are separated from the ordinary application shell.

## Proposed data contract

The following names are approved implementation-level contracts. A purely
mechanical rename may be made during implementation only when behavior,
ownership, provider boundaries, and acceptance criteria remain unchanged.

### `account_recovery_cases`

- Non-secret recovery reference, target user, recovery kind, current state,
  initiator where available, created/expiry/completion timestamps, and safe
  failure/result code.
- Check constraints restrict state/kind combinations and expiry ordering.
- A partial unique index allows at most one unfinished case per user.
- RLS denies ordinary direct reads/writes. Only narrowly granted trusted
  operations may change it.

### `recovery_capabilities`

- Stores only a digest of a short-lived opaque recovery capability, its case,
  purpose, expiry, and consumption time.
- The readable capability is returned once to the same recovery browser and is
  never audited or logged.
- Password-reset capabilities are consumed by permanent-password completion;
  break-glass capabilities remain limited to the approved password/TOTP/pack
  sequence.

### `break_glass_packs`

- Stores a public pack identifier, the single designated owner reference, a
  verifier derived from the high-entropy one-time key, lifecycle status, and
  non-secret timestamps.
- The readable key is generated once in the trusted boundary and returned only
  to the owner print view. No recovery key or reversible encryption is stored.
- Exactly one active pack is allowed for the designated owner.

### Existing session context

`session_access_contexts` gains a trusted purpose/scope that distinguishes
ordinary sessions from MFA-recovery sessions. Existing restrictive policies
will continue to deny revoked sessions and will additionally deny every
ordinary Suite table/RPC to recovery-only sessions. Dedicated recovery
operations verify the recovery case and session purpose explicitly.

### Abuse-control ledger

A small expiring ledger may retain only a keyed digest needed to count public
break-glass attempts, the time window, and counts/results. It must not retain a
raw IP address, submitted key, username/key pair, browser fingerprint, or other
recovery secret. The approved limits are 10 failed attempts per keyed
network-source digest in 15 minutes and 60 total failed attempts per hour for
the endpoint. Exceeding either returns the same generic temporary-unavailable
response and never locks the owner merely because an attacker knows the
username.

## Workflow A — Owner-initiated password reset

1. An AAL2 caller with `users.manage` opens the target user and confirms that
   identity was verified in person or by calling the known phone number.
2. The trusted start operation locks the target recovery row, invalidates any
   older unfinished case, records Suite revocation for every current target
   session, generates a strong temporary password, updates the Auth password,
   creates a 24-hour pending case, and records sanitized audit evidence.
3. The temporary password is returned once to the owner in a non-persistent
   reveal/print-free view. Closing the view cannot reveal it again; the owner
   must start a new reset if it was not safely delivered.
4. `username-login` verifies the temporary password through Auth but does not
   return an ordinary Suite session. It consumes the first-use gate and returns
   one short-lived recovery capability only.
5. The recovery page submits the new password to a trusted completion function.
   The unchanged D-128 screen runs with the user's approved context; success
   updates the Auth password, consumes the capability/case, and audits the
   result without signing the user into the application.
6. The user performs a fresh ordinary username sign-in with the new password.
   Expired, consumed, superseded, or failed cases return the same safe recovery
   failure and require a new owner reset.

Failure boundary: provider password update must succeed before the temporary
password is shown. Any database/provider mismatch remains access-denied,
creates a Critical safe-reference event, and requires trusted repair; it never
falls back to ordinary access.

## Workflow B — Lost MFA factor

1. An AAL2 caller with `users.manage` confirms direct identity verification and
   selects the identified lost verified factor from safe provider metadata.
2. The trusted start operation records Suite revocation for all target sessions,
   creates the recovery case, and asks the provider Admin API to delete that
   factor. No password change occurs.
3. The next correct-password sign-in is bound to a recovery-only session. If a
   verified factor remains, the user must challenge it before continuing. If no
   factor remains, the session exposes only TOTP enrollment.
4. The user enrolls and verifies a new TOTP factor through Supabase Auth. The
   completion operation confirms the new verified factor and case/session
   binding, completes the case, audits it, and signs out the recovery session.
5. The user performs a fresh ordinary sign-in. The recovery session can never
   be promoted in place to normal access.

The ordinary flow refuses an owner target that has no working verified factor;
that condition belongs to owner break-glass recovery.

## Workflow C — Owner break-glass pack

### Generate or replace while signed in

- Only the designated owner in a live AAL2 session may create/replace the pack.
- The trusted operation invalidates the prior active pack, generates a new
  public identifier plus high-entropy one-time key, stores only the verifier,
  and returns one print payload.
- The owner must explicitly confirm print, sealing, and secure storage before
  the new pack becomes the active recovery pack. An abandoned print flow does
  not silently invalidate the last confirmed usable pack.

### Public recovery

1. The public page accepts owner username and the one-time key under the
   approved abuse-control policy and always returns generic responses.
2. A valid request atomically consumes the active pack in Suite state, revokes
   every known owner Suite session, creates a recovery-only case/capability,
   and blocks ordinary owner access before any provider cleanup begins.
3. The trusted provider adapter deletes the owner's verified MFA factors and
   prevents old provider sessions from regaining Suite access. The owner then
   creates a new D-128-screened password and verifies a new TOTP factor.
4. A replacement pack is generated and shown once. Normal access remains
   blocked until the owner confirms that it was printed, sealed, and stored.
5. Completion consumes the recovery capability, audits the sequence, signs out
   recovery sessions, and requires a fresh ordinary sign-in.

PostgreSQL state and Supabase Auth Admin calls cannot participate in one shared
transaction. The proposed security boundary therefore makes the database
consume the pack and deny all normal access first, then performs provider
cleanup as a recoverable saga. A provider failure leaves the owner locked in a
safe recovery state and emits a Critical event; it never restores the pack or
ordinary access. D-134 approves this access-deny-first interpretation as the
atomic security outcome across the database/provider boundary.

## Workflow D — Provider-administrator recovery

- The committed runbook contains no provider credential, token, recovery key,
  real username, project secret, or physical storage location.
- It identifies the intended Supabase project by non-secret project name/ref,
  requires company-controlled dashboard access, records a safe emergency
  reason/reference, disables ordinary owner access first, revokes factors and
  sessions, and establishes the same recovery-only gate used above.
- Recovery still requires a new screened password, verified TOTP, and a newly
  printed/sealed pack before normal access.
- The procedure is rehearsed with a fake owner in development. Production use
  remains a separately approved emergency operation.
- A future company-server adapter must implement the same provider-neutral
  contract without retaining a Supabase runtime dependency.

## UI surfaces

- Owner user card: `Reset password` and `Recover lost authenticator` actions,
  each with direct-verification confirmation and target summary.
- Once-only temporary-password reveal with explicit copy visibility warning;
  no browser persistence, URL value, analytics, or printable app history.
- Recovery-only password replacement screen and TOTP replacement screen.
- Owner security screen: pack status/identifier, generate, replace lost/damaged
  pack, once-only print view, and storage confirmation.
- Public owner-emergency page outside the ordinary shell with generic errors.
- Bilingual English/Danish copy, keyboard/touch operation, screen-reader status,
  and phone/desktop parity.

## Audit and technical evidence

Sanitized security actions will distinguish reset requested, sessions revoked,
temporary credential used/expired, permanent password replaced, factor revoked,
factor replacement verified, pack generated/activated/invalidated/consumed,
break-glass completed, provider-admin recovery, and failed/denied attempts.

Audit metadata may contain non-secret case/pack/session/user references, safe
reason codes, counts, and result. Technical events use separate safe reference
IDs. Neither store accepts credential values, submitted keys, MFA material,
provider payloads, tokens, raw request bodies, or physical location.

## Delivery sequence

### Slice 3R-0 — Provider capability proof

- With explicit hosted-development approval, use disposable fake users to prove
  Admin password update, verified-factor deletion, provider-session effects,
  recovery-only session enforcement, and safe cleanup.
- No production access and no durable recovery workflow yet.

Gate: recorded evidence confirms the provider operations needed by this plan,
or the plan returns for owner review without changing approved behavior.

### Slice 3R-1 — Provider-neutral state and database gates

- Add the recovery state machine, pack/capability storage, recovery session
  purpose, constraints, indexes, grants, RLS, trusted transitions, and SQL
  regressions.

Gate: allowed/denied, expiry, one-time use, concurrency, secret-exclusion, and
ordinary-access denial tests pass locally/test SQL before hosted application.

Implementation evidence on 2026-11-18: the provider-neutral TypeScript state
module and additive database migration were implemented locally. A rollback-only
transaction against `PrintLab Suite Development` applied the migration and ran
the SQL regression successfully, then left the project unchanged at its prior
twelve migrations and seventeen public tables. The regression covered case
supersession/uniqueness, expiry, capability and pack one-time consumption,
replacement-pack activation, direct-access denial, trusted-operation denial,
secret-bearing-column exclusion, recovery-session authorization, and ordinary
operational/RPC denial. Durable development application was then approved and
applied only to `PrintLab Suite Development` as hosted
migration `20261118114007_slice3r_recovery_state_and_gates`. The installed SQL
regression passed. Security advisors reported only the existing intentionally
callable protected RPCs and the intentionally unused external leaked-password
option under D-128; no recovery helper was exposed. Performance findings were
unused-index informational notices expected in the fake, nearly empty database,
and health reported no findings. Production stayed at zero migrations and zero
public tables.

### Slice 3R-2 — Password recovery

- Add trusted start/redeem/complete functions, adapter contracts, owner and user
  screens, bilingual copy, and browser/API/database tests.

Gate: fake reset proves immediate Suite revocation, once-only/24-hour behavior,
screened replacement, fresh-login requirement, generic errors, and safe audit.

### Slice 3R-3 — MFA recovery

- Add factor selection/revocation, recovery-only enrollment, remaining-factor
  challenge, replacement verification, and regressions.

Gate: fake one-factor and two-factor users prove every D-130 branch, including
owner denial and no password change.

### Slice 3R-4 — Break-glass recovery

- Add designated-owner binding, pack lifecycle, public verification and abuse
  controls, provider cleanup saga, recovery gates, replacement confirmation,
  and UI/browser/API/database tests.

Gate: a disposable fake-owner pack is consumed end to end and every replay,
race, failure, ordinary-access attempt, and secret-leak check fails safely.

Development evidence (2026-11-20): the database/API/browser flow, replay and
race controls, failure limits, provider-cleanup failure, log review, and final
fake-owner cleanup passed. Production remains separately gated.

### Slice 3R-5 — Runbooks and rehearsal evidence

- Add provider-admin, pack-generation, inspection, full rehearsal, incident,
  and migration-equivalence guidance without secrets.
- Rehearse development recovery first. Production rehearsal remains blocked
  until production release is separately approved.

Gate: owner can follow the fake-data runbook, evidence contains no prohibited
material, and rollback/escalation paths are understood.

## Regression baseline

Automated evidence must cover at least:

- unauthorized, inactive, AAL1, revoked, wrong-target, expired, replayed, and
  concurrent requests;
- temporary-password first use, 24-hour expiry, supersession, rejected new
  password, and successful fresh sign-in;
- one remaining factor, no remaining factor, wrong factor, failed TOTP, new
  verified TOTP, and owner-without-factor denial;
- pack generation/confirmation, abandoned print, replacement, invalid key,
  replay, simultaneous valid requests, provider failure, full completion, and
  mandatory replacement pack;
- ordinary Suite data/RPC denial throughout every recovery-only state;
- audit/technical/browser/Edge Function logs containing no submitted password,
  key, capability, TOTP secret/code, refresh/access token, or service key;
- English/Danish, phone/desktop, keyboard/touch, refresh/restart, and generic
  public errors;
- existing Slice 3 access, account creation, permissions, RLS, and production
  blank-state regressions.

## Rollback and failure handling

- Each migration is additive and reversible before production data exists.
  Rollback never reactivates a consumed pack, expired capability, revoked
  session, or deleted factor.
- Frontend rollback may hide new recovery UI but cannot undo security state.
- A partially completed provider operation remains access-denied and is repaired
  through the provider-administrator path with audit evidence.
- Production adoption requires successful development evidence, complete diff
  review, separate commit/push approval, separate release approval, and the
  D-133 production rehearsal.

## Approved implementation decisions

1. **Designated owner identity.** Break-glass is bound to one fixed owner
   account at initial launch; there is no in-app ownership transfer. A future
   transfer requires a separately approved provider-admin procedure and new
   pack.
2. **Public abuse-control numbers.** The initial free-app policy allows
   10 failed break-glass attempts per keyed network-source digest in 15 minutes
   and 60 total failed attempts per hour for the endpoint, then return the same
   generic temporary-unavailable response. Retain only expiring counters/digests
   and never lock the owner merely because an attacker knows the username.
3. **Cross-provider atomicity.** The access-deny-first saga described above
   satisfies the atomic security outcome. PostgreSQL pack
   consumption/Suite revocation are one transaction; Supabase Auth cleanup
   follows, while any failure stays safely locked and requires repair. Direct
   mutation of provider-owned Auth tables remains excluded.

Implementation proceeds only through the 3R-0 through 3R-5 gates above. Every
code checkpoint still requires local validation, complete-diff review, and
separate commit/push approval; production remains separately gated.
