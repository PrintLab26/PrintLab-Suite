import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";

const adapter = vi.hoisted(() => ({
  signInWithUsername: vi.fn(),
  completePasswordRecovery: vi.fn(),
}));

vi.mock("./infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    signInWithUsername = adapter.signInWithUsername;
    completePasswordRecovery = adapter.completePasswordRecovery;
  },
}));

import { SignInPage } from "./SignInPage";

function renderPage() {
  render(<MemoryRouter><I18nProvider><SignInPage /></I18nProvider></MemoryRouter>);
}

describe("password recovery sign-in", () => {
  it("creates no ordinary session and requires a fresh sign-in after replacement", async () => {
    const user = userEvent.setup();
    adapter.signInWithUsername.mockResolvedValue({
      recoveryRequired: true,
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
