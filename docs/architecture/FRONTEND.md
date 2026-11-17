# Frontend architecture map

Status: Slice 1 local foundation

## Runtime boundary

The frontend is a React/TypeScript/Vite client-side application. It produces portable static files in `build/`; the protected approved prototype remains unchanged in `dist/`. Hash-based routing keeps the static output portable without requiring provider-specific rewrite rules.

Slice 1 has no backend, provider, legacy-application, production-data, service-worker, or IndexedDB connection. Those boundaries are introduced only in their approved implementation slices.

## Source map

- `src/app`: bootstrap, providers, routing, shell, and global brand styles.
- `src/domain`: framework-independent approved types, units, invariants, and rules. Empty of production rules in Slice 1.
- `src/features`: feature-owned UI and application orchestration. Only the non-operational `foundation` screen exists in Slice 1.
- `src/shared`: narrow domain-neutral components, typed i18n, theme state, and test setup.
- `public/brand` and `public/fonts`: unchanged runtime assets copied from the approved Brand Kit v1.1 prototype assets.
- `build`: generated production static output; never edit it by hand or confuse it with the protected `dist` prototype.

## Dependency direction

`app` composes features and shared providers. Features may use domain contracts and shared interfaces. Domain code must not import React, feature, provider, or presentation code. Shared code must not own feature-specific business behavior. A feature must not import another feature's internal files.

## Naming and units

Use descriptive domain names and include units where ambiguity is possible: `widthMm`, `rollLengthM`, and `containerWeightKg`. Production behavior, permissions, data ownership, validation, and error handling must cite the approved decision that governs them.

## Governing decisions

- D-095: organization, explanation, tests, and developer handoff.
- D-098: no unfinished modules, fake production data, or legacy handoffs.
- D-102: one responsive browser application.
- D-104: React, TypeScript, Vite, portable static output.
- D-125: plan-led implementation and approval for material deviations.
