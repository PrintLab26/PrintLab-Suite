# Owner guide: inventory import and cutover

This guide is for the designated PrintLab Suite owner. It explains how to review
an owner-supplied file, compare it with a physical count, prepare QR labels and
retain rollback materials. **It does not authorize a live import or cutover.**

Today, use the fake-data Development project for practice only. The production
environment and real-data release require separate approval. The USB backup
tool and full restore rehearsal are not yet fully verified; physical printing and
phone-camera scanning also remain to be verified. Do not rely on this guide for
live cutover until those gates and the owner acceptance checks have passed.

## Before starting

1. Sign in to Suite as the designated owner with your username, password and
   authenticator. The import and rollback archive need a live connection and MFA.
   Staging QR pairs also requires the separately assigned QR-replacement permission.
2. Confirm which environment you are using. Use clearly labelled synthetic files
   and products in Development; never put real customer or operational data,
   passwords or recovery secrets in the project repository.
3. Before any real import or major change, make and verify the approved USB
   backup. D-154 permits unencrypted backup files; keep the readable drive in
   controlled company custody. A complete isolated restore rehearsal is required before go-live. If
   the approved backup method is not ready or a backup fails, stop.
4. Arrange the separately approved cutover and rollback plan. The exact
   Papirlager export method, rollback period, and reactivation procedure are not
   yet agreed. Confirm them with the responsible administrator and owner before
   attempting a real cutover; do not guess the steps.

Papirlager remains the authoritative system during preparation. Suite never
connects to, changes, or synchronizes with Papirlager. Do not stop its use,
change its labels, or declare Suite authoritative without separate approval.

## Obtain and prepare a file

Ask the responsible person to provide an offline export through the approved
company process. The repository does not establish a reliable Papirlager export
button, format, or procedure, so obtain and check those instructions before use.
Keep the original securely under company control. Do not send it to the developer,
place it in Git, or use real data in Development.

The current Suite preview accepts a UTF-8 comma-separated `.csv` file of at most
5 MB, with a header row and at least one data row. Prepare separate files for
substrates and for coatings/adhesives. If you need to correct a file before
uploading, keep the original and the corrected copy under company control; Suite
retains the exact file that you approve.

For every row, provide a product name, storage location, low-stock threshold and
whole-roll or whole-container quantity. A substrate also needs supplier, supplier
product code, width in millimetres and whole metres per roll. A coating or
adhesive also needs kilograms per full container. Use non-negative whole numbers
for counts, positive whole metres per roll, and a decimal point for decimals.
Optional substrate details may be mapped when present. Do not guess missing
values. Die records are outside this material import.

## Preview, map and reconcile

1. Open **Import preview** (`/inventory/import`). Choose the material type and
   select the CSV file. Uploading here creates only a temporary preview; closing
   it, signing out or losing the connection clears that preview.
2. Under **Map columns**, choose the matching source column for each required
   field. Choose optional columns only when applicable. Each mapped field needs a
   different column. Review **Unmapped source columns** and each flagged row.
   A populated column that is not mapped is flagged; it is not silently imported.
3. Investigate missing or invalid values, possible duplicates, and possible
   existing products against the source and the actual materials. Substrate rows
   with the same supplier, product code and matching product details may represent
   different roll lengths. Conflicting details and repeated lengths are flagged.
   Similar names or supplier codes do not automatically overwrite a Suite product.
4. Correct the source file and upload it again if needed. If a row must be left
   out, enter a clear **Skip reason** for that row. Check the proposed create,
   flagged and skipped totals; resolve all remaining flags before approval.
   **Discard preview** stops the review without changing Suite stock.
5. Physically count the full rolls in each length group and the full containers
   of each coating/adhesive. Enter each **Physical count**. Compare the source,
   physical count and displayed difference. Investigate discrepancies; the
   owner-approved physical count becomes the Suite opening quantity. Partial
   containers and rolls already picked into the print room are outside this count.
6. Choose **Review approval** and inspect the captured product names, lengths,
   counts and skip reasons. Choose **Back** to change the review. Only after the
   review is correct and the owner is authorized to create the opening records,
   choose **Approve import**. This changes Suite product and stock records; it
   does not change Papirlager. Repeat the process for the other material type.

If the result is uncertain, use the same approval retry offered by the screen or
open **Load import records** and **Review evidence** before starting again. Do
not create a second import merely because a response was delayed. The protected
record retains the supplied file, mapping, validation, skip decisions, counts,
approval and summary; **Download original CSV** retrieves the supplied file.

## History and QR preparation

Legacy history does not establish opening stock. When a reliable structured
history export is unavailable, open **Legacy history archive** from inventory
history (`/inventory/legacy-history`), enter its **Source export date**, choose
the UTF-8 CSV, review and confirm the archive. Use **Load archives** and
**Download original** to inspect the retained, read-only file. This is an archive,
not an import of searchable Suite movement records.

For each migrated substrate and coating/adhesive:

1. Open **Material QR labels**, then **Migration QR rehearsal**
   (`/inventory/qr-cutover`), and select the migrated product. Choose **Stage QR pair**.
   These codes are inactive and cannot make stock movements.
2. Download or print both labelled **MODTAG / RECEIVE** and **PLUK / PICK**
   codes. Print and test-scan the actual physical labels for the correct product
   and action before activation. In **Test scan label image**, supply an image
   of each label and check that both show **Tested**. A scan of a generated image
   alone does not prove that the physical print or phone camera works.
3. In **Protected rollback archive**, enter the actual old Receive and Pick
   values and attach the owner-supplied printable legacy label artifact as PDF
   or PNG, up to 5 MB. **Review archive**, check the values and filename, then
   **Confirm archive**. Use **Load rollback archives**, **View archive**, and
   **Download original artifact** to confirm the protected copy is usable.
   Do not invent old values or attempt to generate or alter Papirlager labels.
4. For a clearly labelled `TEST ONLY` product in Development, after both staged
   scans and the matching archive are ready, choose **Record synthetic rehearsal**.
   This records a practice result; it does not activate or replace any labels.

Keep the old mappings and printable artifacts protected for an approved rollback.
Suite does not accept old Papirlager QR values for stock movements. Do not leave
both sets of physical labels in use for the same workflow.

## Final cutover — separately approved

On the separately approved cutover date, stop new Papirlager movements through
the approved company procedure, take a final export, and compare it with the
physical count and pending orders. Resolve differences, check all groups and
counts, and obtain the owner's approval of the final reconciled opening data.
All active migrated products must have staged and tested pairs and matching
rollback archives. Confirm the verified backup and rollback readiness again.

Only after that separate approval, and after the physical labels have been
printed and test-scanned and the old labels removed, open the relevant product
in **Migration QR rehearsal**. Under **Separately approved cutover**, read the
confirmation carefully. Select it only if every statement is true, choose
**Review activation**, then **Confirm activation**. Activation enables that
Suite pair for stock movements. Repeat for each migrated product, checking the
shown state and keeping the physical handover consistent with the approved plan.
If any prerequisite or response is uncertain, stop and inspect the record;
do not assume that a code is inactive or that cutover is complete.

## Errors, withdrawal and rollback

- Before approval, **Discard preview** is safe and leaves authoritative Suite
  records unchanged.
- After approval but before any operational activity depends on the opening
  records, the owner may open **Load import records**, choose **Review evidence**,
  enter a **Withdrawal reason**, then choose **Review withdrawal** and
  **Confirm withdrawal**. The system
  records reversing changes and retains both attempts and the reason. If it
  refuses withdrawal, stop and investigate; do not bypass the check.
- After a receive, pick, correction, count, order or other dependent activity,
  do not delete, overwrite or silently rerun the opening import. Use the approved
  append-only correction or record-amendment workflow with its required reason.
- Reactivating Papirlager or reconciling changes during a rollback requires the
  separately approved rollback procedure. The old QR mappings and artifacts are
  for that protected procedure only; the precise steps and rollback period remain
  to be agreed. A Suite import withdrawal is not a complete cutover rollback.

## Practice and final checks

Use only `TEST ONLY` data in fake-data Development to practise upload, mapping,
skip decisions, physical-count differences, approval, safe pre-live withdrawal,
staged scans and the synthetic QR rehearsal. Confirm the source and protected
records after each action. Never claim that a synthetic rehearsal proves a real
phone scan, physical print, backup restore, or approved cutover.

Before go-live, complete the separately planned device, security, inventory,
offline, email, import, QR and restore acceptance checks and obtain explicit
owner go-live and production-release approval. Keep the existing applications
independent and available under the approved rollback plan.
