import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { cloneSeed, type DieCutTabOutput, type SavedState } from "../../../domain/die-cut/engine";
import { I18nProvider } from "../../../shared/i18n/I18nProvider";
import { DieCutDesigner } from "./DieCutDesigner";

// Ported from legacy DieCutCalculator.test.tsx (PrintLab-App 3d4ca9bf): same
// state, same interaction, same expectations. Only the render wrapper differs
// (Suite component with an adapter-supplied base state inside I18nProvider).
function buildReadyStateWithBlockedGeometry(): SavedState {
  const state = cloneSeed();
  const die = state.dieSpecifications[0];
  if (!die) throw new Error("Seed is incomplete");

  die.label.lengthMm = 60;
  die.layout.labelsAcross = 4;
  die.layout.labelsAround = 9;
  die.layout.gapAcrossMm = 4;
  die.layout.gapAroundMm = 4;
  die.leadingPlateMarginMm = 0;
  die.trailingPlateMarginMm = 0;
  die.plateMarginsVerification = "confirmed";
  die.registrationRequirementsVerification = "confirmed";
  die.sensorRequirementsVerification = "confirmed";
  die.webWidthMm = 330;
  die.requiredLeftEdgeMarginMm = 5;
  die.requiredRightEdgeMarginMm = 5;
  die.physicalWebVerification = "confirmed";
  die.certificate.referenceFile = "approved-dieline.pdf";

  return state;
}

function lastOutput(onChange: ReturnType<typeof vi.fn>): DieCutTabOutput {
  const call = onChange.mock.calls.at(-1) as [DieCutTabOutput] | undefined;
  if (!call) throw new Error("onChange was not called");
  return call[0];
}

describe("DieCutDesigner (legacy DieCutCalculator integration parity)", () => {
  it("emits contract-shaped callbacks and transitions from blocked to ready", async () => {
    const onChange = vi.fn();
    const onSave = vi.fn();
    const onExport = vi.fn();

    render(<I18nProvider>
      <DieCutDesigner base={cloneSeed()} input={{ initialState: buildReadyStateWithBlockedGeometry() }} callbacks={{ onChange, onSave, onExport }} />
    </I18nProvider>);

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    const initialPayload = lastOutput(onChange);
    expect(initialPayload).toMatchObject({ dirty: false, blocked: true });
    expect(initialPayload.activeDie).toBeDefined();
    expect(initialPayload.calculation).toBeDefined();
    expect(initialPayload.purchaseSpecification).toBeDefined();
    expect(typeof initialPayload.plainTextSupplierCopy).toBe("string");

    const labelsAroundInput = screen.getByLabelText("Labels around · web direction");
    fireEvent.focus(labelsAroundInput);
    fireEvent.change(labelsAroundInput, { target: { value: "8" } });
    fireEvent.blur(labelsAroundInput);

    await waitFor(() => {
      const latest = lastOutput(onChange);
      expect(latest.blocked).toBe(false);
      expect(latest.purchaseSpecification.status).toBe("readyForHumanReview");
      expect(latest.dirty).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onExport).toHaveBeenCalled();
    });

    const savedState = onSave.mock.calls[0]?.[0] as SavedState;
    const exportPayload = onExport.mock.calls.at(-1)?.[0] as { state: SavedState; purchaseJson: unknown; purchaseCsv: unknown };
    expect(savedState.activeDieId).toBeDefined();
    expect(exportPayload).toMatchObject({ state: savedState });
    expect(typeof exportPayload.purchaseJson).toBe("string");
    expect(typeof exportPayload.purchaseCsv).toBe("string");
  });
});

describe("DieCutDesigner Suite behavior", () => {
  it("silently truncates fractional label counts like the legacy field", async () => {
    const onChange = vi.fn();
    render(<I18nProvider><DieCutDesigner base={cloneSeed()} callbacks={{ onChange }} /></I18nProvider>);
    const across = screen.getByLabelText("Labels across");
    fireEvent.focus(across);
    fireEvent.change(across, { target: { value: "5,9" } });
    fireEvent.blur(across);
    await waitFor(() => { expect(lastOutput(onChange).activeDie.layout.labelsAcross).toBe(5); });
  });

  it("shows advanced-only sections and formulas only in Advanced mode", () => {
    render(<I18nProvider><DieCutDesigner base={cloneSeed()} /></I18nProvider>);
    expect(screen.queryByText("Advanced production checks")).not.toBeInTheDocument();
    expect(screen.queryByText("Calculation explanation")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(screen.getByText("Advanced production checks")).toBeInTheDocument();
    expect(screen.getByText("Calculation explanation")).toBeInTheDocument();
    expect(screen.getByText("Human review details")).toBeInTheDocument();
  });

  it("disables every purchase export while the geometry is invalid", () => {
    render(<I18nProvider><DieCutDesigner base={cloneSeed()} input={{ initialState: buildReadyStateWithBlockedGeometry() }} /></I18nProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Purchase spec" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Exports are disabled until the geometry is valid.");
    for (const name of [/Copy purchase specification/, /Export (draft )?CSV/, /Export (draft )?JSON/, /Print specification/]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByRole("button", { name: "Print summary" })).toBeDisabled();
  });

  it("renders Danish interface text without changing calculated values", () => {
    window.localStorage.setItem("printlab-suite-language", "da");
    render(<I18nProvider><DieCutDesigner base={cloneSeed()} /></I18nProvider>);
    const results = screen.getByRole("complementary", { name: "Beregningsresultater" });
    const occupied = within(results).getByText("Optaget bredde").closest("article");
    expect(occupied).toHaveTextContent("308.0 mm");
    expect(within(results).getByText("97.16%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gemt ✓" })).toBeInTheDocument();
    expect(screen.getByLabelText("Etiketter rundt · banens retning")).toHaveValue("1");
  });

  it("shows a workflow label on the primary button, or hides it for a view-only designer (D-205)", async () => {
    const persist = vi.fn(() => Promise.resolve(null));
    const { unmount } = render(<I18nProvider><DieCutDesigner base={cloneSeed()} persist={persist} primaryLabel="Continue" /></I18nProvider>);
    expect(screen.queryByRole("button", { name: "Saved ✓" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => { expect(persist).toHaveBeenCalledTimes(1); });
    unmount();
    render(<I18nProvider><DieCutDesigner base={cloneSeed()} primaryLabel={null} /></I18nProvider>);
    expect(screen.queryByRole("button", { name: /Save|Saved|Continue/ })).not.toBeInTheDocument();
  });

  it("namespaces SVG ids so two designers on one page do not collide", () => {
    const { container } = render(<I18nProvider><DieCutDesigner base={cloneSeed()} /><DieCutDesigner base={cloneSeed()} /></I18nProvider>);
    const ids = [...container.querySelectorAll("marker, pattern")].map((node) => node.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });
});
