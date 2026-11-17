# Current Papirlager Workflow and Data Inventory

Status: Initial read-only workflow inventory and consolidated functional baseline approved under D-075; technical integration design remains unapproved
Inventory date: 2026-11-13

## Evidence boundary

- Operational application: `https://bryhl.com/dev/plab/`
- Public stock interface and authenticated administrative pages were inspected through real browser workflows.
- The application displayed demo access for the administrative area; no credential is recorded in this repository.
- Inspection was read-only. No stock, product, QR code, delivery status, history, user, or application setting was changed.
- No production source repository, database schema, server configuration, export, backup, or API contract was available for inspection.
- Live quantities, user details, credentials, and product/customer-specific records are intentionally excluded from this document.

## Current user-facing areas

### Public stock and scanning interface

- Three visible categories: **Medie**, **Stans**, and **Lak & Lim**.
- Each product displays a current whole-item quantity and a minimum quantity.
- Products at or below their minimum are included in the low-stock notice.
- The low-stock workflow can mark a product as ordered with an expected delivery date. That acknowledgement suppresses the active warning until the selected date boundary; the administrative view can later confirm delivery.
- The public interface accepts QR input and offers camera scanning.
- Receive QR codes prompt for a quantity, defaulting to one. Pick QR codes perform a one-item movement in the observed browser implementation.
- A successful scan returns movement type, product, new stock, minimum stock, and category information to update the visible count.

### Media administration

- Displays the total media count and a card for each media product.
- Product fields visible in create/edit workflows: name, description, minimum stock, current stock, receive QR code, and pick QR code.
- Stock can be adjusted directly in one-item increments or changed within the edit workflow.
- Products can be created and reordered by drag-and-drop.
- Receive and pick QR values can be registered, generated, saved, displayed, and downloaded.
- Expected delivery state can be viewed and confirmed as delivered.

### Die administration

- Each die record displays a name, dimensions/description, current whole-item quantity, and minimum quantity.
- An optional WINK number is available in create/edit workflows.
- Stock can be adjusted directly in one-item increments or changed within the edit workflow.
- Products can be created and edited. No separate die QR-registration link was visible during inspection.

### Coating and adhesive administration

- Each record displays a name, description, current whole-item quantity, and minimum quantity.
- Stock can be adjusted directly in one-item increments or changed within the edit workflow.
- Products can be created and edited.
- Separate receive and pick QR registration is linked from this area.
- Expected delivery state can be viewed and confirmed as delivered.

### Movement history

- History records category, product, movement type, before and after quantities, movement quantity, and timestamp.
- Movements are visibly distinguished as received or picked.
- History can be filtered by all categories, media, dies, or coatings/adhesives and is paginated.
- A destructive clear-history action exists. It was not used.
- No individual employee identity was visible in the observed history columns.

### User administration

- The visible user record contains username, optional email, creation time, and an action column.
- New-user creation requests a username, password, and optional email.
- Deletion logic exists for eligible users; the current signed-in user is labelled as the current user rather than offering that action.
- No role or granular permission field was visible in the observed interface.

## Observed technical interfaces

The browser implementation communicates with same-application PHP endpoints using JSON or form-data requests. Observed interface responsibilities include:

- media create/edit, stock adjustment, QR registration, and ordering/delivery state;
- die create/edit and stock adjustment;
- coating/adhesive create/edit, stock adjustment, and QR registration;
- QR movement processing across the active category;
- media reorder persistence;
- movement-history clearing; and
- user creation and deletion.

These are implementation observations, not an approved integration contract. Authentication, authorization, CSRF protection, database ownership, transaction behavior, concurrency control, stable identifiers, backup, and external support guarantees remain unverified.

## Current workflow model

```text
Create product and minimum
        ↓
Register receive/pick QR where supported
        ↓
Receive or pick whole-item quantities
        ↓
Update current count and append movement history
        ↓
At or below minimum → low-stock notice
        ↓
Mark ordered with expected date → confirm delivered
```

## Important boundary against the Suite prototype

- Current Papirlager stock is represented as whole-item counts (`stk.`), not kilometres, remaining roll length, batch quantities, or individually identified rolls.
- Under D-041 and D-042, Suite preserves whole-roll counts and records metres per roll from each media purchase order or receipt group. Roll length is not permanently fixed on the substrate type.
- A purchase such as `12 × 4,000 m` adds twelve full rolls at 4,000 metres each when received as ordered. Special orders may use another length.
- Available metres for a substrate are the sum of full-roll count multiplied by metres per roll across its received purchase groups.
- Different full-roll lengths may coexist for the same substrate. Each length group retains its own roll count and metres-per-roll value, while the substrate summary combines total rolls and total metres.
- When picking, Suite automatically uses the group if only one full-roll length is available. If multiple lengths exist, the operator must select the actual length taken before the stock movement is confirmed.
- A purchase order does not increase available media stock until an operator confirms the physical receipt. The operator verifies actual roll quantity and metres per roll; Suite adds only the confirmed delivery and records any variance from the order.
- Media low-stock warnings use the combined number of available full rolls. The project owner can edit a separate low-stock roll count for each substrate, and the warning appears at or below that count. Available metres remain informational only for this rule.
- Initial purchasing remains external: Suite alerts the project owner, who places the supplier order outside Suite and then records the pending order for tracking. Suite does not send the supplier order.
- The current Papirlager `Bestilt` workflow captures only an expected delivery date. Suite replaces it with an approved `Register order` record containing prefilled substrate; required roll quantity, metres per roll, order date, and expected delivery date; optional supplier, order reference, and notes; and a calculated total-metres display.
- Operational inventory email policy is approved: immediate first low-stock notice; suppression while an active order exists; reminder on the expected delivery date; one daily overdue digest; immediate receipt-variance notice; and no email for a matching successful receipt.
- Notification recipients are configurable from the initial release through protected system configuration; recipient changes are audited.
- Multiple recipient addresses are supported, with independent subscriptions per recipient for low stock, delivery reminders, overdue summaries, and receipt differences. Substrate- and category-specific routing are excluded initially.
- Pending media orders use `Awaiting delivery`, `Partially received`, `Received`, `Overdue`, and `Cancelled` states. Partial receipts add only confirmed physical stock and retain the outstanding quantity.
- Authorized actions include editing order details or expected date, receiving a full or partial delivery, cancelling with a reason, and closing an undelivered remainder with a reason. These changes are audited.
- Rolls shown in available media stock are normally full rolls. The approved initial model does not identify individual rolls or track partial-roll remaining length.
- The existing Suite prototype's roll counts, kilometre totals, material locations, and sample scanner results are illustrative and must not be treated as Papirlager facts.
- Papirlager currently combines consumable media, reusable dies, and coatings/adhesives. Suite separates them: Material Inventory contains substrates and coatings/adhesives, while die cuts and their physical/technical records belong only to the Die Cut Designer / Die Library.
- Die migration is staged. Papirlager remains unchanged and authoritative while records are copied and reconciled against Papirlager and physical stock; Suite becomes authoritative only after project-owner approval.
- Identical physical dies remain one die record with a usable whole-number quantity. One is the working die and any additional quantity represents new spares; damaged dies are immediately discarded and removed through an audited adjustment.
- Each die record has an owner-editable usable-quantity reorder trigger. The warning appears at or below that count through both persistent in-app notification and the approved configurable email policy.
- Lak & Lim uses full-container counts and kilograms per container. Total kilograms equal container count times kg per container, while the editable low-stock trigger remains a container count. Partial opened-container contents are not tracked initially.
- Each Lak & Lim product has one fixed kilograms-per-container value; multiple container-size groups for the same product are not required.
- Substrates and Lak & Lim retain separate product-level Receive and Pick QR codes. Receive confirms quantity and the applicable order/group; Pick removes one full roll or container after showing the exact change. Multiple media lengths require operator selection. Die cuts do not use these material QR codes.
- Suite embeds the QR generator in each material product page. Stable codes can be previewed, test-scanned, downloaded as PNG, printed/exported as PDF labels, and reprinted without change. Protected replacement invalidates the previous pair and is audited.
- Manual material correction targets the exact media-length group or Lak & Lim product, requires an approved reason, prevents negative stock, and appends a new movement rather than changing history. A separate protected Inventory correction permission is held by the project owner initially.
- Suite removes Papirlager's destructive Clear history action. Movement history is stored server-side, paginated, filtered, CSV-exportable to authorized users, backed up, monitored for growth, and eligible for non-destructive archiving under a later approved retention policy.
- Ordinary operational users may view/search movement history. CSV export requires a separate protected Inventory history export permission held by the project owner initially; exports are audited and remain separate from security-audit access.
- Each substrate and Lak & Lim product has one fixed storage location shared by all of its roll-length groups or containers. Per-item and multi-location tracking are excluded initially.
- Each substrate product has one fixed width. A future width creates a separate product that may reuse the same name but has independent identity, stock, thresholds, location, QR codes, orders, and history.
- Representative supplier labels confirmed the approved substrate master fields: supplier/code, width, family/appearance, thickness or grammage, treatment, core, and conditional face/adhesive/liner construction. Purchase groups retain quantity, metres per roll, dates/reference, optional best-before, and receipt variances; metres and square metres are derived.
- Shipment-only customer/address, pallet, reel, barcode, pallet weight/dimensions, splice/joint, and label-print details are excluded. No image-specific customer or shipment values are recorded.
- Different supplier constructions remain separate substrate products even with the same friendly name/width. A shared category may group them for search/reporting, but their stock and operational records do not merge.
- Planned jobs do not reserve material. Full-roll stock remains the physical count until a confirmed Pick movement removes a roll from its length group.
- Picked substrate rolls remain in the print room to climatize and never return to available warehouse stock. Suite has no substrate Return action; post-pick usage or partial state is outside the full-roll inventory model.
- Pick movement history is sufficient evidence of transfer to the print room. No separate print-room balance, climatization list, timer, readiness state, or job link is required initially.
- Material Inventory includes a protected Stock count screen: substrates are counted per roll-length group and Lak & Lim per full container. Only reviewed differences append correction movements; print-room rolls are excluded.
- Inventory and Die Library use central PrintLab Suite accounts/permissions. Papirlager credentials and its separate user list do not migrate; protected inventory permissions remain independently assignable.
- Material migration is staged: test-copy and enrich data, reconcile with Papirlager and physical count while Papirlager remains authoritative, perform a separately approved final freeze/export/reconciliation, require owner approval for Suite authority, then retain Papirlager read-only for rollback before separately approved retirement.
- Existing movements are imported as visibly labelled read-only Legacy Papirlager history when reliable structured export is available, preserving only source fields. Otherwise a dated protected CSV archive is retained. Legacy movements never determine Suite opening stock.
- Before cutover, every migrated substrate and Lak & Lim product receives a tested Suite QR pair. At cutover, Suite labels replace active Papirlager labels; old mappings/printable artifacts remain only in the protected rollback archive and are not accepted by Suite.

## Implementation and cutover details still required

1. Owner-provided offline export samples and reliable export packaging for migration rehearsal; no direct Papirlager access or runtime connection is allowed.
2. Exact rollback-period duration and operational success criteria before Papirlager retirement.
3. Approved Brevo sender/domain/recipient configuration and delivery setup under the existing email decisions.
4. Production Supabase configuration, company-host migration, offline import packaging, manual operational freeze/handover, monitoring, and rollback/reactivation procedures under the approved architecture.
