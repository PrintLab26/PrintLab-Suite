import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { CoatingProductsPage } from "./CoatingProductsPage";
import type { CoatingProvider } from "./infrastructure/coatingAdhesiveAdapter";

describe("coating and adhesive products", () => {
  it("warns at the container threshold but does not invent missing stock", async () => {
    const provider: CoatingProvider = { list: vi.fn().mockResolvedValue([
      { id: "p", version: 1, displayName: "Low", location: "A", lowStockCount: 12, kilogramsPerContainer: 5, archived: false, fullContainerCount: 12 },
      { id: "q", version: 1, displayName: "Unknown", location: "B", lowStockCount: 12, kilogramsPerContainer: 5, archived: false, fullContainerCount: null },
    ]), save: vi.fn(), archive: vi.fn() };
    render(<MemoryRouter><I18nProvider><CoatingProductsPage adapter={provider} /></I18nProvider></MemoryRouter>);
    const low = (await screen.findByText("Low")).closest("article");
    const unknown = screen.getByText("Unknown").closest("article");
    if (!low || !unknown) throw new Error("Missing product card");
    expect(within(low).getByRole("status")).toHaveTextContent("Low stock");
    expect(within(low).getByText("Total weight: 60 kg")).toBeInTheDocument();
    expect(within(unknown).getByText("Not recorded")).toBeInTheDocument();
    expect(within(unknown).queryByRole("status")).not.toBeInTheDocument();
  });
  it("creates and searches products with fixed container weight", async () => {
    const user = userEvent.setup();
    const save = vi.fn().mockResolvedValue(undefined);
    const provider: CoatingProvider = { list: vi.fn().mockResolvedValue([{ id: "p", version: 1, displayName: "Demo varnish", location: "A1", lowStockCount: 2, kilogramsPerContainer: 5, archived: false, fullContainerCount: 15 }]), save, archive: vi.fn() };
    render(<MemoryRouter><I18nProvider><CoatingProductsPage manage adapter={provider} /></I18nProvider></MemoryRouter>);
    expect(await screen.findByText("Demo varnish")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByText("Total weight: 75 kg")).toBeInTheDocument();
    expect(screen.queryByText(/Low stock$/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Search products"), "missing");
    expect(screen.queryByText("Demo varnish")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add product" }));
    expect(screen.getByRole("dialog", { name: "Add product" })).toBeInTheDocument();
    const form = screen.getByRole("heading", { name: "Add product" }).closest("form");
    if (!form) throw new Error("Missing form");
    await user.type(within(form).getByLabelText("Display name"), "Demo adhesive");
    await user.type(within(form).getByLabelText("Storage location"), "B1");
    await user.type(within(form).getByLabelText("Kilograms per container"), "5");
    await user.click(within(form).getByRole("button", { name: "Save product" }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ displayName: "Demo adhesive", kilogramsPerContainer: 5, location: "B1" }));
  });
});
