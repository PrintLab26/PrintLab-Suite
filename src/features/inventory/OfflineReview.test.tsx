import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { OfflineReview } from "./OfflineReview";

const mocks = vi.hoisted(() => ({ list: vi.fn(), update: vi.fn(), rpc: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("./offlineStore", () => ({ listOfflineMovements: mocks.list, updateOfflineMovement: mocks.update, offlineCapture: (item: unknown) => item }));

it("requires explicit confirmation and retains a movement when cancellation is uncertain", async () => {
  const item = { operationId: "synthetic-operation", productName: "Synthetic", action: "pick", count: 1, capturedAt: "2026-11-30", userId: "actor" };
  mocks.list.mockResolvedValue([item]); mocks.update.mockResolvedValue(undefined);
  mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "offline" } }).mockResolvedValueOnce({ data: { status: "cancelled" }, error: null });
  const user = userEvent.setup(); render(<I18nProvider><OfflineReview /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Review cancellation" }));
  expect(mocks.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("remains on this device");
  expect(mocks.update).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ operationId: item.operationId, syncStatus: "cancelled" }));
});
