import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { OwnerSecurityPage } from "./OwnerSecurityPage";

const getStatus = vi.fn();
const generate = vi.fn();
vi.mock("./infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    getOwnerBreakGlassStatus = getStatus;
    generateOwnerBreakGlassPack = generate;
  },
}));

describe("owner pack replacement", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getStatus.mockResolvedValue({ packIdentifier: "PLS-OLDPACK01" });
  });
  it("warns before replacement and clears the old active identifier", async () => {
    generate.mockResolvedValue({ packId: "fake", packIdentifier: "PLS-NEWPACK01", recoveryKey: "fake-key" });
    render(<I18nProvider><OwnerSecurityPage /></I18nProvider>);
    expect(await screen.findByText(/immediately invalidates the current pack/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Replace pack" }));
    expect(await screen.findByText("PLS-NEWPACK01")).toBeInTheDocument();
    expect(screen.queryByText("PLS-OLDPACK01")).not.toBeInTheDocument();
  });
  it("does not display the previous pack as active after an uncertain response", async () => {
    generate.mockRejectedValue(new Error("uncertain"));
    render(<I18nProvider><OwnerSecurityPage /></I18nProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Replace pack" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("PLS-OLDPACK01")).not.toBeInTheDocument();
    expect(screen.getByText(/Pack status is unknown/)).toBeInTheDocument();
  });
});
