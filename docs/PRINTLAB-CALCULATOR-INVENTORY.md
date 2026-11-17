# Current PrintLab Calculator Inventory

Status: Initial regression baselines approved for all six active production tools
Inventory date: 2026-11-13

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
| Candy Jar Calculator | Estimate candy weight and wrapper printing for Midi or Maxi jar quantities. | Product type (`midi` or `maxi`) and a positive whole-number jar quantity. | Approximate candy weight, adjustment weight, total calculation weight, clicks, length, die-cut stop, and the newly required printed-foil capacity in kilograms. | `src/components/CandyJarCalculator/CandyJarCalculator.tsx`, `src/config/jarConfig.ts` | Complete configured regression baseline approved by the project owner: all 14 overrides, both fallback paths, small-job boundaries, and validation. Fractional acceptance is excluded; Suite requires whole jars. The derived foil-capacity output is required without changing current calculations. |
| Corona & UV Calculator | Suggest starting settings and warnings for DC330 Mini UV and corona treatment. | Substrate, coating, explicit speed from 0–40 metres per minute in 0.5 increments, and surface condition. | Target UV, minimum UV, gradient, predicted UV, heat-limit state, possible maximum speed, target dyne, corona recommendation, confidence, notes, and warnings. | `src/components/CoronaUvCalculator/CoronaUvCalculator.tsx`, `src/lib/dc330UvCalculator.ts`, `src/lib/dc330CoronaAdvisor.ts` | Complete configured matrix approved as the initial regression baseline: 99 substrate/coating/surface combinations at 15 m/min and 132 speed-boundary combinations matched the current source-backed rules. Invalid typed-speed acceptance is excluded under D-037. |
| Roll Length Calculator | Estimate material length from roll and core geometry. | Total material thickness, variable core outer diameter and wall thickness or variable direct inner diameter, and roll outer diameter. | Estimated length in metres and core inner diameter used. | `src/components/RollLengthCalculator/RollLengthCalculator.tsx` | Initial multi-core-size regression baseline approved: six positive formula cases, four validation paths, and reset behavior. Formula, unit conversion, and rounding matched current source with zero mismatches. The raw explanatory-line floating-point artifact is explicitly excluded. |
| Die Cut Designer | Design, validate, save, visualize, and export semi-rotary die specifications and layouts. | Die geometry and layout, gaps, margins, press profile, finisher and cylinder profile, certificate/supplier information, and other simple or advanced settings. | Fit and validation results, label and press utilization, plate and cut positions, repeat limits, warnings/errors, saved die data, visual layout, and export/purchase information. | `src/components/DieCutCalculator/`, `src/features/dieCut/` | Current behavior and representative live workflows at commit `3d4ca9b` are approved as the no-change migration baseline under D-040. The user-facing name is Die Cut Designer under D-039; legacy source identifiers remain unchanged. |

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

## Candy Jar Calculator live characterization baseline

Test date: 2026-11-11
Tested application: `https://madfox88.github.io/PrintLab-App/`
Reviewed source: `src/config/jarConfig.ts` on `Madfox88/PrintLab-App` `main`
Method: real browser interaction with the deployed Candy Jar Calculator plus read-only inspection of its current configuration; no application data, configuration, source, or deployment was changed
Console evidence: no browser warnings or errors were reported during the zero-input case
Approval state: approved by the project owner as the initial Candy Jar Calculator regression baseline on 2026-11-11; C-17 and C-18 remain excluded legacy evidence

### Approved derived output

- The deployed calculator does not currently display how many kilograms the printed foil is sufficient for.
- Required output: `Printed foil enough for: X kg`.
- Calculation: `total clicks × 45 wrappers per click ÷ 190 pieces per kg`.
- Display rounding: one decimal place.
- This output is derived from the existing final click count. It does not change any current calculation input, override, safety factor, click count, length, or die-cut stop.

### Complete configured override matrix

The existing adjustment is `2.0 kg` in every positive case. Total length equals total clicks because one click is one metre.

| Case | Type | Jars | Approx. kg | Calculation kg | Clicks / length m | Die-cut stop m | Foil capacity kg |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| C-01 | Midi | 12 | 2.5 | 4.5 | 41 | 26 | 9.7 |
| C-02 | Midi | 24 | 4.5 | 6.5 | 41 | 26 | 9.7 |
| C-03 | Midi | 48 | 9.0 | 11.0 | 68 | 53 | 16.1 |
| C-04 | Midi | 96 | 18.0 | 20.0 | 121 | 106 | 28.7 |
| C-05 | Midi | 324 | 65.0 | 67.0 | 335 | 320 | 79.3 |
| C-06 | Midi | 648 | 122.0 | 124.0 | 676 | 661 | 160.1 |
| C-07 | Midi | 1,296 | 244.0 | 246.0 | 1,302 | 1,287 | 308.4 |
| C-08 | Maxi | 12 | 5.0 | 7.0 | 41 | 26 | 9.7 |
| C-09 | Maxi | 24 | 10.0 | 12.0 | 68 | 53 | 16.1 |
| C-10 | Maxi | 48 | 20.0 | 22.0 | 121 | 106 | 28.7 |
| C-11 | Maxi | 96 | 40.0 | 42.0 | 223 | 208 | 52.8 |
| C-12 | Maxi | 324 | 122.0 | 124.0 | 676 | 661 | 160.1 |
| C-13 | Maxi | 648 | 260.0 | 262.0 | 1,417 | 1,402 | 335.6 |
| C-14 | Maxi | 1,296 | 517.0 | 519.0 | 8,041 | 8,026 | 1,904.4 |

### Fallback and boundary matrix

| Case | Type | Jars | Purpose | Approx. kg | Calculation kg | Clicks / length m | Die-cut stop m | Foil capacity kg |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| C-15 | Midi | 1 | Small-job boundary | 0.2 | 2.2 | 12 | 0 | 2.8 |
| C-16 | Maxi | 1 | Small-job boundary | 0.4 | 2.4 | 13 | 0 | 3.1 |
| C-17 | Midi | 1.5 | Excluded legacy fractional behavior | 0.3 | 2.3 | 12 | 0 | 2.8 |
| C-18 | Maxi | 1.5 | Excluded legacy fractional behavior | 0.7 | 2.7 | 14 | 0 | 3.3 |
| C-19 | Midi | 500 | Fallback formula | 105.3 | 107.3 | 535 | 520 | 126.7 |
| C-20 | Maxi | 500 | Fallback formula | 223.7 | 225.7 | 1,163 | 1,148 | 275.4 |

### Validation cases

- C-21: `0` jars was verified for both Midi and Maxi. The calculator displays `Enter product type and number of jars to see the calculation.`
- C-22: `-1` Midi jars displays the same validation message.
- Input attributes: number input with `min=1`, no maximum, and no explicit step.
- Fractional behavior: despite the unit being pieces and `min=1`, the deployed calculator accepts `1.5` jars and calculates a result for both Midi and Maxi. The project owner explicitly rejected this legacy behavior; Suite accepts only positive whole-number jar quantities.
- Browser console: no warnings or errors observed.

### Candy Jar regression-use notes

- All 20 positive live cases matched the current source rules for approximate weight, adjustment, calculation weight, clicks, length, and die-cut stop with zero mismatches.
- A migrated Candy Jar Calculator must reproduce all 14 configured overrides, Midi and Maxi fallback formulas, the 2 kg adjustment, safety factors, complete-click rounding, length, validation, and authoritative final-length-minus-15 m die-cut stop.
- It must additionally display the approved printed-foil capacity derived from the unchanged total click count.
- The existing Maxi `1,296` override produces `8,041` clicks and is retained exactly as configured; it must not be normalized or silently changed.
- This matrix is the approved initial Candy Jar regression baseline. C-17 and C-18 document an excluded legacy mismatch and must be rejected by Suite rather than reproduced.

## Roll Length Calculator live characterization baseline

Test date: 2026-11-11
Tested application: `https://madfox88.github.io/PrintLab-App/`
Reviewed source: `src/components/RollLengthCalculator/RollLengthCalculator.tsx` on `Madfox88/PrintLab-App` `main`
Method: real browser interaction with the deployed Roll Length Calculator plus read-only source inspection; no application data, configuration, source, or deployment was changed
Console evidence: no browser warnings or errors were reported
Approval state: approved by the project owner as the initial multi-core-size Roll Length Calculator regression baseline on 2026-11-11

### Formula and rounding boundary

- Inner diameter in wall mode: `Dᵢ cm = core outer diameter cm − 2 × core wall thickness cm`.
- Inner diameter in direct mode: `Dᵢ cm = entered core diameter cm`.
- Unit conversion: outer and inner diameters are multiplied by `10` to convert centimetres to millimetres.
- Length formula: `L mm = π ÷ (4 × t mm) × (Dₒ mm² − Dᵢ mm²)`.
- Output conversion: calculated millimetres are divided by `1,000` to produce metres.
- Display rounding: length to one decimal place; inner diameter to two decimal places.
- A calculated result is valid only when every numeric input is finite and greater than zero, the calculated inner diameter is greater than zero, and roll outer diameter is greater than inner diameter.

### Positive formula matrix

| Case | Core mode | Thickness mm | Core entered cm | Wall cm | Roll outer cm | Inner used cm | Length m |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| R-01 | Outer plus wall | 0.110 | 9.7 | 1.0 | 30.0 | 7.70 | 600.3 |
| R-02 | Direct inner | 0.110 | 9.7 | 1.0 | 30.0 | 9.70 | 575.4 |
| R-03 | Outer plus wall | 0.055 | 9.7 | 1.0 | 50.0 | 7.70 | 3,485.3 |
| R-04 | Direct inner near-core boundary | 0.110 | 9.7 | 1.0 | 9.8 | 9.70 | 1.4 |
| R-05 | Outer plus wall custom geometry | 0.200 | 12.0 | 2.0 | 40.0 | 8.00 | 603.2 |
| R-06 | Direct inner decimal geometry | 0.075 | 7.62 | 1.0 | 25.4 | 7.62 | 614.8 |

All six live results matched the current source formula and display rounding with zero mismatches.

### Validation and reset cases

- R-07: roll outer diameter equal to direct inner diameter (`9.7 cm`) is rejected with `Roll outer diameter must be greater than the inner diameter.`
- R-08: wall geometry producing a non-positive inner diameter (`9.7 cm` outer core and `5 cm` wall) is rejected with `Core inner diameter must be greater than 0.`
- R-09: zero material thickness is rejected with `All numeric inputs must be greater than 0.`
- R-10: blank roll outer diameter is rejected with `Roll outer diameter is required.`
- Reset restores thickness `0.11 mm`, core outer diameter `9.7 cm`, wall thickness `1 cm`, blank roll outer diameter, and wall-derived core mode.
- Invalid cases display `— meters` and no used inner diameter.

### Excluded presentation mismatch

- In wall-derived mode with the defaults, the primary result correctly displays inner diameter `7.7 cm`.
- The explanatory line displays the unrounded JavaScript value `7.699999999999999 cm` for the same diameter.
- This does not affect the length calculation or primary rounded result. The project owner explicitly rejected the raw artifact; Suite must display the same authoritative two-decimal inner-diameter value in the explanatory line.

### Roll Length regression-use notes

- A migrated Roll Length Calculator must preserve both core modes, the exact geometry formula, centimetre-to-millimetre conversion, metre conversion, result rounding, validation messages, and reset defaults.
- The explanatory-line floating-point artifact is excluded behavior under D-035 and must be replaced by the authoritative rounded display value.
- These cases are the approved initial Roll Length regression baseline.

## Corona & UV Calculator live characterization evidence

Test date: 2026-11-11
Tested application: `https://madfox88.github.io/PrintLab-App/`
Reviewed source: `src/components/CoronaUvCalculator/CoronaUvCalculator.tsx`, `src/lib/dc330UvCalculator.ts`, and `src/lib/dc330CoronaAdvisor.ts` on `Madfox88/PrintLab-App` `main`
Method: real browser interaction with the deployed Corona & UV Calculator plus read-only source inspection; no application data, configuration, source, or deployment was changed
Console evidence: no browser warnings or errors were reported
Approval state: approved by the project owner as the initial Corona & UV Calculator regression baseline on 2026-11-11

### Configured inputs and matrix coverage

- Substrates: CA PP UCO White, CA PP UCO Clear, PP Silver FTC 50, PP BlueGray, Forest PE White FTC 85, Forest PE Clear FTC 85, SYN-BOPP White 20, SYN-BOPP Metallic 20, SYN-BOPP Clear 20, SYN-BOPP Mat Peach 20, and SYN-BOPP Mat 20.
- Coatings: UV Varnish – Standard Gloss, UV Laminating Adhesive – Standard, and UV Laminating Adhesive – Heavy / Premium.
- Surface conditions: Fresh/clean, Aged/unknown, and Contamination risk.
- Speed input attributes: minimum `0`, maximum `40`, and step `0.5` m/min.
- All `11 × 3 × 3 = 99` substrate/coating/surface combinations were exercised at `15 m/min`. Target UV, minimum UV, gradient, predicted UV, heat-limit state, optional recommended maximum speed, warnings, target dyne, corona recommendation, confidence, notes, and surface warnings matched the current source-backed rules with zero mismatches.
- All `11 × 3 × 4 = 132` substrate/coating combinations at speeds `0`, `0.5`, `15`, and `40 m/min` were exercised with Aged/unknown surface condition. Target UV values matched the source rule with zero mismatches; gradient, predicted UV, and stopped-web outputs remained within the configured rules with zero failures.

### Source-backed behavior captured

- Substrate UV references are `2400–3200 W`; coating modifiers are `+300 W` for standard gloss varnish, `+700 W` for standard laminating adhesive, and `+900 W` for heavy/premium laminating adhesive.
- Target UV scales with speed relative to `20 m/min` and is displayed rounded upward to the next `100 W`.
- Recommended gradient is rounded upward to a `50`-unit step and constrained by the configured thermal cap. Predicted UV has a `1000 W` minimum and `3000 W` maximum.
- Thin SYN-BOPP 20 laminating paths use the restrictive heat cap and may produce a heat-limited state, a recommended maximum speed, and curl-risk guidance.
- At explicit speed `0`, Target UV is `N/A`, minimum UV is `1000 W`, gradient is `50`, predicted UV is `1000 W`, heat-limited is `No`, and the calculator displays `Web not moving (speed = 0).`
- Corona target dyne is derived from the PP or PE substrate profile, coating, surface risk, and configured high-risk material flag, then constrained to the configured range.
- Fresh/clean normal-risk varnish can report corona not recommended with high confidence. Lamination, aged/unknown, contamination-risk, or configured high-risk material paths recommend corona with medium confidence and the applicable verification warnings.

### Representative exact cases

| Case | Substrate | Coating | Speed | Surface | Target UV | Min UV | Gradient | Predicted UV | Heat limited | Max speed | Target dyne | Corona | Confidence |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | --- | --- |
| U-01 | CA PP UCO White | Standard gloss varnish | 15 | Aged/unknown | 2200 W | 1000 W | 150 | 2300 W | No | — | 42 | Yes | medium |
| U-02 | CA PP UCO White | Standard gloss varnish | 15 | Fresh/clean | 2200 W | 1000 W | 150 | 2300 W | No | — | 41 | No | high |
| U-03 | SYN-BOPP Clear 20 | Standard laminating adhesive | 15 | Fresh/clean | 2400 W | 1000 W | 50 | 1000 W | Yes | 4.5 m/min | 42 | Yes | medium |
| U-04 | Forest PE White FTC 85 | Standard gloss varnish | 40 | Fresh/clean | 7000 W | 1000 W | 200 | 3000 W | No | — | 43 | No | high |
| U-05 | SYN-BOPP Metallic 20 | Standard gloss varnish | 15 | Contamination risk | 2500 W | 1000 W | 200 | 3000 W | No | — | 44 | Yes | medium |
| U-06 | CA PP UCO White | Standard gloss varnish | 0 | Aged/unknown | N/A | 1000 W | 50 | 1000 W | No | — | 42 | Yes | medium |

U-03 displayed both the heat-limited and curl-risk warnings. U-04 displayed the configured power-cap warnings. U-05 displayed the high-risk-surface and aged/handled-material warnings.

### Approved speed-input validation

- The rendered input declares `min=0`, `max=40`, and `step=0.5`, but the deployed calculator still calculates when a typed value is negative, above `40`, or not aligned to the `0.5` step.
- A blank speed is silently interpreted as the explicit stopped-web value `0` rather than reported as a missing required input.
- Under D-037, Suite requires an explicit speed from `0` through `40` in `0.5 m/min` increments. Explicit `0` is valid as the stopped-web case. Blank, negative, above-maximum, non-numeric, and off-step values must not produce calculation results.
- This is a validation correction only; every valid-input UV and corona result remains unchanged.

### Corona & UV regression-use notes

- Migration must preserve the complete configured substrate references, coating modifiers, thermal caps, speed scaling, rounding, UV limits, recommended-speed behavior, dyne rules, corona recommendations, confidence levels, notes, and warnings.
- This evidence does not authorize changing any UV or corona calculation.
- This is the approved initial Corona & UV regression baseline under D-038; speed-input validation is approved separately under D-037.

## Die Cut Designer live characterization evidence

Test date: 2026-11-13
Tested application: `https://madfox88.github.io/PrintLab-App/`
Reviewed source: `Madfox88/PrintLab-App` commit `3d4ca9bf7181d08f15926e3b471812799d481cbc`
Primary sources: `src/features/dieCut/app/DigitalDieDesigner.tsx`, `src/features/dieCut/src/domain/`, `src/features/dieCut/src/data/`, `src/features/dieCut/src/integration/die-cut-tab-contract.ts`, and `src/components/DieCutCalculator/`
Method: read-only source inspection plus real browser workflows using synthetic/default data; no source, deployment, production data, or external system was changed
Console evidence: no browser warnings or errors were reported
Approval state: approved as the authoritative no-change migration baseline under D-040

### Module and data boundaries

- The module contains four user workflows: calculator/designer, reusable die library, machine profiles, and purchase specification.
- The integration contract accepts optional initial state, die, press profiles, and finisher profiles and emits active die, layout calculation, purchase specification, supplier-copy text, dirty state, blocking state, saves, and JSON/CSV export payloads.
- Browser persistence uses schema-versioned local storage under `digital-die-designer-v1`. Invalid saved data enters a recovery screen and is not overwritten automatically.
- The library supports search, load, duplicate, archive/restore, JSON import/export, and permanent deletion while preventing deletion of the final remaining die.
- The current seed contains one verified HP Indigo WS6600 press profile, one GM DC330 Mini finisher profile, one certified 200Z/635 mm cylinder profile, and one sample die.

### Authoritative configured constraints

- Press printable width: `317 mm`; maximum print repeat: `980 mm`.
- Certified cylinder: `200Z`, `635.0 mm` circumference.
- Semi-rotary recommended plate-repeat range: `190.5–520.7 mm`.
- Machine software maximum: `558.8 mm`; this is not the normal recommended maximum.
- Reserved semi-rotary motion zone: `114.3 mm` (`635.0 − 520.7`).
- Cutting plate margin: fixed `10.0 mm` outside the occupied cut layout on the left, right, leading, and trailing sides.
- Required plate width is occupied width plus `20 mm`; required plate length is occupied label length plus `20 mm`. The fixed margin is not editable in the designer.

### Calculation rules captured

- Effective label width/length swap when orientation is `90°`.
- Occupied width = `labels across × effective width + (labels across − 1) × across gap`.
- Occupied label length = `labels around × effective length + (labels around − 1) × around gap`.
- Calculated plate repeat = leading cut spacing + occupied label length + trailing cut spacing.
- When configured, registration-mark pitch replaces calculated plate repeat for machine-limit validation, but cut geometry may not extend beyond that pitch.
- Layout counts are normalized to positive whole numbers by integer truncation; dimensions must be positive; gaps and cut-position spacing must be zero or greater.
- Circle diameter is coupled across and around, and its radius is half the diameter. Rounded-rectangle radius may not exceed half the shortest label dimension.
- Validation separately covers printable width, press repeat, recommended cylinder range, physical web allowance, selected cylinder, supported cutting mode, and fixed plate margin.
- Geometry status is `invalid` when errors exist, `requiresVerification` when configured verification warnings remain, and otherwise `valid`.

### Representative live cases

| Case | Mode and geometry | Expected/observed result |
| --- | --- | --- |
| DD-01 | Simple; seed `48 × 196 mm`, rounded rectangle, `6 × 1`, gaps `4 / 0 mm` | Valid; occupied width `308.0 mm`, width remaining `9.0 mm`, repeat `196.0 mm`, `6` labels/repeat, width use `97.16%`, required plate `328 × 216 mm`, fixed 10 mm margin. |
| DD-02 | Advanced; same seed with verification states unknown | Geometry calculable; status `requiresVerification`; cut-position and physical-web warnings shown; five required purchase checks incomplete; purchase output is a machine-verification draft. |
| DD-03 | Advanced; DD-02 plus confirmed cut spacing, registration and sensor requirements, physical web `333 mm` with `5 mm` left/right allowances, and `approved-dieline.pdf` reference | All required checks complete; purchase specification becomes `READY FOR HUMAN REVIEW` and copy/CSV/JSON/print actions are enabled. |
| DD-04 | Simple; seed changed to `7 × 1` | Invalid; occupied width `360.0 mm`, width remaining `−43.0 mm`, side offset `−21.5 mm`, width use `113.56%`; printable-width and negative-offset errors; all purchase export/print actions disabled. |
| DD-05 | Simple; seed length changed to `100 mm` | Invalid; repeat `100.0 mm`, below the `190.5 mm` recommended minimum; displayed maximum around count `5`. |
| DD-06 | Simple; seed changed to `6 × 3` | Invalid; repeat `588.0 mm`, `18` labels/repeat, above the `520.7 mm` recommended maximum. |
| DD-07 | Simple; `48 × 196 mm` rotated, `1 × 6`, gaps `4 / 4 mm` | Valid; occupied width `196.0 mm`, repeat `308.0 mm`, width remaining `121.0 mm`, side clearance `60.5 mm`, `6` labels/repeat, width use `61.83%`. |
| DD-08 | Simple; circle diameter `60 mm`, `5 × 3`, gaps `4 / 5.25 mm` | Valid exactly at the `190.5 mm` minimum; occupied width `316.0 mm`, side clearance `0.5 mm`, `15` labels/repeat; purchase output reports diameter `60.0 mm`, machine-direction gap `5.3 mm`, and radius `30.0 mm`. |

### Purchase specification and human-review boundary

- `invalid` geometry blocks copy, CSV, JSON, print, and the header print-summary action.
- Valid geometry with incomplete machine or supplier checks may be exported only as a visibly labelled draft.
- A fully checked specification is labelled `READY FOR HUMAN REVIEW`; the application states that a person reviews and sends it manually. It does not send an order automatically.
- Advanced mode requires the configured machine, cylinder, cut-spacing, registration, sensor, physical-web, material, and dieline checks. Tolerance, supplier-note, and operator-review requirements are configurable in the machine profile.

### Library, persistence, and phone workflow

- New-from-current created a distinct copy; archive hid it from the default list; Show archived exposed it with a Restore action; restore returned it to the active list.
- Save changes reported `Die saved on this device`; both dies remained after page reload.
- At a `390 × 844` phone viewport, calculator/designer, library, machines, and purchase-spec navigation remained available, controls remained accessible, and document width equalled viewport width (`390 px`) with no horizontal overflow.

### Preserved observed behavior

1. **Simple-mode purchase readiness:** Simple mode internally marks advanced verification states as not required and disables the finisher's configured purchase-review requirements. The unchanged seed therefore becomes `READY FOR HUMAN REVIEW` in Simple mode even though Advanced mode reports five incomplete required checks. Geometry values are identical; only purchase readiness changes. This current behavior is approved for preservation.
2. **Invalid-specification reason text:** DD-04 correctly blocks every export, while the banner displays `Exports are disabled until the geometry is valid. .` and disabled-control help ends after `Resolve blocking geometry issues:`. Calculation errors are not included in the policy's displayed reason list. This current behavior is approved for preservation.
3. **Fractional layout counts:** Entering `2.9` labels across is silently truncated to `2` on commit and calculations proceed. The source intentionally applies integer truncation. This current behavior is approved for preservation.

### Regression-use notes

- The fixed 10 mm all-around cutting-plate margin is already enforced by calculation, import normalization, machine profiles, purchase checks, and the visualizer; it must remain fixed.
- Geometry validity, purchase readiness, and manual human approval are separate states and must remain distinguishable.
- No formula, machine limit, saved-data rule, purchase rule, source file, or deployment was changed during characterization.
- The full characterized current behavior, including the three observations above, is the approved initial Die Cut Designer regression baseline under D-040.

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
6. Die Cut Designer

This order starts with frequently used bounded calculations, then moves to safety-sensitive advice and the broader die-cut module. The department may change the order based on operational priority.
