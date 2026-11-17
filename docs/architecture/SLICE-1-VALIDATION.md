# Slice 1 validation evidence

Date: 2026-11-17

Scope: local frontend foundation only. No Supabase, Brevo, Vercel, GitHub Pages, company hosting, DNS, legacy application, or production-data connection was made.

## Automated checks

- `npm run lint`: passed with zero warnings.
- `npm test`: passed, one file and four tests.
- `npm run build`: passed with TypeScript project build and Vite 8.3.8 production output in `build/`.
- `npm install` audit: zero reported vulnerabilities after dependency installation.

The toolchain uses TypeScript 6.0.3 because the current `typescript-eslint` 8.73.0 peer range excludes TypeScript 7. jsdom is pinned to 29.1.1 because jsdom 30/31 require Node 24.15 or newer while the validated workstation uses Node 24.13.0. Peer checks were not bypassed.

## Real browser checks

Local URL: `http://127.0.0.1:5173/`

Desktop viewport: `1019 × 883`

- Graphite sidebar, Brand Kit logo, cyan active navigation, compact working surface, and Public Sans rendered.
- Only the Home foundation route was visible; no unfinished inventory, calculator, die, scanner, order, dashboard, or legacy route appeared.
- English-to-Danish switching updated the document language and visible typed catalogue.
- Light-to-dark switching updated the theme and accessible control label.
- Console contained no warnings or errors.

Phone viewport: `390 × 844`

- Desktop sidebar was hidden and the mobile bottom navigation was visible.
- Layout had no horizontal overflow.
- Danish/dark preference persisted after reload.
- The first keyboard focus target was the visible-on-focus skip link; activating it focused `main-content` without changing the hash route.
- Console contained no warnings or errors.

## Issues found and corrected during validation

- Added Vite CSS declarations required by strict TypeScript 6 side-effect import checking.
- Split provider hooks from component-only provider files to satisfy the strict React refresh lint boundary.
- Named the desktop navigation explicitly for assistive technology.
- Made unit-test cleanup deterministic.
- Prevented the skip link from competing with hash routing while preserving its focus target.
- Increased dark-theme cyan text contrast using the approved Brand Cyan token.

## Limitations

This evidence verifies only the Slice 1 shell and toolchain. It does not validate any operational inventory workflow, authentication/permission behavior, offline queue, provider adapter, database rule, email, QR workflow, backup, deployment, or production data.
