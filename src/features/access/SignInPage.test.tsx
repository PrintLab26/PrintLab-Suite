import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";

const adapter = vi.hoisted(() => ({
  signInWithUsername: vi.fn(),
  completePasswordRecovery: vi.fn(),
  listVerifiedTotpFactors: vi.fn(),
  enrollTotp: vi.fn(),
  enrollRecoveryTotp: vi.fn(),
  verifyTotp: vi.fn(),
  verifyRecoveryTotp: vi.fn(),
  confirmMfaRecoveryFactor: vi.fn(),
  completeMfaRecovery: vi.fn(),
}));

vi.mock("./infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    signInWithUsername = adapter.signInWithUsername;
    completePasswordRecovery = adapter.completePasswordRecovery;
    listVerifiedTotpFactors = adapter.listVerifiedTotpFactors;
    enrollTotp = adapter.enrollTotp;
    enrollRecoveryTotp = adapter.enrollRecoveryTotp;
    verifyTotp = adapter.verifyTotp;
    verifyRecoveryTotp = adapter.verifyRecoveryTotp;
    confirmMfaRecoveryFactor = adapter.confirmMfaRecoveryFactor;
    completeMfaRecovery = adapter.completeMfaRecovery;
  },
}));

import { SignInPage } from "./SignInPage";
import { AccountStatusContext } from "./accountStatusContext";

function renderPage() {
  render(<MemoryRouter><I18nProvider><SignInPage /></I18nProvider></MemoryRouter>);
}

it("allows password-only ordinary sign-in without starting MFA", async () => {
  adapter.signInWithUsername.mockResolvedValue({ recoveryRequired: false, requiresMfa: false, assuranceLevel: "aal1" });
  adapter.listVerifiedTotpFactors.mockClear();
  const user = userEvent.setup(); renderPage();
  await user.type(screen.getByLabelText("Username"), "operator");
  await user.type(screen.getByLabelText("Password"), "a sufficiently long password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("heading", { name: "Named session verified" })).toBeInTheDocument();
  expect(adapter.listVerifiedTotpFactors).not.toHaveBeenCalled();
});

describe("password recovery sign-in", () => {
  it("creates no ordinary session and requires a fresh sign-in after replacement", async () => {
    const user = userEvent.setup();
    adapter.signInWithUsername.mockResolvedValue({
      recoveryRequired: true,
      recoveryKind: "password",
      recoveryCapability: "one-use-capability",
      recoveryExpiresAt: "2026-11-19T10:30:00.000Z",
    });
    adapter.completePasswordRecovery.mockResolvedValue(undefined);
    renderPage();

    await user.type(screen.getByLabelText("Username"), "operator");
    await user.type(screen.getByLabelText("Password"), "temporary-password-value");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Create a new password" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("New password"), "violet crane measures seven quiet windows");
    await user.type(screen.getByLabelText("Confirm new password"), "violet crane measures seven quiet windows");
    await user.click(screen.getByRole("button", { name: "Save new password" }));

    await waitFor(() => {
      expect(adapter.completePasswordRecovery).toHaveBeenCalledWith(
        "one-use-capability",
        "violet crane measures seven quiet windows",
      );
    });
    expect(await screen.findByRole("heading", { name: "Password changed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Return to sign in" })).toBeInTheDocument();
  });
});

describe("MFA recovery sign-in", () => {
  async function signIn(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("Username"), "operator");
    await user.type(screen.getByLabelText("Password"), "a sufficiently long password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
  }

  it("enrolls and verifies a replacement when no factor remains", async () => {
    const user = userEvent.setup();
    adapter.signInWithUsername.mockResolvedValue({ recoveryRequired: true, recoveryKind: "mfa", recoveryCaseId: "case-one", remainingFactorRequired: false });
    adapter.enrollRecoveryTotp.mockResolvedValue({ factorId: "replacement-one", qrCode: "data:image/svg+xml,test", secret: "synthetic" });
    adapter.verifyRecoveryTotp.mockResolvedValue(undefined);
    adapter.completeMfaRecovery.mockResolvedValue(undefined);
    renderPage();
    await signIn(user);
    expect(await screen.findByRole("heading", { name: "Set up the replacement authenticator" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("heading", { name: "Authenticator replaced" })).toBeInTheDocument();
    expect(adapter.completeMfaRecovery).toHaveBeenCalledWith("case-one", "replacement-one");
  });

  it("requires the remaining factor before enrolling its replacement", async () => {
    const user = userEvent.setup();
    adapter.signInWithUsername.mockResolvedValue({ recoveryRequired: true, recoveryKind: "mfa", recoveryCaseId: "case-two", remainingFactorRequired: true });
    adapter.listVerifiedTotpFactors.mockResolvedValue([{ id: "remaining" }]);
    adapter.enrollRecoveryTotp.mockResolvedValue({ factorId: "replacement-two", qrCode: "data:image/svg+xml,test", secret: "synthetic" });
    adapter.verifyRecoveryTotp.mockResolvedValue(undefined);
    adapter.confirmMfaRecoveryFactor.mockResolvedValue(undefined);
    adapter.completeMfaRecovery.mockResolvedValue(undefined);
    renderPage();
    await signIn(user);
    expect(await screen.findByRole("heading", { name: "Verify your remaining authenticator" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("heading", { name: "Set up the replacement authenticator" })).toBeInTheDocument();
    expect(adapter.confirmMfaRecoveryFactor).toHaveBeenCalledWith("case-two");
    await user.type(screen.getByLabelText("Authenticator code"), "654321");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("heading", { name: "Authenticator replaced" })).toBeInTheDocument();
    expect(adapter.completeMfaRecovery).toHaveBeenCalledWith("case-two", "replacement-two");
  });
});

describe("links after sign-in (D-208)", () => {
  it("sends an account without user management to Home", async () => {
    adapter.signInWithUsername.mockResolvedValue({ recoveryRequired: false, requiresMfa: false, assuranceLevel: "aal1" });
    renderPage();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Username" }), "test.operator");
    await user.type(screen.getByLabelText("Password"), "violet crane measures seven quiet windows");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("link", { name: "Go to Home" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: "Open access management" })).not.toBeInTheDocument();
  });

  async function completeSignIn(account: { permissionCodes: string[]; isOwner: boolean }) {
    adapter.signInWithUsername.mockResolvedValue({ recoveryRequired: false, requiresMfa: false, assuranceLevel: "aal1" });
    const signedIn = { username: "someone", displayName: "Someone", assuranceLevel: "aal1", sessionReference: "s", ...account };
    render(
      <MemoryRouter><I18nProvider>
        <AccountStatusContext.Provider value={{ status: { kind: "signed-in", account: signedIn }, adapter: null, refresh: () => Promise.resolve(), markSignedOut: () => undefined }}>
          <SignInPage />
        </AccountStatusContext.Provider>
      </I18nProvider></MemoryRouter>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Username" }), "someone");
    await user.type(screen.getByLabelText("Password"), "violet crane measures seven quiet windows");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
  }

  it("offers access management, but not the owner pack, to a user manager who is not the owner", async () => {
    await completeSignIn({ permissionCodes: ["users.manage"], isOwner: false });
    expect(await screen.findByRole("link", { name: "Open access management" })).toHaveAttribute("href", "/access-management");
    expect(screen.queryByRole("link", { name: "Manage owner recovery pack" })).not.toBeInTheDocument();
  });

  it("offers the owner recovery pack to the designated owner only (D-209)", async () => {
    await completeSignIn({ permissionCodes: ["users.manage"], isOwner: true });
    expect(await screen.findByRole("link", { name: "Manage owner recovery pack" })).toHaveAttribute("href", "/owner-security");
  });
});
