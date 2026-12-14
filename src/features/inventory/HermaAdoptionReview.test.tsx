import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { HermaAdoptionReview } from "./HermaAdoptionReview";
import type { HermaOfflineDraft } from "./hermaOfflineStore";

const mocks = vi.hoisted(() => ({ from: vi.fn(), products: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ from: mocks.from }) }));
vi.mock("./infrastructure/supabaseInventoryAdapter", () => ({ SupabaseInventoryAdapter: class { listSubstrateProducts = mocks.products; } }));

it("shows current product and order details and requires a reason before adoption", async () => {
  mocks.products.mockResolvedValue([{ id: "p", displayName: "TEST ONLY material", widthMm: 330, version: 2 }]);
  mocks.from.mockImplementation((name: string) => ({ select: () => Promise.resolve({ data: name === "inventory_orders" ? [{ id: "order", product_id: "p", ordered_count: 3, received_count: 1, ordered_metres_per_roll: 4000, version: 4, supplier_reference: "TEST ONLY", is_closed: false }] : [{ barcode: "0000000000000", is_active: true, version: 3 }], error: null }) }));
  const draft: HermaOfflineDraft = { status: "review", capture: { draftId: "draft", preparationId: "prep", userId: "operator", sessionId: "session", capturedAt: "2026-12-10T00:00:00Z", barcode: "0000000000000", productId: "p", widthMm: 330, productVersion: 2, mappingVersion: 3, orderId: "order", orderVersion: 4, varianceReason: "extra", rows: [{ metres: 4000, count: 3, orderedCount: 2 }] } };
  const onAdopt = vi.fn(); const user = userEvent.setup();
  render(<I18nProvider><HermaAdoptionReview drafts={[draft]} busy={false} onAdopt={onAdopt} onCancel={vi.fn()} /></I18nProvider>);
  expect(await screen.findByText(/TEST ONLY material · 330 mm/)).toBeInTheDocument();
  expect(screen.getByText(/TEST ONLY · 2 × 4000 m/)).toBeInTheDocument();
  expect(screen.getByText(/Reported operator and capture time \(not verified\)/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Adopt and confirm" })).toBeDisabled();
  await user.type(screen.getByLabelText("Adoption reason"), "reviewed");
  await user.click(screen.getByRole("button", { name: "Adopt and confirm" }));
  expect(onAdopt).toHaveBeenCalledWith("draft", "reviewed");
});

it("shows a new-width proposal to an authorized reviewer before allowing confirmation", async () => {
  mocks.products.mockResolvedValue([{ id: "base", displayName: "TEST ONLY base", widthMm: 330, version: 1, supplierManufacturer: "TEST", supplierProductCode: "TEST-1" }]);
  mocks.from.mockImplementation((name: string) => ({ select: () => Promise.resolve({ data: name === "inventory_orders" ? [] : [{ barcode: "0000000000000", is_active: true, version: 1 }], error: null }) }));
  const proposal = { displayName: "TEST ONLY new width", supplierManufacturer: "TEST", supplierProductCode: "TEST-1", reportingGroup: "", storageLocation: "TEST", lowStockCount: 2, technicalNotes: "", materialFamily: "", appearance: "", thicknessMicrometres: null, grammageGPerM2: null, treatmentSpecification: "", coreDiameterMm: null, faceMaterialCode: "", adhesiveCode: "", linerCode: "" };
  const draft: HermaOfflineDraft = { status: "review", capture: { draftId: "draft", preparationId: "prep", userId: "operator", sessionId: "session", capturedAt: "2026-12-10T00:00:00Z", barcode: "0000000000000", productId: "", widthMm: 333, productVersion: 0, mappingVersion: 1, orderId: null, orderVersion: null, varianceReason: null, newProduct: proposal, rows: [{ metres: 4000, count: 2, orderedCount: 0 }] } };
  const onAdopt = vi.fn(); const user = userEvent.setup();
  render(<I18nProvider><HermaAdoptionReview drafts={[draft]} busy={false} onAdopt={onAdopt} onCancel={vi.fn()} /></I18nProvider>);
  expect(await screen.findByText(/New product creation requires product-management permission/)).toBeInTheDocument();
  expect(screen.getAllByText("TEST").length).toBeGreaterThan(0);
  expect(screen.getByText("TEST-1")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Adoption reason"), "reviewed");
  await user.click(screen.getByRole("button", { name: "Adopt and confirm" }));
  expect(onAdopt).toHaveBeenCalledWith("draft", "reviewed");
});

it("requires a reason to cancel a draft whose product has changed", async () => {
  mocks.products.mockResolvedValue([{ id: "p", displayName: "TEST ONLY material", widthMm: 330, version: 3 }]);
  mocks.from.mockImplementation((name: string) => ({ select: () => Promise.resolve({ data: name === "inventory_orders" ? [] : [{ barcode: "0000000000000", is_active: true, version: 1 }], error: null }) }));
  const draft: HermaOfflineDraft = { status: "review", capture: { draftId: "draft", preparationId: "prep", userId: "operator", sessionId: "session", capturedAt: "2026-12-10T00:00:00Z", barcode: "0000000000000", productId: "p", widthMm: 330, productVersion: 2, mappingVersion: 1, orderId: null, orderVersion: null, varianceReason: null, rows: [{ metres: 4000, count: 1, orderedCount: 0 }] } };
  const cancel = vi.fn(); const user = userEvent.setup();
  render(<I18nProvider><HermaAdoptionReview drafts={[draft]} busy={false} onAdopt={vi.fn()} onCancel={cancel} /></I18nProvider>);
  expect(await screen.findByText(/Cancel the old draft before preparing a new receipt/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Cancel conflicted draft" })).toBeDisabled();
  await user.type(screen.getByLabelText("Adoption reason"), "TEST ONLY conflict");
  await user.click(screen.getByRole("button", { name: "Cancel conflicted draft" }));
  expect(cancel).toHaveBeenCalledWith("draft", "TEST ONLY conflict");
  expect(screen.getByRole("button", { name: "Adopt and confirm" })).toBeDisabled();
});
