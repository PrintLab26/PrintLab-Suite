// Suite-owned facade over the pinned legacy Die Cut Designer engine (D-040, D-182).
// Suite code imports the engine only through this file, so the pinned copy in
// ./legacy stays untouched and the surface Suite depends on stays explicit.
export {
  calculateLayout,
  calculateSemiRotaryLimits,
  FIXED_CUTTING_PLATE_MARGIN_MM,
} from "./legacy/src/domain/calculations.ts";
export { formatMm, parseLocalizedNumber } from "./legacy/src/domain/units.ts";
export {
  exportPurchaseCsv,
  formatDanishPurchaseText,
  formatPurchaseText,
  generatePurchaseSpecification,
  getPurchaseExportPolicy,
  purchaseCertificateFields,
} from "./legacy/src/domain/purchase.ts";
export type { PurchaseExportPolicy } from "./legacy/src/domain/purchase.ts";
export { cloneSeed } from "./legacy/src/data/seed.ts";
import type {
  DiePurchaseSpecification,
  DieSpecification,
  FinisherProfile,
  LayoutCalculation,
  PressProfile,
  SavedState,
} from "./legacy/src/domain/models.ts";
export type {
  CylinderProfile,
  DiePurchaseSpecification,
  DieSpecification,
  FinisherProfile,
  LayoutCalculation,
  PressProfile,
  SavedState,
  VerificationState,
} from "./legacy/src/domain/models.ts";

// The adapter contract below mirrors legacy src/integration/die-cut-tab-contract.ts
// field for field. It is restated rather than re-exported because the legacy file
// imports the engine barrel, which would pull the localStorage repository (not
// used by Suite, and not written for Suite's stricter compiler settings) into the
// app build.
export interface DieCutTabInput {
  initialState?: SavedState;
  initialDie?: DieSpecification;
  pressProfiles?: PressProfile[];
  finisherProfiles?: FinisherProfile[];
}

export interface DieCutTabOutput {
  activeDie: DieSpecification;
  calculation: LayoutCalculation;
  purchaseSpecification: DiePurchaseSpecification;
  plainTextSupplierCopy: string;
  dirty: boolean;
  blocked: boolean;
}

export interface DieCutTabExports {
  state: SavedState;
  purchaseJson: string;
  purchaseCsv: string;
}

export interface DieCutTabCallbacks {
  onChange?: (output: DieCutTabOutput) => void;
  onSave?: (state: SavedState) => void;
  onExport?: (payload: DieCutTabExports) => void;
}
