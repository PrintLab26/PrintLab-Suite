import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { ReceiveForm } from "./ReceiveForm";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({
  getSupabaseBrowserClient: () => ({
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        then: (resolve: (value: unknown) => void) => Promise.resolve({ data: [{ id: "order", ordered_count: 12, received_count: 0, ordered_metres_per_roll: 4000, expected_delivery_date: "2026-11-24", supplier_reference: "DEMO" }], error: null }).then(resolve),
      };
      return query;
    },
    rpc: mocks.rpc,
  }),
}));

describe("online receive confirmation", () => {
  it("shows the variance and retries an uncertain result with the same operation id", async () => {
    const user = userEvent.setup();
    const complete = vi.fn();
    const close = vi.fn();
    mocks.rpc.mockReset().mockResolvedValueOnce({ error: new Error("network") }).mockResolvedValueOnce({ error: null });
    render(<I18nProvider><ReceiveForm modal productId="product" name="DEMO · 330 mm" location="A" kind="substrate" onClose={close} onComplete={complete} /></I18nProvider>);
    await waitFor(() => { expect(screen.getByRole("option", { name: /DEMO/ })).toBeInTheDocument(); });
    await user.selectOptions(screen.getByLabelText("Pending order (optional)"), "order");
    await user.type(screen.getByLabelText("Actual full items"), "11");
    await user.clear(screen.getByLabelText("Actual metres per roll"));
    await user.type(screen.getByLabelText("Actual metres per roll"), "3000");
    await user.click(screen.getByRole("button", { name: "Review receipt" }));
    expect(screen.getByText(/Receipt differs from order/)).toBeInTheDocument();
    expect(screen.getByText("Stock increase: 33000 m")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm receipt" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("may already have succeeded");
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    fireEvent(screen.getByRole("dialog"), new Event("cancel", { bubbles: true, cancelable: true }));
    expect(close).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm receipt" }));
    await waitFor(() => { expect(complete).toHaveBeenCalledOnce(); });
    expect(mocks.rpc.mock.calls[0]).toEqual(mocks.rpc.mock.calls[1]);
  });
});
