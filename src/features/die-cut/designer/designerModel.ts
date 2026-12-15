import type { DieSpecification, FinisherProfile } from "../../../domain/die-cut/engine";

export type CalculatorMode = "simple" | "advanced";

// Ported unchanged from legacy DigitalDieDesigner.tsx (PrintLab-App 3d4ca9bf,
// lines 217-239). Simple mode switches off the finisher's review requirements
// and marks the workflow verifications "notRequired" before calculating; this is
// the approved Simple-mode readiness behavior (D-040). Do not alter without an
// owner-approved behavior change.
export function simplifyFinisher(finisher: FinisherProfile): FinisherProfile {
  return {
    ...finisher,
    physicalWebCheckRequiredForOrdering: false,
    registrationMarkCheckRequiredForReview: false,
    sensorCheckRequiredForReview: false,
    tolerancesCheckRequiredForReview: false,
    dielineReferenceRequiredForReview: false,
    supplierNotesRequiredForReview: false,
    operatorReviewRequiredForReview: false,
  };
}

export function effectiveDieForMode(active: DieSpecification, mode: CalculatorMode): DieSpecification {
  if (mode === "advanced") return active;
  return {
    ...active,
    plateMarginsVerification: "notRequired",
    registrationRequirementsVerification: "notRequired",
    sensorRequirementsVerification: "notRequired",
    physicalWebVerification: "notRequired",
    tolerancesVerification: "notRequired",
    operatorReviewVerification: "notRequired",
  };
}

export function effectiveFinisherForMode(finisher: FinisherProfile, mode: CalculatorMode): FinisherProfile {
  return mode === "simple" ? simplifyFinisher(finisher) : finisher;
}
