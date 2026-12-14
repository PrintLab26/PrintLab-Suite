import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";

const mock = vi.hoisted(() => ({
  getProtectedAccessState: vi.fn(), listVerifiedTotpFactors: vi.fn(),
  enrollTotp: vi.fn(), verifyTotp: vi.fn(),
}));
vi.mock("./infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    getProtectedAccessState = mock.getProtectedAccessState;
    listVerifiedTotpFactors = mock.listVerifiedTotpFactors;
    enrollTotp = mock.enrollTotp;
    verifyTotp = mock.verifyTotp;
  },
}));
import { ProtectedAccessGate } from "./ProtectedAccessGate";

function renderGate() {
  render(<MemoryRouter><I18nProvider><ProtectedAccessGate><p>Protected content</p></ProtectedAccessGate></I18nProvider></MemoryRouter>);
}
describe("protected action step-up", () => {
  beforeEach(() => vi.resetAllMocks());
  it("denies access without the permission", async () => {
    mock.getProtectedAccessState.mockResolvedValue("denied");
    renderGate();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(mock.listVerifiedTotpFactors).not.toHaveBeenCalled();
  });
  it("requires a verified authenticator before protected content", async () => {
    mock.getProtectedAccessState.mockResolvedValueOnce("challenge").mockResolvedValueOnce("ready");
    mock.listVerifiedTotpFactors.mockResolvedValue([{ id: "factor", status: "verified" }]);
    mock.verifyTotp.mockResolvedValue(undefined);
    const user = userEvent.setup(); renderGate();
    await user.type(await screen.findByLabelText("Authenticator code"), "123456");
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("Protected content")).toBeInTheDocument();
    expect(mock.verifyTotp).toHaveBeenCalledWith("factor", "123456");
  });
  it("keeps content hidden after an invalid code", async () => {
    mock.getProtectedAccessState.mockResolvedValue("challenge");
    mock.listVerifiedTotpFactors.mockResolvedValue([{ id: "factor", status: "verified" }]);
    mock.verifyTotp.mockRejectedValue(new Error("invalid"));
    const user = userEvent.setup(); renderGate();
    await user.type(await screen.findByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not accepted");
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
  });
  it("offers enrollment when the permitted user has no verified factor", async () => {
    mock.getProtectedAccessState.mockResolvedValue("challenge");
    mock.listVerifiedTotpFactors.mockResolvedValue([]);
    mock.enrollTotp.mockResolvedValue({ factorId: "new-factor", qrCode: "data:image/svg+xml,test", secret: "synthetic" });
    renderGate();
    expect(await screen.findByText("Set up an authenticator")).toBeInTheDocument();
    expect(screen.getByText("synthetic")).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
  });
  it("rechecks permission after verification", async () => {
    mock.getProtectedAccessState.mockResolvedValueOnce("challenge").mockResolvedValueOnce("denied");
    mock.listVerifiedTotpFactors.mockResolvedValue([{ id: "factor", status: "verified" }]);
    mock.verifyTotp.mockResolvedValue(undefined);
    const user = userEvent.setup(); renderGate();
    await user.type(await screen.findByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
  });
});
