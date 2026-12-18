import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { validateDesignWithLegacy } from "../../../domain/die-cut/legacyNormalize";
import type { FinisherProfile, PressProfile } from "../../../domain/die-cut/engine";
import { I18nProvider } from "../../../shared/i18n/I18nProvider";
import { DieOperationError, dieErrorCode, mapDieRow, uploadErrorCode } from "../infrastructure/supabaseDieAdapter";
import DieCreatePage from "./DieCreatePage";
import DieLibraryPage from "./DieLibraryPage";
import DieProfilesPage from "./DieProfilesPage";
import DieRecordDesignerPage from "./DieRecordDesignerPage";
import { FakeDieProvider, FINISHER_ID, ORDER_ID, PRESET_ID, PRESS_ID, testAlert, testAttachment, testOrder, testProfiles, testRecord } from "./fakeDieProvider";
import { designerBaseForRecord, isLowStock, matchesSearch, newDieDesign, parseCount, parseMeasure } from "./libraryModel";
import { blankForm, formFromProfile, payloadFromForm } from "./profileForm";

function renderAt(path: string, element: React.ReactNode, route = path) {
  return render(<I18nProvider><MemoryRouter initialEntries={[path]}><Routes>
    <Route path={route} element={element} />
    <Route path="/dies/designer/:id" element={<p>designer opened</p>} />
  </Routes></MemoryRouter></I18nProvider>);
}

const press = () => testProfiles()[0]?.payload as PressProfile;
const finisher = () => testProfiles()[1]?.payload as FinisherProfile;

describe("die library model", () => {
  it("builds a new die only from the entered values", () => {
    const design = newDieDesign({ id: "d", name: "  New die ", press: press(), finisher: finisher(), shape: "circle", widthMm: 40, lengthMm: 99, cornerRadiusMm: 5,
      labelsAcross: 3, labelsAround: 2, gapAcrossMm: 3, gapAroundMm: 3, now: "2026-12-17T00:00:00.000Z" });
    expect(design.name).toBe("New die");
    expect(design.label).toEqual({ shape: "circle", widthMm: 40, lengthMm: 40, cornerRadiusMm: 20, rotationDegrees: 0 });
    expect(design.certificate).toEqual({ perforation: false });
    expect(design.cylinderProfileId).toBe(finisher().cylinders[0]?.id);
    expect(design.physicalWebVerification).toBe("unknown");
    expect(JSON.stringify(design)).not.toContain("Multimarketing");
  });

  it("derives low stock as quantity at or below the threshold (D-180)", () => {
    expect(isLowStock({ usableQuantity: 1, lowStockThreshold: 1, archived: false })).toBe(true);
    expect(isLowStock({ usableQuantity: 0, lowStockThreshold: 0, archived: false })).toBe(true);
    expect(isLowStock({ usableQuantity: 2, lowStockThreshold: 1, archived: false })).toBe(false);
    expect(isLowStock({ usableQuantity: 0, lowStockThreshold: 1, archived: true })).toBe(false);
  });

  it("searches name and WINK and parses strict numbers", () => {
    expect(matchesSearch({ name: "Kvadrat 50", winkNumber: "W-77" }, "w-7")).toBe(true);
    expect(matchesSearch({ name: "Kvadrat 50", winkNumber: "W-77" }, "rund")).toBe(false);
    expect(parseCount("12")).toBe(12);
    expect(parseCount("1.5")).toBeNull();
    expect(parseCount("-1")).toBeNull();
    expect(parseMeasure("48,5")).toBe(48.5);
    expect(parseMeasure("48mm")).toBeNull();
    expect(parseMeasure("")).toBeNull();
  });

  it("gives the designer the active profiles and the record design", () => {
    const base = designerBaseForRecord(testRecord(), testProfiles());
    expect(base.pressProfiles.map((item) => item.id)).toEqual([PRESS_ID]);
    expect(base.finisherProfiles.map((item) => item.id)).toEqual([FINISHER_ID]);
    expect(base.activeDieId).toBe(testRecord().id);
  });
});

describe("legacy validation bridge (D-188)", () => {
  it("accepts a valid design and returns the normalized form", () => {
    const result = validateDesignWithLegacy(testRecord().design, press(), finisher());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.design.cuttingMarginMm).toBe(10);
  });

  it("returns the legacy message for an invalid design", () => {
    const design = testRecord().design;
    design.layout.labelsAcross = 0;
    const result = validateDesignWithLegacy(design, press(), finisher());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("whole-number layout counts");
  });
});

describe("die adapter mapping", () => {
  it("maps server error messages to codes", () => {
    expect(dieErrorCode({ code: "42501", message: "PRINTLAB_PERMISSION_DENIED" })).toBe("PERMISSION_DENIED");
    expect(dieErrorCode({ code: "40001", message: "PRINTLAB_STALE_RECORD" })).toBe("STALE");
    expect(dieErrorCode({ code: "23505", message: "PRINTLAB_DIE_DUPLICATE" })).toBe("DUPLICATE");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_OPERATION_CONFLICT" })).toBe("CONFLICT");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_INVALID_DIE" })).toBe("INVALID");
    expect(dieErrorCode({ code: "23505", message: "PRINTLAB_PLATE_ASSIGNED" })).toBe("ASSIGNED");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_NO_SPARE" })).toBe("NO_SPARE");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_ORDER_OPEN" })).toBe("ORDER_OPEN");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_BELOW_RECEIVED" })).toBe("BELOW_RECEIVED");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_EXCEEDS_OUTSTANDING" })).toBe("EXCEEDS_OUTSTANDING");
    expect(dieErrorCode({ message: "network" })).toBe("FAILED");
  });

  it("maps a list row", () => {
    const record = testRecord();
    const row = mapDieRow({ id: record.id, name: record.name, wink_number: "W1", design: record.design, usable_quantity: 3, low_stock_threshold: 1, archived: false, version: "4",
      press_profile_version_id: "pv", finisher_profile_version_id: "fv", press_payload: press(), finisher_payload: finisher(), newer_profile_available: true, updated_at: "t" });
    expect(row).toMatchObject({ winkNumber: "W1", usableQuantity: 3, version: 4, newerProfileAvailable: true });
  });
});

describe("profile form", () => {
  it("round-trips an active finisher profile", () => {
    const profile = testProfiles()[1];
    if (!profile) throw new Error("fixture");
    const payload = payloadFromForm({ ...formFromProfile(profile), reason: "x" }) as FinisherProfile;
    expect(payload.cylinders).toEqual(finisher().cylinders);
    expect(payload.maxWebWidthMm).toBe(333);
    expect(payload.supportedModes).toEqual(["semiRotary"]);
  });

  it("rejects a cylinder whose plate maximum exceeds its circumference", () => {
    const profile = testProfiles()[1];
    if (!profile) throw new Error("fixture");
    const form = formFromProfile(profile);
    const cylinder = form.cylinders[0];
    if (!cylinder) throw new Error("fixture");
    cylinder.recommendedMaxPlateLengthMm = "700";
    expect(payloadFromForm(form)).toBeNull();
  });

  it("builds a press payload with the form's id", () => {
    const form = { ...blankForm("press"), name: "P", manufacturer: "M", model: "X", maxPrintableWidthMm: "317", maxPrintRepeatMm: "980" };
    expect(payloadFromForm(form)).toEqual({ id: form.profileId, name: "P", manufacturer: "M", model: "X", maxPrintableWidthMm: 317, maxPrintRepeatMm: 980, locallyVerified: false });
  });
});

describe("die library screens", () => {
  it("lists records and archives one with a reason", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByRole("heading", { name: "TEST die 48×196" })).toBeInTheDocument();
    expect(screen.getByText("WINK-TEST-1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in designer" })).toHaveAttribute("href", `/dies/designer/${testRecord().id}`);
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(await screen.findByText("Opening quantity")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Archive" }).at(-1) as HTMLElement);
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason.");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Retired" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Archive" }).at(-1) as HTMLElement);
    await waitFor(() => { expect(screen.getByText("No die records yet.")).toBeInTheDocument(); });
    expect(provider.calls).toEqual([{ name: "setArchived", input: { id: testRecord().id, expectedVersion: 1, archived: true, reason: "Retired" } }]);
  });

  it("hides change actions from a user without die permissions", async () => {
    const provider = new FakeDieProvider();
    provider.accessValue = { permissionCodes: [], mfaVerified: false };
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await screen.findByRole("heading", { name: "TEST die 48×196" });
    expect(screen.queryByRole("link", { name: "New die" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    await screen.findByText("Opening quantity");
    expect(screen.queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change threshold" })).not.toBeInTheDocument();
  });

  it("shows the MFA hint when a threshold change is refused", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await screen.findByRole("heading", { name: "TEST die 48×196" });
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    fireEvent.click(await screen.findByRole("button", { name: "Change threshold" }));
    fireEvent.change(screen.getByLabelText("New threshold"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "More buffer" } });
    provider.failNext = new DieOperationError("PERMISSION_DENIED");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("authenticator verification");
  });

  // D-205: dies are created design-first.
  const typeMeasure = (label: string, value: string) => {
    const input = screen.getByLabelText(label);
    fireEvent.focus(input); fireEvent.change(input, { target: { value } }); fireEvent.blur(input);
  };

  it("designs the plate first, then creates the die with its details", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/new", <DieCreatePage provider={provider} />);
    expect(await screen.findByRole("note")).toHaveTextContent("Design the plate first");
    expect(screen.queryByLabelText("WINK number")).not.toBeInTheDocument();
    typeMeasure("Width · across", "50");
    typeMeasure("Length · around", "30,5");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Die details" })).toBeInTheDocument();
    expect(screen.getByLabelText("Design")).toHaveTextContent("50 × 30.5 mm");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "TEST new die" } });
    fireEvent.change(screen.getByLabelText("WINK number"), { target: { value: " W-100 " } });
    fireEvent.change(screen.getByLabelText("Opening usable plates"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Create die" }));
    expect(await screen.findByText("designer opened")).toBeInTheDocument();
    const call = provider.calls[0]?.input as { winkNumber: string; openingQuantity: number; threshold: number; pressVersionId: string; design: { id: string; name: string; label: { lengthMm: number } } };
    expect(call).toMatchObject({ winkNumber: "W-100", openingQuantity: 2, threshold: 0, pressVersionId: "pv-1" });
    expect(call.design.name).toBe("TEST new die");
    expect(call.design.label.lengthMm).toBe(30.5);
    expect(call.design.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps an unchecked design in the designer and creates nothing", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/new", <DieCreatePage provider={provider} />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Die details" })).not.toBeInTheDocument();
    expect(provider.calls).toEqual([]);
  });

  it("requires every detail and goes back to the design unchanged", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/new", <DieCreatePage provider={provider} />);
    await screen.findByRole("note");
    typeMeasure("Width · across", "50");
    typeMeasure("Length · around", "30");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Create die" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Fill in every field");
    expect(provider.calls).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Back to design" }));
    expect(await screen.findByLabelText("Width · across")).toHaveValue("50");
  });

  it("shows the duplicate message from the server", async () => {
    const provider = new FakeDieProvider();
    provider.failNext = new DieOperationError("DUPLICATE");
    renderAt("/dies/new", <DieCreatePage provider={provider} />);
    await screen.findByRole("note");
    typeMeasure("Width · across", "50");
    typeMeasure("Length · around", "30");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "TEST" } });
    fireEvent.change(screen.getByLabelText("WINK number"), { target: { value: "W" } });
    fireEvent.click(screen.getByRole("button", { name: "Create die" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already uses this name or WINK number");
  });

  it("free designer: view-only without create permission, carries the design to New die with it", async () => {
    const viewer = new FakeDieProvider();
    viewer.accessValue = { permissionCodes: [], mfaVerified: true };
    const { unmount } = renderAt("/dies/designer", <DieCreatePage provider={viewer} mode="design" />);
    expect(await screen.findByRole("note")).toHaveTextContent("Creating dies needs");
    expect(screen.queryByRole("button", { name: "Create die from this design" })).not.toBeInTheDocument();
    unmount();
    const creator = new FakeDieProvider();
    render(<I18nProvider><MemoryRouter initialEntries={["/dies/designer"]}><Routes>
      <Route path="/dies/designer" element={<DieCreatePage provider={creator} mode="design" />} />
      <Route path="/dies/new" element={<DieCreatePage provider={creator} />} />
    </Routes></MemoryRouter></I18nProvider>);
    await screen.findByRole("note");
    typeMeasure("Width · across", "42");
    typeMeasure("Length · around", "21");
    fireEvent.click(screen.getByRole("button", { name: "Create die from this design" }));
    expect(await screen.findByRole("note")).toHaveTextContent("Design the plate first");
    expect(screen.getByLabelText("Width · across")).toHaveValue("42");
    expect(creator.calls).toEqual([]);
  });

  it("warns before following a link away from an unfinished design", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/new", <DieCreatePage provider={provider} />);
    await screen.findByRole("note");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    typeMeasure("Width · across", "50");
    fireEvent.click(screen.getByRole("link", { name: "Back to the library" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("unfinished die design"));
    expect(screen.getByRole("note")).toHaveTextContent("Design the plate first");
    confirm.mockRestore();
  });

  it("leaves without a warning when nothing was designed yet", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/new", <DieCreatePage provider={provider} />);
    await screen.findByRole("note");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("link", { name: "Back to the library" }));
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("saves a record design with its version and reports a stale save", async () => {
    const provider = new FakeDieProvider();
    renderAt(`/dies/designer/${testRecord().id}`, <DieRecordDesignerPage provider={provider} />, "/dies/designer/:id");
    const save = await screen.findByRole("button", { name: "Saved ✓" });
    fireEvent.click(save);
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "saveDesign", input: { id: testRecord().id, expectedVersion: 1, pressVersionId: "pv-1", finisherVersionId: "fv-1" } });
    expect(await screen.findByRole("status")).toHaveTextContent("Design saved to the library");
    provider.failNext = new DieOperationError("STALE");
    fireEvent.click(screen.getByRole("button", { name: /Saved|Save changes/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Someone else changed this record");
    expect(provider.calls[1]).toMatchObject({ input: { expectedVersion: 2 } });
  });

  it("warns when the record uses an older profile version", async () => {
    const provider = new FakeDieProvider();
    provider.dies = [testRecord({ newerProfileAvailable: true })];
    renderAt(`/dies/designer/${testRecord().id}`, <DieRecordDesignerPage provider={provider} />, "/dies/designer/:id");
    expect(await screen.findByText(/older machine-profile version/)).toBeInTheDocument();
  });

  it("publishes a new press profile with a reason", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/profiles", <DieProfilesPage provider={provider} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add press" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "TEST press 2" } });
    fireEvent.change(screen.getByLabelText("Manufacturer"), { target: { value: "M" } });
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "X" } });
    fireEvent.change(screen.getByLabelText("Max printable width (mm)"), { target: { value: "317" } });
    fireEvent.change(screen.getByLabelText("Max print repeat (mm)"), { target: { value: "980" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish version" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason.");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Installed press" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish version" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "publishProfile", input: { kind: "press", expectedVersionNo: null, reason: "Installed press", payload: { maxPrintableWidthMm: 317 } } });
  });

  it("edits an existing profile against its current version", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies/profiles", <DieProfilesPage provider={provider} />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Edit" }))[0] as HTMLElement);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Correction" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish version" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ input: { profileId: PRESS_ID, expectedVersionNo: 1 } });
  });
});

describe("die plates and alerts (slice 4)", () => {
  const operator = (provider: FakeDieProvider) => { provider.accessValue = { permissionCodes: ["dies.plates_operate"], mfaVerified: false }; return provider; };
  /** Puts the test die on the first preset, as the server would list it. */
  const withPlate = (provider: FakeDieProvider, quantity: number) => {
    provider.presets = provider.presets.map((preset, index) => index === 0
      ? { ...preset, dieTypeId: testRecord().id, dieName: "TEST die 48×196", winkNumber: "WINK-TEST-1", usableQuantity: quantity } : preset);
  };
  const openDetails = async () => {
    await screen.findByRole("heading", { name: "TEST die 48×196" });
    fireEvent.click(screen.getAllByRole("button", { name: "Details" })[0] as HTMLElement);
  };

  it("assigns a plate to a free preset without changing quantity", async () => {
    const provider = operator(new FakeDieProvider());
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    expect(screen.getByText("Not on a label preset")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Assign to preset" }));
    fireEvent.change(screen.getByLabelText("Preset without a plate"), { target: { value: PRESET_ID } });
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    expect(await screen.findByText("TEST preset 50×30", { selector: "strong" })).toBeInTheDocument();
    expect(provider.calls[0]).toMatchObject({ name: "assignPlate", input: { dieId: testRecord().id, expectedVersion: 1, presetId: PRESET_ID } });
    expect(screen.queryByRole("button", { name: "Correct quantity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();
  });

  it("reviews a damaged plate and keeps the same type when a spare exists", async () => {
    const provider = operator(new FakeDieProvider());
    withPlate(provider, 2);
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Damaged plate" }));
    expect(screen.getByText("2 → 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Use a spare of this die")).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Confirm discard" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason.");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Torn edge" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm discard" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "replaceDamagedPlate", input: { outcome: "same", reason: "Torn edge", switchDieId: null, expectedVersion: 1 } });
  });

  it("offers no spare with one plate and keeps the request id for an uncertain retry", async () => {
    const provider = operator(new FakeDieProvider());
    provider.dies = [testRecord({ usableQuantity: 1 })];
    withPlate(provider, 1);
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Damaged plate" }));
    expect(screen.getByLabelText(/No spare left/)).toBeDisabled();
    expect(screen.getByLabelText(/No replacement/)).toBeChecked();
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Cracked" } });
    provider.failNext = new DieOperationError("FAILED");
    fireEvent.click(screen.getByRole("button", { name: "Confirm discard" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("will not be applied twice");
    fireEvent.click(screen.getByRole("button", { name: "Confirm discard" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(2); });
    const [first, second] = provider.calls.map((call) => call.input as { operationId: string; outcome: string });
    expect(second?.operationId).toBe(first?.operationId);
    expect(second?.outcome).toBe("none");
  });

  it("switches the preset to another free die", async () => {
    const provider = operator(new FakeDieProvider());
    const other = testRecord({ id: "77777777-7777-4777-8777-777777777777", name: "TEST other die", winkNumber: "W-OTHER", version: 4 });
    provider.dies = [testRecord({ usableQuantity: 1 }), other];
    withPlate(provider, 1);
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Damaged plate" }));
    fireEvent.click(screen.getByLabelText("Switch the preset to another die"));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Bent" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm discard" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ input: { outcome: "switch", switchDieId: other.id, switchExpectedVersion: 4 } });
  });

  it("shows the affected preset before archiving (D-186)", async () => {
    const provider = new FakeDieProvider();
    withPlate(provider, 2);
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));
    expect(screen.getByRole("note")).toHaveTextContent("Archiving also removes this plate from the preset: TEST preset 50×30");
  });

  it("corrects a quantity with a reason", async () => {
    const provider = new FakeDieProvider();
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Correct quantity" }));
    fireEvent.change(screen.getByLabelText("Counted usable plates"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Counted" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("differs from the current quantity");
    fireEvent.change(screen.getByLabelText("Counted usable plates"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "correctQuantity", input: { newQuantity: 5, reason: "Counted" } });
  });

  it("lets any signed-in user acknowledge an alert, and a purchaser close one no longer needed", async () => {
    const provider = new FakeDieProvider();
    provider.accessValue = { permissionCodes: ["dies.orders_manage"], mfaVerified: true };
    provider.alerts = [testAlert(), testAlert({ id: "88888888-8888-4888-8888-888888888888", dieName: "TEST restored die", state: "no_longer_needed" })];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByRole("heading", { name: "Purchase alerts" })).toBeInTheDocument();
    expect(screen.getByText("Needs ordering")).toBeInTheDocument();
    expect(screen.getAllByText("Not acknowledged")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    expect(await screen.findByText("Acknowledged by TEST viewer")).toBeInTheDocument();
    expect(screen.getByText("Needs ordering")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close alert" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Restocked by count" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Close alert" }).at(-1) as HTMLElement);
    await waitFor(() => { expect(screen.queryByText("TEST restored die")).not.toBeInTheDocument(); });
    expect(provider.calls.map((call) => call.name)).toEqual(["acknowledgeAlert", "closeAlert"]);
  });

  it("hides closing from users without the purchaser permission", async () => {
    const provider = new FakeDieProvider();
    provider.accessValue = { permissionCodes: [], mfaVerified: false };
    provider.alerts = [testAlert({ state: "no_longer_needed" })];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByText("No longer needed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close alert" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Acknowledge" })).not.toBeInTheDocument();
  });
});

describe("die orders and receipts (slice 5)", () => {
  const purchaser = (provider: FakeDieProvider) => { provider.accessValue = { permissionCodes: ["dies.orders_manage"], mfaVerified: true }; return provider; };
  const receiver = (provider: FakeDieProvider) => { provider.accessValue = { permissionCodes: ["dies.receive"], mfaVerified: false }; return provider; };
  const withOrder = (provider: FakeDieProvider, order = testOrder()) => {
    provider.dies = [testRecord({ usableQuantity: 1 })];
    provider.alerts = [testAlert({ state: "ordered" })];
    provider.orders = [order];
    return provider;
  };

  it("records an order against a Needs ordering alert", async () => {
    const provider = purchaser(new FakeDieProvider());
    provider.alerts = [testAlert()];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    fireEvent.click(await screen.findByRole("button", { name: "Record order" }));
    expect(screen.getByRole("note")).toHaveTextContent("PrintLab sends nothing to the supplier");
    fireEvent.change(screen.getByLabelText("Ordered plates"), { target: { value: "0" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Record order" }).at(-1) as HTMLElement);
    expect(await screen.findByRole("alert")).toHaveTextContent("1 or more and an expected delivery date");
    fireEvent.change(screen.getByLabelText("Ordered plates"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Expected delivery"), { target: { value: "2026-12-24" } });
    fireEvent.change(screen.getByLabelText("Supplier reference (optional)"), { target: { value: " TEST-PO-9 " } });
    fireEvent.click(screen.getAllByRole("button", { name: "Record order" }).at(-1) as HTMLElement);
    expect(await screen.findByText("Ordered")).toBeInTheDocument();
    expect(screen.getByText("0 / 3")).toBeInTheDocument();
    expect(provider.calls[0]).toMatchObject({ name: "recordOrder", input: { alertId: testAlert().id, alertExpectedVersion: 1, quantity: 3, expectedDate: "2026-12-24", reference: "TEST-PO-9" } });
    expect(screen.queryByRole("button", { name: "Record order" })).not.toBeInTheDocument();
  });

  it("confirms a partial receipt and keeps the request id for an uncertain retry", async () => {
    const provider = receiver(withOrder(new FakeDieProvider()));
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    fireEvent.click(await screen.findByRole("button", { name: "Confirm receipt" }));
    expect(screen.queryByRole("button", { name: "Change order" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Plates received")).toHaveValue("3");
    fireEvent.change(screen.getByLabelText("Plates received"), { target: { value: "4" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Confirm receipt" }).at(-1) as HTMLElement);
    expect(await screen.findByRole("alert")).toHaveTextContent("from 1 up to the outstanding plates");
    fireEvent.change(screen.getByLabelText("Plates received"), { target: { value: "2" } });
    expect(screen.getByText("1 → 3")).toBeInTheDocument();
    provider.failNext = new DieOperationError("FAILED");
    fireEvent.click(screen.getAllByRole("button", { name: "Confirm receipt" }).at(-1) as HTMLElement);
    expect(await screen.findByRole("alert")).toHaveTextContent("will not be applied twice");
    fireEvent.click(screen.getAllByRole("button", { name: "Confirm receipt" }).at(-1) as HTMLElement);
    expect(await screen.findByText("2 / 3")).toBeInTheDocument();
    const [first, second] = provider.calls.map((call) => call.input as { operationId: string; quantity: number; orderId: string });
    expect(second?.operationId).toBe(first?.operationId);
    expect(second).toMatchObject({ orderId: ORDER_ID, quantity: 2 });
  });

  it("shows an overdue order and lets a purchaser change it", async () => {
    const provider = purchaser(withOrder(new FakeDieProvider(), testOrder({ overdue: true, expectedDate: "2026-12-10" })));
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByText("Overdue")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm receipt" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change order" }));
    expect(screen.getByLabelText("Ordered plates")).toHaveValue("3");
    expect(screen.getByLabelText("Expected delivery")).toHaveValue("2026-12-10");
    fireEvent.change(screen.getByLabelText("Expected delivery"), { target: { value: "2026-12-30" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "editOrder", input: { orderId: ORDER_ID, expectedVersion: 1, quantity: 3, expectedDate: "2026-12-30", reference: "TEST-PO-1", reason: null } });
  });

  it("shows the server's below-received message", async () => {
    const provider = purchaser(withOrder(new FakeDieProvider(), testOrder({ receivedQuantity: 1, outstandingQuantity: 2 })));
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    fireEvent.click(await screen.findByRole("button", { name: "Change order" }));
    fireEvent.change(screen.getByLabelText("Ordered plates"), { target: { value: "1" } });
    provider.failNext = new DieOperationError("BELOW_RECEIVED");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("close its remainder");
  });

  it("cancels an unreceived order with a reason and returns to Needs ordering", async () => {
    const provider = purchaser(withOrder(new FakeDieProvider()));
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByRole("button", { name: "Cancel order" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close remainder" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel order" }).at(-1) as HTMLElement);
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason.");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Supplier cannot deliver" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel order" }).at(-1) as HTMLElement);
    expect(await screen.findByText("Needs ordering")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record order" })).toBeInTheDocument();
    expect(provider.calls[0]).toMatchObject({ name: "cancelOrder", input: { orderId: ORDER_ID, reason: "Supplier cannot deliver" } });
  });

  it("offers closing the remainder of a partly received order", async () => {
    const provider = purchaser(withOrder(new FakeDieProvider(), testOrder({ receivedQuantity: 1, outstandingQuantity: 2 })));
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    fireEvent.click(await screen.findByRole("button", { name: "Close remainder" }));
    expect(screen.getByRole("note")).toHaveTextContent("already received stay in stock");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Backordered" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Close remainder" }).at(-1) as HTMLElement);
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "closeOrderRemainder", input: { reason: "Backordered" } });
  });

  it("hides closing a no-longer-needed alert while its order is open", async () => {
    const provider = purchaser(withOrder(new FakeDieProvider()));
    provider.alerts = [testAlert({ state: "no_longer_needed" })];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByText("No longer needed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close alert" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeInTheDocument();
  });

  it("gives viewers the order status without order or receipt actions", async () => {
    const provider = withOrder(new FakeDieProvider());
    provider.accessValue = { permissionCodes: [], mfaVerified: false };
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    expect(await screen.findByText("0 / 3")).toBeInTheDocument();
    expect(screen.getByText("TEST-PO-1")).toBeInTheDocument();
    for (const name of ["Confirm receipt", "Change order", "Cancel order", "Record order"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });
});

describe("die files (slice 6, D-184)", () => {
  const designer = (provider: FakeDieProvider) => { provider.accessValue = { permissionCodes: ["dies.designs_edit"], mfaVerified: false }; return provider; };
  const openDetails = async () => {
    await screen.findByRole("heading", { name: "TEST die 48×196" });
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    return screen.findByRole("heading", { name: "Files" });
  };
  const pdf = (name = "dieline.pdf", size = 1000) => new File([new Uint8Array(size)], name, { type: "application/pdf" });

  it("maps upload function codes", () => {
    expect(uploadErrorCode("TOO_LARGE")).toBe("FILE_TOO_LARGE");
    expect(uploadErrorCode("TYPE_MISMATCH")).toBe("FILE_TYPE");
    expect(uploadErrorCode("UNSUPPORTED_TYPE")).toBe("FILE_TYPE");
    expect(uploadErrorCode("PERMISSION_DENIED")).toBe("PERMISSION_DENIED");
    expect(uploadErrorCode(undefined)).toBe("FAILED");
    expect(dieErrorCode({ code: "22023", message: "PRINTLAB_INVALID_FILE" })).toBe("FILE_TYPE");
  });

  it("lists versions and downloads through a private link", async () => {
    const provider = new FakeDieProvider();
    provider.accessValue = { permissionCodes: [], mfaVerified: false };
    provider.attachments = [testAttachment({ id: "v2", versionNo: 2, fileName: "dieline-v2.pdf", sizeBytes: 2_621_440 }),
      testAttachment({ versionNo: 1, latest: false })];
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    expect(await screen.findByText("dieline-v2.pdf")).toBeInTheDocument();
    expect(screen.getByText("2.5 MB")).toBeInTheDocument();
    expect(screen.getByText("240 KB")).toBeInTheDocument();
    expect(screen.getAllByText("Latest")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Add file" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archive file" })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Download" })[0] as HTMLElement);
    await waitFor(() => { expect(open).toHaveBeenCalledWith("https://storage.test/signed/v2", "_blank", "noopener"); });
    open.mockRestore();
  });

  it("uploads a checked file as the next version of an existing name", async () => {
    const provider = designer(new FakeDieProvider());
    provider.attachments = [testAttachment()];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Add file" }));
    fireEvent.change(screen.getByLabelText("Name in the library"), { target: { value: "supplier DIELINE" } });
    expect(screen.getByRole("note")).toHaveTextContent("this becomes its next version");
    fireEvent.change(screen.getByLabelText("File"), { target: { files: [pdf("dieline.svg")] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("PDF, PNG, JPEG or WebP file of at most 20 MB");
    fireEvent.change(screen.getByLabelText("File"), { target: { files: [pdf("big.pdf", 20 * 1024 * 1024 + 1)] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("at most 20 MB");
    fireEvent.change(screen.getByLabelText("File"), { target: { files: [pdf("dieline-v2.pdf")] } });
    provider.failNext = new DieOperationError("FAILED");
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("will not be applied twice");
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByText("dieline-v2.pdf")).toBeInTheDocument();
    const [first, second] = provider.calls.filter((call) => call.name === "uploadAttachment").map((call) => call.input as { operationId: string; file: string; logicalName: string });
    expect(second?.operationId).toBe(first?.operationId);
    expect(second).toMatchObject({ file: "dieline-v2.pdf", logicalName: "supplier DIELINE", dieId: testRecord().id });
    expect(provider.attachments.find((item) => item.fileName === "dieline-v2.pdf")?.versionNo).toBe(2);
  });

  it("shows the server's file-type message", async () => {
    const provider = designer(new FakeDieProvider());
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Add file" }));
    fireEvent.change(screen.getByLabelText("Name in the library"), { target: { value: "Proof" } });
    fireEvent.change(screen.getByLabelText("File"), { target: { files: [pdf("proof.pdf")] } });
    provider.failNext = new DieOperationError("FILE_TYPE");
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("must really be the type its name says");
  });

  it("archives a version with a reason and can show archived files", async () => {
    const provider = designer(new FakeDieProvider());
    provider.attachments = [testAttachment()];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    await openDetails();
    fireEvent.click(await screen.findByRole("button", { name: "Archive file" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Archive file" })[0] as HTMLElement); // the form's submit comes before the list
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason.");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Superseded" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Archive file" })[0] as HTMLElement); // the form's submit comes before the list
    expect(await screen.findByText("No files yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Show archived files"));
    expect(await screen.findByRole("button", { name: "Restore file" })).toBeInTheDocument();
    expect(provider.calls.find((call) => call.name === "setAttachmentArchived")).toMatchObject({ input: { archived: true, reason: "Superseded", expectedVersion: 1 } });
  });

  it("offers no upload on an archived die", async () => {
    const provider = designer(new FakeDieProvider());
    provider.dies = [testRecord({ archived: true })];
    renderAt("/dies", <DieLibraryPage provider={provider} />);
    fireEvent.click(await screen.findByLabelText("Show archived"));
    await openDetails();
    expect(screen.queryByRole("button", { name: "Add file" })).not.toBeInTheDocument();
  });
});

