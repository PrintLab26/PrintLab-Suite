// D-040 parity: DD-01–DD-08 from docs/PRINTLAB-CALCULATOR-INVENTORY.md, checked
// against the unchanged legacy engine copied into ./legacy. Expected values are the
// documented ones; a failure means the copy no longer matches the approved baseline.
//
// Scope (slice 1, engine level): geometry for all cases, Advanced purchase readiness
// (DD-02, DD-03) and the invalid-export block (DD-04). Simple-mode readiness is applied
// by the legacy designer component, so it is verified when that component is ported
// (slice 2), not re-implemented here.
import { describe, expect, it } from "vitest";
import { calculateLayout } from "./legacy/src/domain/calculations.ts";
import { formatPurchaseText, generatePurchaseSpecification, getPurchaseExportPolicy } from "./legacy/src/domain/purchase.ts";
import { finisherProfile, pressProfile, sampleDie } from "./legacy/src/data/seed.ts";
import type { DieSpecification } from "./legacy/src/domain/models.ts";

const cylinder = finisherProfile.cylinders[0];
const seed = (): DieSpecification => structuredClone(sampleDie);
const layoutOf = (die: DieSpecification) => calculateLayout(die, pressProfile, finisherProfile);
const specOf = (die: DieSpecification) => generatePurchaseSpecification(die, layoutOf(die), pressProfile, finisherProfile, cylinder);
const errorIds = (die: DieSpecification) => layoutOf(die).errors.map(error => error.id);

describe("Die Cut Designer D-040 parity (DD-01–DD-08)", () => {
  it("uses the documented seed machine constraints", () => {
    expect(pressProfile.maxPrintableWidthMm).toBe(317);
    expect(pressProfile.maxPrintRepeatMm).toBe(980);
    expect(cylinder).toMatchObject({ teeth: 200, certifiedCircumferenceMm: 635, recommendedMinPlateLengthMm: 190.5, recommendedMaxPlateLengthMm: 520.7, machineSoftwareMaxPlateLengthMm: 558.8 });
  });

  it("DD-01 seed 48 × 196 mm, 6 × 1: valid geometry with fixed 10 mm plate margin", () => {
    const result = layoutOf(seed());
    expect(result.errors).toEqual([]);
    expect(result.occupiedWidthMm).toBe(308);
    expect(result.widthRemainingMm).toBe(9);
    expect(result.plateRepeatMm).toBe(196);
    expect(result.totalLabelsPerRepeat).toBe(6);
    expect(result.pressWidthUtilizationPercent.toFixed(2)).toBe("97.16");
    expect(result.requiredPlateWidthMm).toBe(328);
    expect(result.requiredPlateLengthMm).toBe(216);
  });

  it("DD-02 Advanced seed with unknown verification: requires verification, five checks open, machine-verification draft", () => {
    const die = seed();
    const result = layoutOf(die);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("requiresVerification");
    const spec = specOf(die);
    expect(spec.missingInformation).toHaveLength(5);
    expect(spec.status).toBe("requiresMachineVerification");
    expect(getPurchaseExportPolicy(spec)).toMatchObject({ blocked: false, draft: true, documentLabel: "DRAFT — REQUIRES MACHINE VERIFICATION" });
  });

  it("DD-03 Advanced with all required checks complete: ready for human review, exports enabled", () => {
    const die = seed();
    die.plateMarginsVerification = "confirmed";
    die.registrationRequirementsVerification = "confirmed";
    die.sensorRequirementsVerification = "confirmed";
    die.physicalWebVerification = "confirmed";
    die.webWidthMm = 333;
    die.requiredLeftEdgeMarginMm = 5;
    die.requiredRightEdgeMarginMm = 5;
    die.certificate.referenceFile = "approved-dieline.pdf";
    const spec = specOf(die);
    expect(spec.missingInformation).toEqual([]);
    expect(spec.status).toBe("readyForHumanReview");
    expect(getPurchaseExportPolicy(spec)).toMatchObject({ blocked: false, draft: false, copy: true, draftCsv: true, draftJson: true, print: true, documentLabel: "PURCHASE SPECIFICATION — READY FOR HUMAN REVIEW" });
  });

  it("DD-04 seed changed to 7 × 1: invalid width, negative offset, every export blocked", () => {
    const die = seed();
    die.layout.labelsAcross = 7;
    const result = layoutOf(die);
    expect(result.status).toBe("invalid");
    expect(result.occupiedWidthMm).toBe(360);
    expect(result.widthRemainingMm).toBe(-43);
    expect(result.leftOffsetMm).toBe(-21.5);
    expect(result.pressWidthUtilizationPercent.toFixed(2)).toBe("113.56");
    expect(result.fitsPressWidth).toBe(false);
    expect(getPurchaseExportPolicy(specOf(die))).toMatchObject({ blocked: true, copy: false, draftCsv: false, draftJson: false, print: false, documentLabel: "INVALID PURCHASE SPECIFICATION" });
  });

  it("DD-05 seed length 100 mm: invalid, repeat below 190.5 mm minimum, maximum 5 around", () => {
    const die = seed();
    die.label.lengthMm = 100;
    const result = layoutOf(die);
    expect(result.status).toBe("invalid");
    expect(result.plateRepeatMm).toBe(100);
    expect(errorIds(die)).toContain("PLATE_REPEAT_BELOW_RECOMMENDED_MINIMUM");
    expect(result.maximumLabelsAround).toBe(5);
  });

  it("DD-06 seed changed to 6 × 3: invalid, 588 mm repeat above 520.7 mm maximum, 18 labels", () => {
    const die = seed();
    die.layout.labelsAround = 3;
    const result = layoutOf(die);
    expect(result.status).toBe("invalid");
    expect(result.plateRepeatMm).toBe(588);
    expect(result.totalLabelsPerRepeat).toBe(18);
    expect(errorIds(die)).toContain("PLATE_REPEAT_EXCEEDS_RECOMMENDED_MAXIMUM");
  });

  it("DD-07 rotated 48 × 196 mm, 1 × 6, gaps 4 / 4 mm: valid geometry", () => {
    const die = seed();
    die.label.rotationDegrees = 90;
    die.layout = { ...die.layout, labelsAcross: 1, labelsAround: 6, gapAcrossMm: 4, gapAroundMm: 4 };
    const result = layoutOf(die);
    expect(result.errors).toEqual([]);
    expect(result.occupiedWidthMm).toBe(196);
    expect(result.plateRepeatMm).toBe(308);
    expect(result.widthRemainingMm).toBe(121);
    expect(result.leftOffsetMm).toBe(60.5);
    expect(result.totalLabelsPerRepeat).toBe(6);
    expect(result.pressWidthUtilizationPercent.toFixed(2)).toBe("61.83");
  });

  it("DD-08 circle 60 mm, 5 × 3, gaps 4 / 5.25 mm: valid exactly at 190.5 mm, documented purchase output", () => {
    const die = seed();
    // The designer couples circle diameter across/around and sets radius to half the diameter.
    die.label = { shape: "circle", widthMm: 60, lengthMm: 60, cornerRadiusMm: 30, rotationDegrees: 0 };
    die.layout = { ...die.layout, labelsAcross: 5, labelsAround: 3, gapAcrossMm: 4, gapAroundMm: 5.25 };
    const result = layoutOf(die);
    expect(result.errors).toEqual([]);
    expect(result.plateRepeatMm).toBe(190.5);
    expect(result.occupiedWidthMm).toBe(316);
    expect(result.leftOffsetMm).toBe(0.5);
    expect(result.totalLabelsPerRepeat).toBe(15);
    const text = formatPurchaseText(specOf(die));
    expect(text).toContain("Label diameter: 60.0 mm");
    expect(text).toContain("Gap machine direction: 5.3 mm");
    expect(text).toContain("Radius: 30.0 mm");
  });
});
