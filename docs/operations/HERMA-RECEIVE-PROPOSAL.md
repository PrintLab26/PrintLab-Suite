# HERMA barcode Receive — proposal for owner review

Status: owner selected the interaction choices in D-169; the detailed design is
still proposed. No barcode parsing, new data model, provider integration or
production behavior is approved or implemented by this document.

## Evidence and limits

The HERMA EPSMA guide describes separate EAN-13 product codes, Code 128 roll
details (application identifier 8001), roll identifiers, pallet identifiers,
and an optional delivery file. A photographed pallet label also shows multiple
roll-length groups as printed text. The photo alone does not establish that its
product code identifies a specific width or that its pallet barcode contains the
roll quantities. The supplier described its barcodes as static; the exact scope
of that statement needs confirmation. No operational identifiers are stored here.

## Proposed first step: product lookup for Receive

1. Provide an explicit supplier-barcode Receive action alongside the existing
   Suite QR workflow. Scan or enter a supported HERMA EAN-13 value.
2. Resolve a previously configured exact barcode mapping to a Suite product.
   If missing or ambiguous, do not guess or change stock; offer an authorized
   mapping workflow or manual selection as separately approved.
3. Offer Standard width (selected by default, using the mapped product's saved
   default) and Other; Other reveals a width input. Matching rules remain open.
   Choose an applicable order and enter actual quantities and metres per roll.
   A barcode identifying a product must not be assumed to provide these values.
4. Show the exact proposed receipt and require explicit confirmation. Use the
   existing validated stock operation, history, idempotency and offline rules.
   Do not automatically receive stock just because a code was scanned.

Supplier mapping would be shared and protected using an existing appropriate
management permission, with uniqueness, audit and server-side authorization;
the exact permission, supplier identity and ambiguity rules need owner approval.
EAN-13 values should be retained as text, with leading zeros and checksum
validation. No customer/order, pallet or roll identifiers should be retained
unless their purpose and data handling are separately approved.

For a delivery with more than one roll length, the operator would review each
actual length and quantity within one batch. The owner confirmed all-or-none
saving; conflict handling still needs detailed review, and the current form does
not already provide this batch workflow.
Scanning the same static product barcode again is not proof of a duplicate
delivery. Separate delivery identifiers and duplicate rules require approval.

Recommended initial scope is product lookup only, with manual verified values;
it avoids relying on unconfirmed roll-detail fields or a supplier delivery file.
It is a proposal, not a decision to change the current QR-only scanner.

## Detailed design for review — 9 December 2026

The following rules are proposed, not implementation authorization.

### Scan, mapping and width

- Phone camera and handheld scanner enter the same supplier-barcode Receive
  flow. Accept a HERMA product EAN-13 as text, validate its length and checksum,
  and preserve leading zeros. Scanner prefixes, terminators and supported
  hardware must be verified; do not infer Code 128 payloads from an EAN scan.
- A protected shared mapping links one supplier barcode to a material family
  and its permitted Suite substrate products by width, with one saved default
  product/width. Propose `inventory.products_manage` plus MFA to create, change,
  deactivate or reassign a mapping; audit those changes. Ordinary authenticated
  operators may use an active mapping to receive stock. The exact data model,
  authorization and supplier association remain subject to approval.
- Standard selects the saved default. Other accepts a positive whole-mm width
  and looks for an active mapped product with that exact width. If none exists,
  the owner wants the user to be able to create a product; the permissions and
  online/offline creation workflow need a decision. Do not silently create or
  select an arbitrary match. The owner confirmed one width per batch, so a
  multi-width delivery uses separate batches.
- Unknown, invalid or inactive barcode: show a clear reason and allow retry;
  no stock change. Mapping management requires an online authorized user. The
  existing manually selected Receive remains an independently available path.

### One batch and confirmation

- After selecting width, optionally select an existing compatible pending
  order, then add one or more rows of actual roll length in whole metres and
  positive whole-roll quantity. Show each row, the total rolls and metres, the
  product, width and any order difference. Prevent duplicate length rows or
  explicitly combine them before review; require explicit final confirmation.
- Use a single all-or-none server transaction: validate the entire batch,
  lock affected products, stock groups and any selected order in stable order,
  then write each length group's stock and movement history plus one batch
  result. If any row fails, no row changes stock. Existing Receive is a
  single-operation path, so this needs new server behavior and tests.
- Use one unique operation ID for the batch, not the static HERMA barcode. The
  same ID and payload returns the original outcome on retry; the same ID with
  different content is rejected. Two independently confirmed batches using the
  same static barcode cannot automatically be identified as the same delivery.
- Propose that an order may be selected only if it matches the product and each
  actual length allowed by the existing order model; flag mismatches instead of
  guessing. The current model may not support one order covering multiple roll
  lengths; this interaction needs a separate owner decision and design review.

### Offline capture and synchronization

- While online, an authenticated operator explicitly prepares the device and
  caches the minimum permitted barcode mapping, product/width information,
  relevant order data and versions. Protect access consistently with the
  currently approved browser-local offline model; it is unencrypted. No new
  claim of secure device storage is made. Do not retain pallet or roll IDs.
- Offline scans use the cached mapping only and display its capture time; unknown
  or ambiguous codes stop without a batch. The operator enters all actual rows,
  reviews them and saves a single labelled Pending batch on that device. Pending
  is not shared stock; the complete batch and its operation ID persist on reload.
- On reconnect, propose rechecking authorized user and original session,
  mapping/product versions, width, row validity, current order state and
  permission server-side before the all-or-none transaction. A changed mapping,
  inaccessible product, changed order or expired/revoked session becomes Needs
  review rather than partially applying or silently choosing another product.
- A retry with the same operation ID cannot duplicate the batch. A protected
  `inventory.offline_review` user may review and cancel an unresolved batch with
  durable audit. Different-session pending batches stay for protected review;
  a path for authorizing or re-entering them must be agreed before build.
  Ordinary stock-count changes alone need not cause a conflict if all receipt
  validations still pass; do not claim otherwise.

### Decisions and verification still needed

- Decide who may create a missing-width product and how creation works offline;
  approve the mapping permission and how defaults are changed or deactivated.
- Decide how an order with a fixed roll length interacts with multiple actual
  lengths, excess quantities and variances; the owner confirmed all-or-none.
- Confirm offline cache exposure, maximum size and age, access after sign-out,
  review/cancellation and whether an offline unknown barcode may be saved as an
  unsubmitted draft. Confirm supported phone and handheld devices and symbologies.
- Validate with fake data and confirmed HERMA examples: both scanner inputs,
  leading-zero/checksum handling, width mismatch, unknown and duplicate mappings,
  batch rollback on one invalid row, two clients, duplicate requests, reconnect
  after a lost response, changed mappings/orders, revoked sessions and audit.

## Later options requiring separate decisions

- Scan the Code 128 roll-details barcode to propose width and length only after
  HERMA confirms field positions, units, range and representative examples.
  Verify the product association separately. Require operator review and
  handle multiple actual lengths without guessing.
- Consider the supplier delivery file plus pallet number for a multi-roll
  receipt. Its format, availability, trust, duplication prevention, grouping,
  retention, corrections and receiving confirmation would need separate review.
- The owner wants both phone and handheld scanners. The current camera uses a QR
  decoder; linear barcode support needs a separately reviewed decoder and device
  tests. Handheld scanner prefix and terminator behavior must be characterized.
- The owner wants offline lookup. Decide what mappings are cached, how a whole
  batch persists and synchronizes, and how conflict, replay and session expiry
  are handled. Do not assume the existing single-movement queue covers batches.

## Acceptance before operational use

Use labelled synthetic fixtures and approved supplier examples to test valid,
invalid and unknown codes, checksum failures, same barcode for different widths,
mapping permissions, scan/cancel with no movement, explicit confirmation,
quantity and length validation, duplicate scans, concurrent requests, audit,
device and scanner behavior, offline boundaries and receipt history. Confirm
that the existing Suite Receive/Pick labels continue to work unchanged.
