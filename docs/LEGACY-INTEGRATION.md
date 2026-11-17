# Legacy Applications and Independence Boundaries

## Existing systems

### PrintLab

- Reference URL: https://madfox88.github.io/PrintLab-App/
- Current position: published and working
- Protection rule: no changes from this project without a separately approved task

### Papirlager

- Reference URL: https://bryhl.com/dev/plab/admin/dashboard.php
- Current position: existing operational application
- Protection rule: no changes from this project without a separately approved task
- Read-only evidence: public and administrative workflows were inspected on 2026-11-13 and recorded in `PAPIRLAGER-INVENTORY.md`; no operational data was changed
- Observed boundary: current stock uses product-level whole-item counts across media, dies, and coatings/adhesives; individually tracked rolls and length-based balances were not observed
- Technical observation: browser-visible PHP endpoints exist, but Suite must not call them or otherwise connect to Papirlager

## Independence policy

PrintLab Suite has no runtime connection to the existing PrintLab app or Papirlager. It does not share or call their APIs, databases, authentication, sessions, file storage, or services and does not synchronize with them.

All records stored in Suite are owned and governed by Suite. Records created from approved offline files become independent Suite records and never retain a runtime dependency on a legacy identifier or system.

Allowed legacy reference work is limited to:

- reading legacy source code without editing the legacy application;
- copying useful code or proven behavior into an isolated Suite implementation;
- validating copied calculations and behavior against approved regression baselines;
- improving only the Suite copy where an approved decision requires an improvement; and
- using owner-provided offline exports/files for controlled one-time migration and reconciliation.

Prohibited work includes:

- runtime or direct read/write access from Suite to either legacy application;
- shared databases, accounts, sessions, storage, or services;
- automatic or two-way synchronization;
- making either legacy application dependent on Suite; and
- editing PrintLab or Papirlager through this project.

## Safe migration sequence

1. Inspect source and characterize legacy behavior without modifying the legacy application.
2. Copy only required code/behavior into an isolated Suite module.
3. Validate Suite outputs against approved regression baselines and representative test data.
4. For data migration, obtain an owner-provided offline export/file and import it only into a non-authoritative Suite test copy.
5. Reconcile the independent Suite copy, physical reality, and the offline export without direct legacy-system access.
6. Pilot and cut over only through separate approvals; no connection or synchronization is introduced.
7. Leave the legacy application untouched. Retirement means an approved operational stop in use, not a Suite-driven edit or disconnect.

At the offline-import stage, guide the project owner step by step through obtaining and supplying the file, previewing/mapping it, resolving exceptions, reconciling physical counts, and approving or stopping the import. Do not assume technical database or programming knowledge.

Test imports may be discarded, and an approved opening import may be rerun before real Suite activity begins. After live Suite movements depend on the opening data, corrections are append-only and the original import is never silently rewritten.

