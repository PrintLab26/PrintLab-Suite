import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { InventoryHistoryPage } from "./InventoryHistoryPage";

const mocks = vi.hoisted(() => ({ calls: [] as [string, ...unknown[]][], rpc: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({
  getSupabaseBrowserClient: () => ({
    from: (table: string) => {
      const query = {
        select: (value: string) => { mocks.calls.push(["select", table, value]); return query; },
        eq: (key: string, value: string) => { mocks.calls.push(["eq", key, value]); return query; },
        gte: (key: string, value: string) => { mocks.calls.push(["gte", key, value]); return query; },
        lt: (key: string, value: string) => { mocks.calls.push(["lt", key, value]); return query; },
        in: () => Promise.resolve({ data: [], error: null }),
        order: () => query,
        range: (start: number, end: number) => {
          mocks.calls.push(["range", start, end]);
          const rows = Array.from({ length: start === 0 ? 21 : 1 }, (_, index) => ({
            id: start + index + 1, occurred_at: "2026-11-23T10:00:00Z", product_id: "p",
            movement_type: "receive", item_count_delta: 1, before_count: 0, after_count: 1,
            metres_per_roll: 4000, metre_delta: 4000, kilogram_delta: null,
            reason_code: null, reason_note: null, actor_user_id: "actor", actor_context: "named_user",
          }));
          return Promise.resolve({ data: rows, error: null });
        },
        then: (resolve: (value: unknown) => void) => Promise.resolve({ data: [{ id: "p", display_name: "Demo", product_kind: "substrate", substrate_specifications: { width_mm: 330 } }], error: null }).then(resolve),
      };
      return query;
    },
    rpc: mocks.rpc,
  }),
}));

describe("read-only movement history", () => {
  beforeEach(() => { mocks.calls.length = 0; mocks.rpc.mockReset().mockResolvedValue({ data: [{ movement_id: 1, display_name: "Demo operator" }], error: null }); });
  it("shows actor names and pages on the server, applying filters", async () => {
    const user = userEvent.setup();
    render(<I18nProvider><InventoryHistoryPage /></I18nProvider>);
    expect(await screen.findByText("Named user · Demo operator")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search products"), "missing");
    expect(screen.queryByRole("option", { name: "Demo · 330 mm" })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Search products"));
    expect(screen.getByRole("option", { name: "Demo · 330 mm" })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(20);
    expect(mocks.rpc).toHaveBeenCalledWith("inventory_history_actor_names", { movement_ids: Array.from({ length: 20 }, (_, i) => i + 1) });
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => { expect(mocks.calls).toContainEqual(["range", 20, 40]); });
    expect(await screen.findAllByRole("article")).toHaveLength(1);
    await user.selectOptions(screen.getByLabelText("Category"), "substrate");
    await user.selectOptions(screen.getByLabelText("Product"), "p");
    await user.selectOptions(screen.getByLabelText("Movement type"), "receive");
    await user.selectOptions(screen.getByLabelText("Reason"), "missed_scan");
    await user.type(screen.getByLabelText("From date"), "2026-11-01");
    await user.type(screen.getByLabelText("To date"), "2026-11-23");
    await waitFor(() => {
      expect(mocks.calls).toContainEqual(["eq", "product_id", "p"]);
      expect(mocks.calls).toContainEqual(["eq", "material_products.product_kind", "substrate"]);
      expect(mocks.calls).toContainEqual(["eq", "movement_type", "receive"]);
      expect(mocks.calls).toContainEqual(["eq", "reason_code", "missed_scan"]);
      expect(mocks.calls.some(call => call[0] === "gte")).toBe(true);
      expect(mocks.calls.some(call => call[0] === "lt")).toBe(true);
    });
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Export history CSV" })).toHaveAttribute("href", expect.stringContaining("product=p&category=substrate&type=receive&reason=missed_scan&from=2026-11-01&to=2026-11-23"));
    const first = screen.getAllByRole("article")[0];
    if (!first) throw new Error("Missing history row");
    expect(within(first).queryByRole("button")).not.toBeInTheDocument();
  });
});
