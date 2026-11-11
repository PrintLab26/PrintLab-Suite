# Current PrintLab Calculator Inventory

Status: initial source inventory; current calculations approved as the behavioural baseline by the project owner; five live Label Calculator cases and five live Flowpack cases approved as initial regression baselines
Inventory date: 2026-11-11

## Source boundary

- Existing application repository: `Madfox88/PrintLab-App`
- Reviewed branch: `main`
- Reviewed commit: `3d4ca9bf7181d08f15926e3b471812799d481cbc` (`Improve mobile calculator layouts`)
- Active navigation source: `src/App.tsx`
- Review method: read-only GitHub source inspection
- Protection: no files, settings, branches, deployments, or production data in the existing PrintLab application were changed.

This inventory describes implemented behaviour found in source code. The project owner is the operational authority and has confirmed that the existing calculations are running correctly and must not be changed. The source implementation is therefore the authoritative behavioural baseline for migration. Each calculator still requires at least five approved real input/output examples as evidence that the migrated implementation preserves that baseline.

## Approved preservation boundary

- Operational authority: project owner
- Existing PrintLab calculations are the authoritative migration baseline.
- Do not change, rewrite, simplify, optimize, or reinterpret formulas, lookup tables, constants, exceptions, units, tolerances, rounding, warnings, or outputs.
- Real department examples are regression evidence for parity, not permission to redesign the calculation.
- If an example and the current application differ, report the mismatch and preserve the current implementation until the project owner explicitly approves a separate correction.

## Active calculator catalogue

| Calculator | Apparent operational purpose | Primary inputs found | Primary outputs found | Key implementation sources | Validation status |
| --- | --- | --- | --- | --- | --- |
| Label Calculator | Determine print clicks, produced labels, and waste for one or more label designs distributed across available lanes. | Product definition, total labels per design, lanes per design. Product data includes maximum lanes, labels per click, and extra clicks. | Total clicks, required and produced labels per lane, waste, total labels, and lane usage. | `src/components/LabelCalculator/LabelCalculator.tsx`, product hooks/configuration, `src/utils.ts` | Operational baseline and five live regression cases approved by the project owner. Includes a special path for product ID `p196x48` that must be preserved. |
| Flowpack Calculator | Determine wrapper print quantity and operator stop reference for candy flowpack work. | Candy kilograms per design and lanes per design, with a maximum of three total lanes. | Clicks to print, total length, adjustment kilograms, calculation kilograms, used lanes, and operator/reference stop distance. | `src/components/FlowpackCalculator/FlowpackCalculator.tsx`, `src/config/flowpackConfig.ts` | Operational baseline and five live regression cases approved by the project owner. The die-cut stop is the final length minus 15 m; the deployed per-row display mismatch is excluded from the approved baseline. Lookup tables, interpolation, adjustments, safety additions, rounding, and the flowpack-specific click-to-meter rule must be preserved. |
| Candy Jar Calculator | Estimate candy weight and wrapper printing for Midi or Maxi jar quantities. | Product type (`midi` or `maxi`) and number of jars. | Approximate candy weight, adjustment weight, total calculation weight, clicks, length, and operator stop reference. | `src/components/CandyJarCalculator/CandyJarCalculator.tsx`, `src/config/jarConfig.ts` | Operational baseline approved by the project owner; parity examples not yet captured. The die-cut stop is the final length minus 15 m. Quantity-specific overrides, fallback formulas, and Midi/Maxi safety factors must be preserved. |
| Corona & UV Calculator | Suggest starting settings and warnings for DC330 Mini UV and corona treatment. | Substrate, coating, speed in metres per minute, and surface condition. | Target UV, minimum UV, gradient, predicted UV, heat-limit state, possible maximum speed, target dyne, corona recommendation, confidence, notes, and warnings. | `src/components/CoronaUvCalculator/CoronaUvCalculator.tsx`, `src/lib/dc330UvCalculator.ts`, `src/lib/dc330CoronaAdvisor.ts` | Operational baseline approved by the project owner; parity examples not yet captured. Safety-sensitive substrate references, modifiers, heat caps, dyne targets, warnings, and machine limits must be preserved. |
| Roll Length Calculator | Estimate material length from roll and core geometry. | Total material thickness, core outer diameter, core wall thickness or direct inner diameter, and roll outer diameter. | Estimated length in metres and core inner diameter used. | `src/components/RollLengthCalculator/RollLengthCalculator.tsx` | Operational baseline approved by the project owner; parity examples not yet captured. The formula, unit conversion, and rounding must be preserved. |
| Die Cut Calculator | Design, validate, save, visualize, and export semi-rotary die specifications and layouts. | Die geometry and layout, gaps, margins, press profile, finisher and cylinder profile, certificate/supplier information, and other simple or advanced settings. | Fit and validation results, label and press utilization, plate and cut positions, repeat limits, warnings/errors, saved die data, visual layout, and export/purchase information. | `src/components/DieCutCalculator/`, `src/features/dieCut/` | Operational baseline approved by the project owner; parity examples not yet captured. Its domain model, calculations, optimization, persistence, tests, and integration contract must be preserved as a bounded module rather than rewritten. |

## Cross-cutting implementation observations

- The application is a React 18 and TypeScript calculator application built with Vite.
- `src/App.tsx` is the verified active navigation source for the six calculators above.
- `ProductManager` is exported as supporting label-product configuration but is not an independent calculator tab.
- Die-cut state is persisted in browser `localStorage` by the parent application; this is current implementation behaviour, not an approved Suite data architecture.
- The repository contains handoff copies under `_handoff_diecut/`; these are not counted as additional active calculators.
- Current source includes tests for at least parts of the DC330 UV and die-cut functionality. Test presence does not replace department validation.

## Label Calculator live characterization baseline

Test date: 2026-11-11  
Tested application: `https://madfox88.github.io/PrintLab-App/`  
Method: real browser interaction with the deployed Label Calculator; no application data, configuration, source, or deployment was changed  
Console evidence: no browser warnings or errors were reported during the invalid-input case  
Approval state: approved by the project owner as the initial Label Calculator regression baseline on 2026-11-11; historical production examples may supplement these cases later

### Case L-01 — standard single design

- Product: `19 x 16 mm` (`max lanes 8`, `240 labels/click`, `15 extra clicks`, type `Standard`)
- Input: Design 1 = `10,000` total labels on `1` lane
- Displayed totals: `10,000` job labels; `56.7` raw clicks including setup; `60` total clicks after rounding up to the next 10
- Displayed lane result: needed `10,000`; labels/click `240.00`; produced `14,400`; waste `4,400`

### Case L-02 — multiple designs and lanes

- Product: `19 x 16 mm`
- Input: Design 1 = `12,000` labels on `2` lanes; Design 2 = `9,000` labels on `3` lanes
- Displayed totals: `21,000` job labels; lane usage `5/8`; `102.5` raw clicks including setup; `110` total clicks
- Design 1, each of two lanes: needed `6,000`; labels/click `48.00`; produced `5,280`; displayed waste `-720`
- Design 2, each of three lanes: needed `3,000`; labels/click `48.00`; produced `5,280`; displayed waste `2,280`
- Preservation note: the negative waste is current displayed behavior. It must be carried into regression evidence and must not be silently corrected during migration.

### Case L-03 — maximum-lane enforcement

- Product: `19 x 16 mm`
- Input: Design 1 = `20,000` labels; requested `99` lanes
- Displayed enforcement: lane usage limited to `8/8` with message `Total lanes have been limited to max 8 for this product.`
- Displayed totals: `98.3` raw clicks including setup; `100` total clicks
- Each of eight lanes: needed `2,500`; labels/click `30.00`; produced `3,000`; waste `500`

### Case L-04 — Penta-Petit special path

- Product: `196 x 48 mm Penta-Petit` (`max lanes 6`, `4 labels/click`, `18 extra clicks`)
- Input: Design 1 = `10,000` labels on `2` lanes
- Displayed totals: `2` lanes; maximum need on any lane `5,000`; extra-label buffer `72`; total clicks `1,268`
- Each lane: needed `5,000`; labels/click `4`; produced `5,072`; waste `72`

### Case L-05 — zero-label validation state

- Product: `196 x 48 mm Penta-Petit`
- Input: Design 1 = `0` labels on `1` lane
- Displayed result: no calculation table; message `Enter total labels and lanes for at least one design to see the calculation.`
- Browser console: no warnings or errors observed

### Regression use

- A migrated Label Calculator must reproduce these displayed values, formatting-relevant rounding, warning text, and special-path behavior before it can be considered behaviorally equivalent.
- These approved regression cases do not authorize formula changes. Historical production examples may be added later without replacing this baseline.
- L-02 is specifically retained as observed evidence even though it displays negative waste.

## Flowpack Calculator live characterization baseline

Test date: 2026-11-11
Tested application: `https://madfox88.github.io/PrintLab-App/`
Method: real browser interaction with the deployed Flowpack Calculator; no application data, configuration, source, or deployment was changed
Console evidence: no browser warnings or errors were reported during the zero-input case
Approval state: approved by the project owner as the initial Flowpack Calculator regression baseline on 2026-11-11, subject to the authoritative die-cut stop meaning in D-030

### Case F-01 — standard single-design lookup

- Input: Design 1 = `10 kg` on `1` lane
- Displayed adjustment: `+2 kg/design`; calculation weight `12 kg`
- Displayed mode: `1 FP pr lane (table kg basis: 4)`
- Observed design row: clicks to print `94`; diecut-stop column `94 m` (known non-authoritative display mismatch)
- Displayed totals: total length `94 m`; authoritative die-cut stop `79 m`; lanes `1/3`; total to print `94`

### Case F-02 — fractional lookup basis and rounding

- Input: Design 1 = `10.5 kg` on `1` lane
- Displayed adjustment: `+2 kg/design`; calculation weight `12.5 kg`
- Displayed mode: `1 FP pr lane (table kg basis: 4.167)`
- Observed design row: clicks to print `98`; diecut-stop column `98 m` (known non-authoritative display mismatch)
- Displayed totals: total length `98 m`; authoritative die-cut stop `83 m`; lanes `1/3`; total to print `98`

### Case F-03 — multiple designs using all lanes

- Input: Design 1 = `8 kg` on `2` lanes; Design 2 = `5 kg` on `1` lane
- Displayed totals: entered `13 kg`; adjustment `4 kg`; calculation weight `17 kg`; lane usage `3/3`
- Displayed mode: `1 FP pr lane (table kg basis: 5.667)`
- Observed design rows: clicks to print `129`; diecut-stop column `129 m` (known non-authoritative display mismatch)
- Displayed totals: total length `129 m`; authoritative die-cut stop `114 m`; total to print `129`

### Case F-04 — maximum-lane enforcement and three-across mode

- Input: Design 1 = `20 kg`; requested `99` lanes
- Displayed enforcement: lane usage limited to `3/3` with message `Total lanes limited to 3 across all designs.`
- Displayed adjustment: `+2 kg/design`; calculation weight `22 kg`
- Displayed mode: `3 ens FP (table kg basis: 22)`
- Observed design row: clicks to print `156`; diecut-stop column `156 m` (known non-authoritative display mismatch)
- Displayed totals: total length `156 m`; authoritative die-cut stop `141 m`; total to print `156`

### Case F-05 — zero-kilogram validation state

- Input: Design 1 = `0 kg` on `1` lane
- Displayed row result: clicks and diecut stop shown as `—`
- Displayed result: `Enter kilos and lanes for at least one design.`
- Browser console: no warnings or errors observed

### Flowpack regression-use notes

- A migrated Flowpack Calculator must reproduce the approved calculation values, adjustment behavior, mode text, table basis, lane-limit message, and rounding before it can be considered behaviorally equivalent.
- The authoritative die-cut stop is the final job length minus `15 m` and means the operator has `15 m` remaining. This indicator exists only in Flowpack and Candy Jar.
- The deployed Flowpack row-level diecut-stop values incorrectly repeat the final length. This observed display mismatch must not be treated as regression behavior; any Flowpack value labelled as die-cut stop must show the authoritative early-warning distance.
- These approved regression cases do not authorize formula changes. Historical production examples may be added later without replacing this baseline.

## Information still required for every calculator

1. Backup subject-matter expert, if one exists; the project owner is the confirmed operational authority
2. Business purpose and when the calculator is used
3. Authoritative input definitions, units, ranges, and defaults
4. Authoritative formulas, lookup tables, exceptions, tolerances, and rounding
5. Meaning and downstream use of every output
6. At least five approved real input/output examples, including boundaries and known exceptions
7. Required saved records, exports, labels, job tickets, or handoffs
8. Known failure modes and operator recovery steps
9. Any features explicitly identified by the project owner as provisional or experimental; otherwise current calculation behaviour is authoritative

## Recommended characterization order

1. Label Calculator
2. Flowpack Calculator
3. Candy Jar Calculator
4. Roll Length Calculator
5. Corona & UV Calculator
6. Die Cut Calculator

This order starts with frequently used bounded calculations, then moves to safety-sensitive advice and the broader die-cut module. The department may change the order based on operational priority.
