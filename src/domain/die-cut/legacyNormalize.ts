import type { DieSpecification, FinisherProfile, PressProfile, SavedState } from "./engine";

// D-188: the browser validates a design with the unchanged legacy normalizer
// before a shared save. The normalizer is private to the pinned repository.ts;
// its public importState() runs it. The module is loaded through import.meta.glob
// so the pinned file is bundled but not re-type-checked under Suite's stricter
// compiler settings (it is checked by tsconfig.legacy-die.json instead).
type ImportState = (raw: string, current: SavedState) => SavedState;
const modules = import.meta.glob<ImportState>("./legacy/src/data/repository.ts", { import: "importState", eager: true });
const importState = Object.values(modules)[0];

export type LegacyValidation = { ok: true; design: DieSpecification } | { ok: false; message: string };

/** Runs the legacy normalizer on one design; returns the normalized design or the legacy error message. */
export function validateDesignWithLegacy(design: DieSpecification, press: PressProfile, finisher: FinisherProfile): LegacyValidation {
  if (!importState) return { ok: false, message: "The legacy validation module is unavailable." };
  const current: SavedState = { schemaVersion: 1, pressProfiles: [press], finisherProfiles: [finisher], dieSpecifications: [design], activeDieId: design.id };
  try {
    const raw = JSON.stringify({ schemaVersion: 1, pressProfiles: [press], finisherProfiles: [finisher], dieSpecifications: [design], activeDieId: design.id });
    const normalized = importState(raw, current).dieSpecifications[0];
    if (!normalized) return { ok: false, message: "The design could not be validated." };
    // JSON round trip drops undefined fields the normalizer sets, matching what is stored.
    return { ok: true, design: JSON.parse(JSON.stringify(normalized)) as DieSpecification };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The design failed validation." };
  }
}
