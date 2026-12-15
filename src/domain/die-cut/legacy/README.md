# Pinned legacy Die Cut Designer engine — do not edit

Byte-for-byte copy of `Madfox88/PrintLab-App` commit `3d4ca9bf7181d08f15926e3b471812799d481cbc`, the approved D-040 migration baseline:

- `src/**` ← `src/features/dieCut/src/**` (domain, data, die-cut-engine, integration)
- `tests/*.test.ts` ← `_handoff_diecut/handoff/die-cut-handoff-20260807-131016/full/tests/` (`calculations`, `purchase`, `repository`; Node `node:test`)

Rules:

- **Never edit these files.** Formula, rule, limit, normalization or behavior changes need a separate owner-approved decision. `../legacyChecksum.test.ts` fails on any change.
- The folder keeps the legacy compiler settings in `tsconfig.legacy-die.json` (strict, `.ts` import extensions, no `noUncheckedIndexedAccess`). It is excluded from Suite's stricter app type-check and lint profile. Suite code that imports these modules is still checked under Suite's settings.
- The legacy tests run unchanged with `npm run test:die-legacy` (part of `npm test`).
- `src/data/repository.ts` contains the legacy browser `localStorage` functions. Suite must not call them for shared data; only its pure normalization functions are intended for reuse (DIE-INTEGRATION-ARCHITECTURE §2).
- Suite-side parity tests for DD-01–DD-08 are in `../legacyParity.test.ts`.
