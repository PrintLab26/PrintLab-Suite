# Label Calculator migration plan — review only

## Source and approved baseline

- Legacy application: `Madfox88/PrintLab-App`, commit `3d4ca9bf7181d08f15926e3b471812799d481cbc`; the default branch matched that commit when reviewed on 4 December 2026.
- Main implementation: `src/components/LabelCalculator/LabelCalculator.tsx`; related behavior and product data are in `src/utils/helpers.ts`, `src/utils/storage.ts`, `src/utils/index.ts`, `src/types/index.ts`, `src/hooks/useProducts.ts`, `src/config/labelProducts.ts`, and `src/components/ProductManager/ProductManager.tsx`. Review the original styles and dependencies as well when implementing.
- The deployed-app examples L-01–L-05 and their exact expected displays are in `docs/PRINTLAB-CALCULATOR-INVENTORY.md`. D-160 supersedes the legacy calculation for Suite; L-01–L-04 remain historical evidence and L-05 remains applicable.

## Findings to preserve

- D-160 uses fixed output per lane based on maximum lanes, the largest lane requirement, setup clicks and rounding up to tens; split quantities round up per lane. The original L-02 negative waste is historical evidence, not the Suite result.
- The legacy `p196x48` Penta-Petit path and L-04 are historical evidence. D-160's owner-supplied one-lane, six-lane and unequal-lane examples are Suite regressions. L-05 verifies the no-results validation state.
- Preserve product selection and search, lane limits, adding and removing designs, product-switch reset, guidance and the existing product-management workflow, subject to approved Suite integration decisions.
- Custom products are stored in the legacy browser's `printlab_label_products` localStorage and merged with defaults; the product manager supports custom product changes and JSON import/export. Browser storage is isolated by origin, so moving to Suite will not automatically transfer those settings. Do not copy real settings into Git or fake Development.

## Proposed migration sequence

1. Obtain owner approval for the integration scope and the outstanding choices below. Leave the existing app running and unchanged; Suite must not connect to or synchronize with it without a separate approved decision.
2. Create an isolated local Suite module based on the pinned legacy source. Record source commit and files, preserve calculation operations and rounding, and document any necessary adaptation before making it. Fit the approved Suite shell and brand without changing operational behavior; review dependency and style isolation.
3. Before any further authorized formula refactoring, establish automated characterization against the approved behavior. Run the D-160 cases and L-05 through the migrated user workflow and compare values, formatting, warnings and validation. Add synthetic boundary and interaction checks for multiple designs, lane limits, switching products, and custom product management and reload. Investigate every mismatch rather than changing approved expected results.
4. Verify the approved custom-product storage and transfer approach, including reload and failure handling, without exposing operational data. Validate keyboard access, responsive layouts and Suite language behavior while preserving the calculation meanings and outputs.
5. Review the complete local changes, regression results and outstanding risks with the owner. Validate with approved real department examples before calling calculations production-ready. Commit, publish, deploy or use real operational data only with the appropriate separate approval.

## Decisions needed before implementation

- Confirm whether this calculator should be migrated now alongside the outstanding inventory release work and approve its Suite integration scope.
- Choose where Suite custom product settings live, who may manage them, and whether and how existing browser-local settings may be transferred. The current legacy browser data must remain intact.
- Confirm how the legacy product manager and language presentation should fit the Suite's approved interface and access model. Do not infer new permissions or silently change calculations.
- Confirm the fixed-rate interpretation and rounding with additional real department examples, especially presets whose labels-per-click value is not evenly divisible by maximum lanes.

This document is a proposal only. No application, deployment, production environment or legacy data is changed by this review.
