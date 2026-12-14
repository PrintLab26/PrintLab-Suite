import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { InventoryHistoryExportPage } from "./InventoryHistoryExportPage";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc }) }));

afterEach(() => { vi.restoreAllMocks(); mocks.rpc.mockReset(); });

it("exports all selected filters only on explicit download", async () => {
  const user = userEvent.setup();
  mocks.rpc.mockResolvedValue({ data: "header\r\nrow", error: null });
  const create = vi.fn().mockReturnValue("blob:synthetic");
  const revoke = vi.fn();
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<MemoryRouter initialEntries={["/inventory/history/export?category=substrate&type=pick&reason=other&from=2026-01-02&to=2026-01-03"]}><I18nProvider><InventoryHistoryExportPage /></I18nProvider></MemoryRouter>);
  expect(mocks.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Download CSV" }));
  await waitFor(() => { expect(mocks.rpc).toHaveBeenCalledOnce(); });
  const [name, filters] = mocks.rpc.mock.calls[0] as [string, Record<string, unknown>];
  expect(name).toBe("export_inventory_history");
  expect(filters).toMatchObject({ p_product: null, p_category: "substrate", p_type: "pick", p_reason: "other", p_from: new Date("2026-01-02T00:00:00").toISOString(), p_to: new Date("2026-01-04T00:00:00").toISOString() });
  expect(typeof filters.p_export_id).toBe("string");
  expect(create).toHaveBeenCalledOnce(); expect(click).toHaveBeenCalledOnce(); expect(revoke).toHaveBeenCalledOnce();
});

it("shows an error and does not download if the server denies export", async () => {
  const user = userEvent.setup();
  mocks.rpc.mockResolvedValue({ data: null, error: { message: "denied" } });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<MemoryRouter><I18nProvider><InventoryHistoryExportPage /></I18nProvider></MemoryRouter>);
  await user.click(screen.getByRole("button", { name: "Download CSV" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be completed");
  expect(click).not.toHaveBeenCalled();
});
