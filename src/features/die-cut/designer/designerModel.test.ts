import { describe, expect, it } from "vitest";
import { calculateLayout, cloneSeed, generatePurchaseSpecification, getPurchaseExportPolicy } from "../../../domain/die-cut/engine";
import { effectiveDieForMode, effectiveFinisherForMode, type CalculatorMode } from "./designerModel";

function evaluate(mode: CalculatorMode) {
  const seed = cloneSeed();
  const [die] = seed.dieSpecifications;
  const [press] = seed.pressProfiles;
  const [finisher] = seed.finisherProfiles;
  if (!die || !press || !finisher) throw new Error("Seed is incomplete");
  const effectiveDie = effectiveDieForMode(die, mode);
  const effectiveFinisher = effectiveFinisherForMode(finisher, mode);
  const cylinder = effectiveFinisher.cylinders.find((item) => item.id === effectiveDie.cylinderProfileId);
  const calc = calculateLayout(effectiveDie, press, effectiveFinisher);
  const purchase = generatePurchaseSpecification(effectiveDie, calc, press, effectiveFinisher, cylinder);
  return { die, finisher, effectiveDie, effectiveFinisher, calc, purchase, policy: getPurchaseExportPolicy(purchase) };
}

describe("designer Simple/Advanced derivation (legacy parity, deferred from slice 1)", () => {
  it("DD-01 Simple mode: the seed is valid and ready for human review", () => {
    const { calc, purchase, policy } = evaluate("simple");
    expect(calc.status).toBe("valid");
    expect(calc.occupiedWidthMm).toBe(308);
    expect(calc.widthRemainingMm).toBe(9);
    expect(calc.plateRepeatMm).toBe(196);
    expect(purchase.status).toBe("readyForHumanReview");
    expect(policy.blocked).toBe(false);
    expect(policy.draft).toBe(false);
  });

  it("DD-02 Advanced mode: same seed requires verification and exports stay drafts", () => {
    const { calc, purchase, policy } = evaluate("advanced");
    expect(calc.status).toBe("requiresVerification");
    expect(purchase.status).not.toBe("readyForHumanReview");
    expect(purchase.checklist.filter((entry) => entry.required && !entry.complete)).toHaveLength(5);
    expect(policy.blocked).toBe(false);
    expect(policy.draft).toBe(true);
  });

  it("Simple mode neutralizes exactly the legacy review requirements and leaves inputs untouched", () => {
    const { die, finisher, effectiveDie, effectiveFinisher } = evaluate("simple");
    expect(effectiveFinisher).toEqual({
      ...finisher,
      physicalWebCheckRequiredForOrdering: false,
      registrationMarkCheckRequiredForReview: false,
      sensorCheckRequiredForReview: false,
      tolerancesCheckRequiredForReview: false,
      dielineReferenceRequiredForReview: false,
      supplierNotesRequiredForReview: false,
      operatorReviewRequiredForReview: false,
    });
    expect(effectiveDie).toEqual({
      ...die,
      plateMarginsVerification: "notRequired",
      registrationRequirementsVerification: "notRequired",
      sensorRequirementsVerification: "notRequired",
      physicalWebVerification: "notRequired",
      tolerancesVerification: "notRequired",
      operatorReviewVerification: "notRequired",
    });
    expect(effectiveDieForMode(die, "advanced")).toBe(die);
    expect(effectiveFinisherForMode(finisher, "advanced")).toBe(finisher);
  });
});
