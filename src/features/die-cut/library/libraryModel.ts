import { FIXED_CUTTING_PLATE_MARGIN_MM, parseLocalizedNumber, type DieSpecification, type FinisherProfile, type PressProfile, type SavedState } from "../../../domain/die-cut/engine";
import type { ActiveProfile, DieRecord } from "../infrastructure/supabaseDieAdapter";

// Pure helpers for the Die Library screens (slice 3). No calculation logic
// lives here: the designer and the pinned legacy engine own all calculations.

export function pressProfiles(profiles: readonly ActiveProfile[]): PressProfile[] {
  return profiles.filter((profile) => profile.kind === "press").map((profile) => profile.payload as PressProfile);
}

export function finisherProfiles(profiles: readonly ActiveProfile[]): FinisherProfile[] {
  return profiles.filter((profile) => profile.kind === "finisher").map((profile) => profile.payload as FinisherProfile);
}

export function activeVersionId(profiles: readonly ActiveProfile[], profileId: string): string | undefined {
  return profiles.find((profile) => profile.profileId === profileId)?.versionId;
}

/**
 * Designer state for one library record. The designer works against the
 * currently active machine-profile versions; saving pins the record to them
 * (D-185). When the record was saved against an older version the page says so
 * before the user saves.
 */
export function designerBaseForRecord(record: DieRecord, profiles: readonly ActiveProfile[]): SavedState {
  return {
    schemaVersion: 1,
    pressProfiles: pressProfiles(profiles),
    finisherProfiles: finisherProfiles(profiles),
    dieSpecifications: [structuredClone(record.design)],
    activeDieId: record.design.id,
  };
}

export interface NewDieInput {
  id: string;
  name: string;
  press: PressProfile;
  finisher: FinisherProfile;
  shape: DieSpecification["label"]["shape"];
  widthMm: number;
  lengthMm: number;
  cornerRadiusMm: number;
  labelsAcross: number;
  labelsAround: number;
  gapAcrossMm: number;
  gapAroundMm: number;
  now: string;
}

/**
 * A new die built only from what the user entered (the owner creates records
 * from scratch; nothing is copied from the legacy sample or Papirlager). Every
 * verification starts as "unknown" and the certificate is empty apart from the
 * required perforation flag. The cutting plate margin is the fixed legacy value.
 */
export function newDieDesign(input: NewDieInput): DieSpecification {
  const cylinder = input.finisher.cylinders.find((item) => item.certified) ?? input.finisher.cylinders[0];
  const design: DieSpecification = {
    id: input.id,
    name: input.name.trim(),
    pressProfileId: input.press.id,
    finisherProfileId: input.finisher.id,
    dieCutMode: "semiRotary",
    label: {
      shape: input.shape,
      widthMm: input.widthMm,
      lengthMm: input.shape === "circle" ? input.widthMm : input.lengthMm,
      cornerRadiusMm: input.shape === "roundedRectangle" ? input.cornerRadiusMm : input.shape === "circle" ? input.widthMm / 2 : 0,
      rotationDegrees: 0,
    },
    layout: { labelsAcross: input.labelsAcross, labelsAround: input.labelsAround, gapAcrossMm: input.gapAcrossMm, gapAroundMm: input.gapAroundMm, autoCenter: true, staggered: false },
    cuttingMarginMm: FIXED_CUTTING_PLATE_MARGIN_MM,
    cuttingMarginMode: "outsideLayout",
    cuttingMarginConfirmed: true,
    leadingPlateMarginMm: 0,
    trailingPlateMarginMm: 0,
    plateMarginsVerification: "unknown",
    physicalWebVerification: "unknown",
    registrationRequirementsVerification: "unknown",
    sensorRequirementsVerification: "unknown",
    tolerancesVerification: "unknown",
    operatorReviewVerification: "unknown",
    distortionFactor: 1,
    distortionAxis: "none",
    distortionResponsibility: "notRequired",
    certificate: { perforation: false },
    archived: false,
    createdAt: input.now,
    updatedAt: input.now,
  };
  if (cylinder) design.cylinderProfileId = cylinder.id;
  return design;
}

/**
 * Designer state for a die that does not exist yet (D-205): the published
 * machine profiles and one design. Nothing is stored until the die is created.
 */
export function designerBaseForNewDie(profiles: readonly ActiveProfile[], design: DieSpecification): SavedState {
  return {
    schemaVersion: 1,
    pressProfiles: pressProfiles(profiles),
    finisherProfiles: finisherProfiles(profiles),
    dieSpecifications: [structuredClone(design)],
    activeDieId: design.id,
  };
}

/**
 * The empty starting plate for design-first creation (D-205): no name and no
 * label size, one label across and around, no gaps. The user enters every
 * dimension; nothing is taken from the legacy sample die.
 */
export function startingDieDesign(id: string, press: PressProfile, finisher: FinisherProfile, now: string): DieSpecification {
  return newDieDesign({ id, name: "", press, finisher, shape: "rectangle", widthMm: 0, lengthMm: 0, cornerRadiusMm: 0,
    labelsAcross: 1, labelsAround: 1, gapAcrossMm: 0, gapAroundMm: 0, now });
}

/** Architecture §4 / D-180: low stock is derived as usable quantity ≤ threshold. */
export function isLowStock(record: Pick<DieRecord, "usableQuantity" | "lowStockThreshold" | "archived">): boolean {
  return !record.archived && record.usableQuantity <= record.lowStockThreshold;
}

export function matchesSearch(record: Pick<DieRecord, "name" | "winkNumber">, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("da-DK");
  if (!needle) return true;
  return record.name.toLocaleLowerCase("da-DK").includes(needle) || record.winkNumber.toLocaleLowerCase("da-DK").includes(needle);
}

/** Parses a whole number ≥ 0 typed by the user; null when it is not one. */
export function parseCount(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed <= 2_147_483_647 ? parsed : null;
}

/**
 * Parses a measurement typed with a comma or point decimal, using the legacy
 * parseLocalizedNumber; null unless the whole entry is a finite number.
 */
export function parseMeasure(value: string): number | null {
  if (!/^\s*-?\d+(?:[.,]\d+)?\s*$/.test(value)) return null;
  const parsed = parseLocalizedNumber(value);
  return Number.isFinite(parsed) ? parsed : null;
}
