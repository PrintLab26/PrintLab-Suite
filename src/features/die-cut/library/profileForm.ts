import { FIXED_CUTTING_PLATE_MARGIN_MM, type CylinderProfile, type FinisherProfile, type PressProfile } from "../../../domain/die-cut/engine";
import type { ActiveProfile } from "../infrastructure/supabaseDieAdapter";
import { parseCount, parseMeasure } from "./libraryModel";

// Form model for manual machine-profile entry (D-185). Payloads use the legacy
// PressProfile / FinisherProfile shapes so the pinned engine reads them unchanged.
export const reviewKeys = ["physicalWebCheckRequiredForOrdering", "registrationMarkCheckRequiredForReview", "sensorCheckRequiredForReview", "tolerancesCheckRequiredForReview",
  "dielineReferenceRequiredForReview", "supplierNotesRequiredForReview", "operatorReviewRequiredForReview"] as const;
export type ReviewKey = typeof reviewKeys[number];

export interface CylinderForm { id: string; name: string; teeth: string; certifiedCircumferenceMm: string; recommendedMinPlateLengthMm: string; recommendedMaxPlateLengthMm: string;
  machineSoftwareMaxPlateLengthMm: string; certified: boolean; source: string; notes: string }
export interface ProfileForm {
  profileId: string; kind: "press" | "finisher"; expectedVersionNo: number | null;
  name: string; manufacturer: string; model: string; notes: string; reason: string;
  maxPrintableWidthMm: string; maxPrintRepeatMm: string; locallyVerified: boolean;
  maxWebWidthMm: string; minWebWidthMm: string; maxSemiRotaryRepeatMm: string; review: Record<ReviewKey, boolean>; cylinders: CylinderForm[];
}

const num = (value: number | undefined) => value === undefined ? "" : String(value);
// Legacy normalizer defaults for the review flags (repository.ts normalizeFinishers).
const defaultReview: Record<ReviewKey, boolean> = { physicalWebCheckRequiredForOrdering: true, registrationMarkCheckRequiredForReview: true, sensorCheckRequiredForReview: true,
  tolerancesCheckRequiredForReview: false, dielineReferenceRequiredForReview: true, supplierNotesRequiredForReview: false, operatorReviewRequiredForReview: false };

export function blankCylinder(): CylinderForm {
  return { id: crypto.randomUUID(), name: "", teeth: "", certifiedCircumferenceMm: "", recommendedMinPlateLengthMm: "", recommendedMaxPlateLengthMm: "", machineSoftwareMaxPlateLengthMm: "", certified: false, source: "", notes: "" };
}

export function blankForm(kind: "press" | "finisher"): ProfileForm {
  return { profileId: crypto.randomUUID(), kind, expectedVersionNo: null, name: "", manufacturer: "", model: "", notes: "", reason: "", maxPrintableWidthMm: "", maxPrintRepeatMm: "",
    locallyVerified: false, maxWebWidthMm: "", minWebWidthMm: "", maxSemiRotaryRepeatMm: "", review: { ...defaultReview }, cylinders: kind === "finisher" ? [blankCylinder()] : [] };
}

export function formFromProfile(profile: ActiveProfile): ProfileForm {
  const form = blankForm(profile.kind);
  const base = { ...form, profileId: profile.profileId, expectedVersionNo: profile.versionNo, name: profile.payload.name, manufacturer: profile.payload.manufacturer,
    model: profile.payload.model, notes: profile.payload.notes ?? "" };
  if (profile.kind === "press") {
    const press = profile.payload as PressProfile;
    return { ...base, maxPrintableWidthMm: num(press.maxPrintableWidthMm), maxPrintRepeatMm: num(press.maxPrintRepeatMm), locallyVerified: press.locallyVerified };
  }
  const finisher = profile.payload as FinisherProfile;
  return { ...base, maxWebWidthMm: num(finisher.maxWebWidthMm), minWebWidthMm: num(finisher.minWebWidthMm), maxSemiRotaryRepeatMm: num(finisher.maxSemiRotaryRepeatMm),
    review: Object.fromEntries(reviewKeys.map((key) => [key, finisher[key]])) as Record<ReviewKey, boolean>,
    cylinders: finisher.cylinders.map((cylinder) => ({ id: cylinder.id, name: cylinder.name, teeth: num(cylinder.teeth), certifiedCircumferenceMm: num(cylinder.certifiedCircumferenceMm),
      recommendedMinPlateLengthMm: num(cylinder.recommendedMinPlateLengthMm), recommendedMaxPlateLengthMm: num(cylinder.recommendedMaxPlateLengthMm),
      machineSoftwareMaxPlateLengthMm: num(cylinder.machineSoftwareMaxPlateLengthMm), certified: cylinder.certified, source: cylinder.source ?? "", notes: cylinder.notes ?? "" })) };
}

const positive = (value: string) => { const parsed = parseMeasure(value); return parsed !== null && parsed > 0 ? parsed : null; };
const optionalText = (value: string) => value.trim() ? value.trim() : undefined;

/** Builds the stored payload in the legacy profile shape; null when a value is invalid. */
export function payloadFromForm(form: ProfileForm): PressProfile | FinisherProfile | null {
  const name = form.name.trim(); const manufacturer = form.manufacturer.trim(); const model = form.model.trim();
  if (!name || !manufacturer || !model) return null;
  const common = { id: form.profileId, name, manufacturer, model, ...(optionalText(form.notes) ? { notes: optionalText(form.notes) } : {}) };
  if (form.kind === "press") {
    const width = positive(form.maxPrintableWidthMm); const repeat = positive(form.maxPrintRepeatMm);
    if (width === null || repeat === null) return null;
    return { ...common, maxPrintableWidthMm: width, maxPrintRepeatMm: repeat, locallyVerified: form.locallyVerified };
  }
  const maxWeb = positive(form.maxWebWidthMm); const maxRepeat = positive(form.maxSemiRotaryRepeatMm);
  const minWeb = form.minWebWidthMm.trim() ? positive(form.minWebWidthMm) : undefined;
  if (maxWeb === null || maxRepeat === null || minWeb === null) return null;
  const cylinders: CylinderProfile[] = [];
  for (const cylinder of form.cylinders) {
    const teeth = parseCount(cylinder.teeth); const circumference = positive(cylinder.certifiedCircumferenceMm);
    const min = positive(cylinder.recommendedMinPlateLengthMm); const max = positive(cylinder.recommendedMaxPlateLengthMm); const software = positive(cylinder.machineSoftwareMaxPlateLengthMm);
    // Same plate-range rules as the legacy normalizeCylinder.
    if (!cylinder.name.trim() || !teeth || circumference === null || min === null || max === null || software === null || min > max || max > circumference || max > software) return null;
    cylinders.push({ id: cylinder.id, name: cylinder.name.trim(), teeth, certifiedCircumferenceMm: circumference, recommendedMinPlateLengthMm: min, recommendedMaxPlateLengthMm: max,
      machineSoftwareMaxPlateLengthMm: software, certified: cylinder.certified,
      ...(optionalText(cylinder.source) ? { source: optionalText(cylinder.source) } : {}), ...(optionalText(cylinder.notes) ? { notes: optionalText(cylinder.notes) } : {}) });
  }
  return { ...common, maxWebWidthMm: maxWeb, ...(minWeb !== undefined ? { minWebWidthMm: minWeb } : {}), maxSemiRotaryRepeatMm: maxRepeat,
    // Suite runs the semi-rotary workflow only; the legacy normalizer fixes the cutting margin and distortion.
    supportedModes: ["semiRotary"], defaultCuttingMarginMm: FIXED_CUTTING_PLATE_MARGIN_MM, defaultDistortionFactor: 1, ...form.review, cylinders };
}

