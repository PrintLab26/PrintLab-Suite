# HERMA Receive — implementation scope for review

Status: local implementation preparation. D-169–D-173 record owner choices;
deployment, production configuration and live data are not authorized.

**D-174 trust boundary:** automatic sync is allowed for a recently prepared
cache, accepting that intentional changes to unencrypted local data or rebinding
a draft to a newer preparation cannot reliably be detected. Do not describe the
server preparation time as proof of the offline capture time. Session,
mapping, product, order, atomicity and idempotency checks remain required.

**D-175 order boundary:** when a new-width product is needed and the order is
for a different width, keep that order unlinked and unchanged; receive the new
width separately in the protected atomic product/mapping/receipt transaction.

## Approved detailed design and local test contract — D-173

### Same-phone adoption

- After reconnecting, an MFA-verified `inventory.offline_review` user reviews
  the complete local draft and gives a reason. Protected product creation or
  mapping changes require their own permissions. The app attributes the
  manager as the confirming actor and marks the locally recorded original actor
  and capture time as unverified client claims.
- Submit original draft ID and new adoption operation ID to a trusted server
  transaction. Serialize both identities under unique durable constraints;
  check whether the original already succeeded before applying anything. Save
  adoption reason, actor attribution, batch, movement links and idempotent
  response atomically. Concurrent submit/adopt and lost-response retry produce
  at most one stock change; an already completed batch returns its result.
- Only after confirmed server success update the local draft status. Retain the
  draft on failed or uncertain responses. Never trust a browser-only adopted
  flag or local user/session fields as evidence of server authorization.

### Mixed-length over-delivery

- For an order with two remaining rolls and four delivered, require an
  authorized variance review and reason. Allow correction, or accept two
  against the order and two as an extra receipt linked to that order and batch.
  The original ordered quantity and length remain unchanged.
- For multiple actual-length rows, the reviewer assigns each row's ordered and
  extra counts. Each is a non-negative whole number, their sum equals the row's
  received count, and ordered allocations sum to the current remaining count
  for over-delivery. Lock and revalidate the order, mapping and all affected
  groups immediately before a single transaction updates stock and records
  the original rows, allocation, actual metres, variance, reason and audit.
- Clarify which existing permission grants this review before implementation;
  do not infer authorization merely from a manager label. Recheck race, closed
  order, stale order, mapping and permission server-side; otherwise no writes.

### Device and decoder

- Preserve local drafts across sign-out; app screens show own drafts and only
  minimal notices for other users until protected online review. IndexedDB is
  unencrypted and accessible to the browser profile: interface restrictions do
  not provide confidentiality or integrity. Explain local data loss on device
  reset and keep only essential data. The seven-day warning permits stale
  drafting, but requires current online review before stock changes.
- Encapsulate phone EAN-13 decoding behind a replaceable adapter. Evaluate
  maintained alternatives and ZXing (maintenance-mode tradeoff), package
  licence and provenance, offline asset caching and intended Android/iPhone
  browsers. No external dependency is installed by this planning document.
  Retain checksum and leading-zero validation, manual entry and QR regression.

### Synthetic acceptance cases

1. Original already applied, response lost, then manager adopts: one receipt,
   original result returned; retry and concurrent original/adoption still one.
2. Adoption denied without permission, MFA or valid session; product creation
   separately denied without its permission; neither attempt writes stock.
3. For remaining two rolls, receive 2 x 4000 m plus 2 x 3500 m: reviewer
   explicitly allocates two to order and two as linked extra, preserving all
   lengths, reason, actors, order history and exact stock totals atomically.
4. Reject negative, fractional, excessive or incomplete allocation; changed
   order/version, inactive mapping, invalid row or forced last-write failure
   leaves product, mapping, order, stock, movements and audit unchanged.
5. Test sign-out/reload and different-user protected views; retained drafts,
   stale-cache warnings, unencrypted-storage disclosure and upgraded existing
   pending queues. Verify online server review rather than trusting device time.
6. Test camera denial, checksum and leading-zero cases, manual entry, existing
   QR behavior and offline prepared assets; owner-led real-phone scanning and
   fake-Development migration remain later, separately reviewed checks.

## Phone-first update — D-172, 2026-12-10

The first slice targets phone-camera EAN-13 scanning. Dedicated handheld
integration, device settings and physical acceptance are deferred until after
launch; retain the existing Suite QR path. The owner approved these safeguards:

- A manager explicitly reviews and adopts another operator's draft as a new
  authorized operation; record both actors and prevent the original draft from
  subsequently submitting. Design the durable linkage and race protection before
  building it; a local-only flag is insufficient across devices or sessions.
- Stop over-delivery for authorized review, recording actual quantities and a
  reason. Apply the linked-extra and allocation design above; verify the exact
  existing permission before implementation.
- Display mapping preparation time and warn when older than seven days. Stale
  data may support drafting, but stock changes require online review. Define
  the online review, clock handling and mapping revalidation in the detailed
  design before implementation.
- Preserve pending drafts on sign-out. Restrict access and submission to the
  original operator or an authorized adopting manager; explain unencrypted
  browser storage, minimize cached data, and define practical access controls
  without claiming that browser-local data is encrypted or confidential.
- Review decoder maintenance, licence, supported browsers and offline operation
  before requesting approval to add a dependency. Physical phone tests are
  required before operational acceptance.

### Proposed local implementation sequence

1. Review the existing scanner, permissions, order and offline models; specify
   the adoption protocol, cross-device ownership, review actions and data limits.
   Resolve uncovered behavior with the owner before changing it.
2. Select a reviewed phone EAN-13 decoder, subject to dependency approval;
   implement mapping and width validation while preserving Suite QR scans.
3. Implement protected product/mapping management and server-side atomic batch,
   order variance, idempotency, durable actor attribution and audit, with local
   synthetic and rollback-only tests before any hosted migration is proposed.
4. Add phone UI and offline preparation, persistent pending drafts, stale-cache
   review, reconnect conflict handling and manager adoption. Preserve existing
   offline Receive/Pick queues during storage upgrades.
5. Run the tests below locally, then separately propose fake-Development and
   owner-led real-phone checks. Production release requires separate approval.

### Additional D-172 regression tests

- Two sessions compete to adopt or submit a draft: at most one stock batch is
  created; both actors and durable adoption evidence are correct. Verify denial
  for unprivileged, expired or revoked sessions and response-loss retries.
- Over-delivery cannot post without the defined authorized review and reason;
  no partial batch is recorded, including during simultaneous order changes.
- Check the seven-day boundary, offline clock anomalies, warning and required
  online review, refreshed/changed mappings, and stale-order conflicts.
- Sign out, reload and sign in as the same or another user: pending data is not
  lost, unauthorized submission is blocked, and shared-device exposure and
  storage upgrade behavior are accurately presented and tested.
- Verify decoder licence review, supported phone browsers, offline readiness,
  leading zeroes, checksum, camera denial and representative printed labels.
  Physical device scanning is not established by mocks.

## Scope and boundaries

- Support HERMA product EAN-13 scans with phone camera and manual
  entry. Preserve leading zeros, validate checksum, and keep Suite QR scanning
  unchanged. Code 128 roll-detail decoding and supplier delivery-file/pallet
  lookup are outside this first implementation. No real identifiers in tests.
- Shared mapping: supplier barcode to a family of width-specific Suite
  substrate products and a single saved default; Standard preselects it, Other
  requests width. Unknown, inactive or ambiguous mappings stop for review. One
  barcode may map to multiple widths, but one batch contains just one width.
- Mapping management and new-product creation require `inventory.products_manage`
  and MFA, with protected server authorization and security audit. An ordinary
  authorized operator can prepare a draft; no unprivileged user can commit a
  product or modify a mapping. Owner review of this exact permission is required.
- Propose product fields copied as a starting point only; show the inherited
  supplier, product code, specifications, location and threshold for review.
  Apply existing required-field, duplicate and width validation. No guessing or
  silently replacing an existing product. Permissioned users choose the default.

## Batch and order behavior

- Input: one selected product/width, optional order, and rows of positive integer
  roll counts and positive integer metres per roll. Combine identical lengths or
  block them explicitly before review. Show actual rows, total rolls and metres,
  ordered quantity/length and differences; require one explicit confirmation.
- Server-side atomic operation: validate and lock the mapping, product, order
  and stock groups in a stable order; create the new product and mapping if
  applicable; insert or increment each actual-length group, create a movement
  per group and a batch record linking all movements, update the selected order,
  persist variance details and required audits; commit everything or nothing.
- One stable client-generated operation ID identifies the entire batch. An
  identical retry returns the prior result; the same ID with different content
  is rejected. Prevent concurrent duplicate operations and lost order updates.
  Static barcode equality alone does not establish a duplicate delivery.
- Existing orders specify one intended roll length. Count actual rolls against
  remaining ordered rolls, keep partial orders open, and record each actual
  length and the differences in metres. A mixed-length difference is a variance
  requiring review; an amount exceeding the remaining roll count stops for review
  under the approved proposal. Never silently change the original order details.

## Offline and safety

- Extend the existing explicitly prepared, unencrypted browser-local storage
  with only required mappings and one complete draft/batch including operation
  ID, product/width, rows, relevant version, actor/session/device and timestamp.
  Cached lookup is limited to already prepared mappings. Do not copy secrets,
  pallet/roll identifiers or unrelated supplier data into the offline cache.
- Pending drafts survive reload and are not shared stock. If a new width is
  needed offline, retain the proposed product details and receipt draft; product
  and stock are not created until an authorized user reviews online.
- On reconnect, validate current authorization, original session, mapping and
  product version, order state and complete batch. On conflict, report Needs
  review and apply no rows; retain capture for protected review/cancellation.
  Use the existing `inventory.offline_review` permission and audited cancellation.
  Implement explicit adoption only after the cross-session handoff design is
  reviewed; never silently sync another user's capture as the approver.
- A barcode scan only opens a draft; it never creates a product or movement.
  Do not auto-receive, enable email, touch Papirlager, deploy or publish.

## Expected implementation surfaces

1. Reviewed database migration: protected supplier mapping/default constraints,
   atomic batch and order variance representation, durable idempotency results,
   authorized review/cancellation and audits. Preserve existing QR, history,
   orders and their clients; no production migration without separate approval.
2. Inventory domain/API: EAN-13 parser and mapping adapter, width and batch
   validation, product-create/review path, transaction result and error states.
3. UI: phone camera input, mapping management, width selector,
   multi-length receipt review and creation flow, English/Danish, responsive and
   accessible controls, explicit stale/offline states and reviewable variances.
4. Offline store/sync: versioned cache and atomic pending batch representation,
   same-session retry, review and cancellation, and upgrade of existing device
   storage without losing existing pending Receive/Pick operations.
5. Tests and documentation: synthetic database rollback/concurrency tests,
   domain/unit and mocked browser tests, followed by separately approved fake
   Development migration and owner-led hardware checks. Update project records
   only when behavior is verified.

## Verification matrix

| Area | Required tests |
| --- | --- |
| Barcode and width | Valid/invalid checksum, leading zeros, scanner input, unknown/inactive/ambiguous mapping, default/Other and exact width, new product and duplicate races. |
| Security | Permission and MFA denial for mapping and creation, revoked sessions, no write from scan/cancel, authenticated operator access, immutable audit and safe error messages. |
| Batch | Single and multiple lengths, exact totals and units, order partial/full/variance, excess blocked, invalid row causes zero writes, product creation rolled back with batch failure. |
| Concurrency/retry | Same operation repeated/concurrent once only, changed payload rejected, two different batches serialize, order or mapping changes lead to review, lost response retry returns same result. |
| Offline | Reload and preserve draft, existing queue migration, offline new-width review, reconnect all-or-none sync, changed mapping/order and session denial, authorized review/cancel, no duplicate on retry. |
| Device/UI | Mocked phone/desktop English and Danish, keyboard controls, phone camera and QR regression; physical phone decoding with approved supplier examples remains separate acceptance. Handheld acceptance follows launch. |

## Remaining decisions before implementation

1. Implement and verify the approved secure same-phone adoption protocol and
   durable, race-safe linkage between original and adopted operations.
2. Define supported phone browsers, review the EAN-13 decoder and request
   dependency approval. Handheld devices are deferred until after launch.
3. Verify the permission for over-delivery review, detail accessible variance
   UI and terms; obtain confirmed HERMA EAN examples and width mapping evidence.
4. Specify cache size, clock handling, shared-device access and draft retention
   in line with D-145/D-146, including unencrypted-storage limitations. Then
   request approval for implementation and fake-data tests.
