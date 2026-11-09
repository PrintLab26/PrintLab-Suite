# Project Memory

Last updated: 2026-11-09

## Current project phase

Phase 3 — requirements discovery. The visual foundation is approved; production implementation is gated by functional discovery and validation.

## Approved product identity

- Product: **PrintLab Suite**
- Supporting line: **Calculate. Prepare. Produce.**
- Languages: English and Danish
- Device priority: desktop first, with responsive support

## Approved visual direction

PrintLab Brand Kit v1.1 is the visual source of truth. Preserve the approved HTML prototype's operational, production-focused interface direction, including its graphite and cyan brand expression, clear hierarchy, compact density, responsive behaviour, and light/dark treatments.

## Approved access direction

- All users may access all ordinary operational features.
- Routine operational access will not be divided into operator and manager permission tiers.
- A shared/general user identity is acceptable; individual attribution is not required for saved calculations, stock corrections, or configuration changes.
- Ordinary operational use opens without sign-in on company workstations.
- Protected administration requires separate access.
- The project owner can create users and assign their permissions.
- Named users can sign in for both ordinary operational features and permitted protected functions; sign-in remains optional for ordinary operations and required for protected functions.
- Protected permissions are assigned separately for user and permission management, system configuration, technical integrations, and production-formula management.
- Formula editing and formula approval/activation are separate permissions; editing alone cannot make a formula operational.
- One trusted user may initially hold both formula permissions, which remain independently assignable for future two-person control.
- Production-formula changes and technical administration remain protected activities.

## Protected legacy applications

- Existing PrintLab application: do not modify.
- Existing Papirlager application: do not modify.
- Any integration or migration must be separately reviewed, explicit, and reversible.

## Completed

- Greenfield product approach selected.
- Product identity and brand source approved.
- Interactive static HTML prototype established and approved as the visual foundation.
- Repository milestone tagged `design-approved-v0.1` on `main`.
- Local project guidance, discovery queue, change log, and preview script added.
- Reviewed and installed a two-level Codex skills system: reusable user-level skills plus three repository-specific PrintLab review/testing skills.
- Added explicit migration rules requiring imported operational functionality and calculations to preserve verified existing behaviour.

## Provisional

Prototype records, metrics, formulas, calculation outputs, fields, actions, workflows, module names, administrative ownership and configuration permissions, data models, integrations, and technical architecture remain illustrative and unapproved.

## Current task

Maintain the approved local prototype foundation and begin structured requirements discovery without starting production architecture.

## Known blockers

- Exact user population, devices, other finer-grained protected permissions, remaining administration ownership, authentication mechanism, eligible-company-workstation boundaries, and non-user-specific audit requirements are not defined.
- The current PrintLab calculator catalogue and authoritative formulas are not inventoried.
- No calculations have been validated against approved real department examples.
- Papirlager data ownership and workflows are not mapped.
- Inventory, die-library, scanner, dashboard, and integration requirements remain unapproved.

## Last completed action

Confirmed that one trusted user may initially hold both formula permissions while editing and activation remain separate actions and permissions.

## Next recommended action

Continue user and access discovery: confirm the initial user population, work locations/devices, finer-grained protected permissions, remaining administration ownership, authentication mechanism, eligible-company-workstation boundaries, and any non-user-specific audit needs.

## Repository and deployment references

- Local repository: `C:\Users\Printlab\Documents\MD\PrintLab Suite`
- GitHub repository: `https://github.com/PrintLab26/PrintLab-Suite.git`
- Protected review build: `https://printlab-suite-mockup.multimarketi-6480.chatgpt.site`
- Hosting configuration: `.openai/hosting.json`
- Static prototype: `dist/`
- Original brand archive: `brand/source/PrintLab-Brand-Kit-v1.1.zip`
- No production deployment architecture has been selected.
