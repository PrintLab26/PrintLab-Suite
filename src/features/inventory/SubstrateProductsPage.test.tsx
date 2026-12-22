import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { SubstrateProductsPage } from "./SubstrateProductsPage";
import type { InventoryProvider, SubstrateProduct } from "./infrastructure/supabaseInventoryAdapter";
import { AccountStatusContext } from "../access/accountStatusContext";

const demoProduct: SubstrateProduct = {
  id: "product-one",
  version: 4,
  displayName: "DEMO PP White",
  supplierManufacturer: "Example Films",
  supplierProductCode: "DEMO-PPW-330",
  reportingGroup: "PP White",
  storageLocation: "DEMO-A1",
  lowStockCount: 3,
  technicalNotes: "FAKE DEVELOPMENT DATA",
  archived: false,
  widthMm: 330,
  materialFamily: "BOPP",
  appearance: "White",
  thicknessMicrometres: 20,
  grammageGPerM2: null,
  treatmentSpecification: "Corona treated",
  coreDiameterMm: 76,
  faceMaterialCode: "",
  adhesiveCode: "",
  linerCode: "",
  stockGroups: [{ id: "group-1", metresPerRoll: 4000, fullRollCount: 2 }, { id: "group-2", metresPerRoll: 3000, fullRollCount: 12 }],
};

function renderPage(manage = false) {
  const saveSubstrateProduct = vi.fn().mockResolvedValue("created-id");
  const setSubstrateProductArchived = vi.fn().mockResolvedValue(5);
  const adapter: InventoryProvider = {
    listSubstrateProducts: vi.fn().mockResolvedValue([demoProduct]),
    saveSubstrateProduct,
    setSubstrateProductArchived,
  };
  render(
    <MemoryRouter>
      <I18nProvider><SubstrateProductsPage manage={manage} adapter={adapter} /></I18nProvider>
    </MemoryRouter>,
  );
  return { saveSubstrateProduct, setSubstrateProductArchived };
}

describe("substrate product records and settings", () => {
  it("shows approved identifying fields without stock-group controls", async () => {
    renderPage();
    const card = (await screen.findByText("DEMO PP White · 330 mm")).closest("article");
    if (!card) throw new Error("Substrate card was not rendered.");
    expect(within(card).getByText("Example Films · DEMO-PPW-330")).toBeInTheDocument();
    expect(within(card).getByText("DEMO-A1")).toBeInTheDocument();
    expect(within(card).getByText("2 rolls × 4000 m")).toBeInTheDocument();
    expect(within(card).getByText("12 rolls × 3000 m")).toBeInTheDocument();
    expect(within(card).getByText("Total rolls: 14")).toBeInTheDocument();
    expect(within(card).getByText("Total length: 44000 m")).toBeInTheDocument();
    expect(within(card).getByText("Total area: 14520 m²")).toBeInTheDocument();
    expect(within(card).queryByText(/Low stock/)).not.toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Receive" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Pick" })).toBeEnabled();
  });

  it("warns when combined rolls reach the threshold and leaves absent groups unknown", async () => {
    const adapter: InventoryProvider = {
      listSubstrateProducts: vi.fn().mockResolvedValue([
        { ...demoProduct, lowStockCount: 14 },
        { ...demoProduct, id: "empty", displayName: "Unknown stock", stockGroups: [] },
      ]),
      saveSubstrateProduct: vi.fn(), setSubstrateProductArchived: vi.fn(),
    };
    render(<MemoryRouter><I18nProvider><SubstrateProductsPage adapter={adapter} /></I18nProvider></MemoryRouter>);
    expect(await screen.findByText(/Low stock/)).toBeInTheDocument();
    const empty = (await screen.findByText("Unknown stock · 330 mm")).closest("article");
    if (!empty) throw new Error("Missing card");
    expect(within(empty).queryByText(/Total rolls/)).not.toBeInTheDocument();
    expect(within(empty).queryByText(/Low stock/)).not.toBeInTheDocument();
  });

  it("creates a substrate master record from the protected settings form", async () => {
    const user = userEvent.setup();
    const adapter = renderPage(true);
    await user.click(await screen.findByRole("button", { name: "Add substrate" }));
    const form = screen.getByRole("heading", { name: "Add substrate product" }).closest("form");
    if (!form) throw new Error("Substrate form was not rendered.");
    await user.type(within(form).getByLabelText("Display name"), "DEMO Paper White");
    await user.type(within(form).getByLabelText("Fixed width (mm)"), "250");
    await user.type(within(form).getByLabelText("Supplier / manufacturer"), "Example Paper");
    await user.type(within(form).getByLabelText("Supplier product code"), "DEMO-PAPER-250");
    await user.type(within(form).getByLabelText("Storage location"), "DEMO-B1");
    await user.click(within(form).getByRole("button", { name: "Save product" }));

    expect(adapter.saveSubstrateProduct).toHaveBeenCalledWith(expect.objectContaining({
      displayName: "DEMO Paper White",
      widthMm: 250,
      supplierManufacturer: "Example Paper",
      supplierProductCode: "DEMO-PAPER-250",
      storageLocation: "DEMO-B1",
      lowStockCount: 0,
    }));
    expect(await screen.findByRole("status")).toHaveTextContent("Substrate product saved.");
  });

  it("opens the catalogue form as a dialog and returns focus when cancelled", async () => {
    const user = userEvent.setup();
    renderPage(true);
    const opener = await screen.findByRole("button", { name: "Add substrate" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Add substrate product" });
    expect(within(dialog).getByLabelText("Display name")).toHaveFocus();
    fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("keeps save errors inside the open dialog", async () => {
    const user = userEvent.setup();
    const adapter: InventoryProvider = {
      listSubstrateProducts: vi.fn().mockResolvedValue([demoProduct]),
      saveSubstrateProduct: vi.fn().mockRejectedValue(new Error("synthetic failure")),
      setSubstrateProductArchived: vi.fn(),
    };
    render(<MemoryRouter><I18nProvider><SubstrateProductsPage manage adapter={adapter} /></I18nProvider></MemoryRouter>);
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit substrate product" });
    await user.click(within(dialog).getByRole("button", { name: "Save product" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });

  it("archives the exact current product version", async () => {
    const user = userEvent.setup();
    const adapter = renderPage(true);
    await user.click(await screen.findByRole("button", { name: "Archive" }));
    expect(adapter.setSubstrateProductArchived).toHaveBeenCalledWith("product-one", 4, true);
  });

  it("links to substrate settings only for accounts that may manage products (D-208)", async () => {
    const adapter: InventoryProvider = {
      listSubstrateProducts: vi.fn().mockResolvedValue([demoProduct]),
      saveSubstrateProduct: vi.fn(),
      setSubstrateProductArchived: vi.fn(),
    };
    const { unmount } = render(<MemoryRouter><I18nProvider><SubstrateProductsPage adapter={adapter} /></I18nProvider></MemoryRouter>);
    expect(await screen.findByText("DEMO PP White · 330 mm")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open substrate settings" })).not.toBeInTheDocument();
    unmount();
    const account = { username: "manager", displayName: "Manager", assuranceLevel: "aal1", sessionReference: "s", permissionCodes: ["inventory.products_manage"], isOwner: false };
    render(
      <MemoryRouter><I18nProvider>
        <AccountStatusContext.Provider value={{ status: { kind: "signed-in", account }, adapter: null, refresh: () => Promise.resolve(), markSignedOut: () => undefined }}>
          <SubstrateProductsPage adapter={adapter} />
        </AccountStatusContext.Provider>
      </I18nProvider></MemoryRouter>,
    );
    expect(await screen.findByRole("link", { name: "Open substrate settings" })).toHaveAttribute("href", "/inventory/substrates/settings");
  });
});
