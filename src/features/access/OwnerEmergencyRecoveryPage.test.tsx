import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { OwnerEmergencyRecoveryPage } from "./OwnerEmergencyRecoveryPage";

const startOwnerBreakGlass = vi.fn();
const completeOwnerBreakGlassPassword = vi.fn();
vi.mock("./infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    startOwnerBreakGlass = startOwnerBreakGlass;
    completeOwnerBreakGlassPassword = completeOwnerBreakGlassPassword;
  },
}));

describe("owner emergency recovery", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("clears the one-time key and advances only after successful pack consumption", async () => {
    startOwnerBreakGlass.mockResolvedValue({ capability: "synthetic-capability", expiresAt: "2026-11-19T16:00:00Z" });
    render(<MemoryRouter><I18nProvider><OwnerEmergencyRecoveryPage /></I18nProvider></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "owner" } });
    fireEvent.change(screen.getByLabelText("Pack identifier"), { target: { value: "PLS-001122334455667788" } });
    fireEvent.change(screen.getByLabelText("One-time recovery key"), { target: { value: `PLS-RK-${"a".repeat(43)}` } });
    fireEvent.click(screen.getByRole("button", { name: "Consume pack and start recovery" }));
    await waitFor(() => { expect(startOwnerBreakGlass).toHaveBeenCalledTimes(1); });
    expect(await screen.findByLabelText("New password")).toBeInTheDocument();
    expect(screen.queryByLabelText("One-time recovery key")).not.toBeInTheDocument();
  });

  it("uses the same generic public error for rejected recovery", async () => {
    startOwnerBreakGlass.mockRejectedValue(new Error("synthetic rejection"));
    render(<MemoryRouter><I18nProvider><OwnerEmergencyRecoveryPage /></I18nProvider></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "owner" } });
    fireEvent.change(screen.getByLabelText("Pack identifier"), { target: { value: "PLS-001122334455667788" } });
    fireEvent.change(screen.getByLabelText("One-time recovery key"), { target: { value: `PLS-RK-${"a".repeat(43)}` } });
    fireEvent.click(screen.getByRole("button", { name: "Consume pack and start recovery" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Recovery could not continue");
  });
});
