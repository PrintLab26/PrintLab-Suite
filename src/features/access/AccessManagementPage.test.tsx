import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";

const adapter = vi.hoisted(() => ({
  listManagedUsers: vi.fn(),
  listPermissionDefinitions: vi.fn(),
  listUserSessions: vi.fn(),
  revokeUserSessions: vi.fn(),
  setManagedUserActive: vi.fn(),
  replaceManagedUserPermissions: vi.fn(),
  createManagedUser: vi.fn(),
  startPasswordReset: vi.fn(),
  listManagedMfaFactors: vi.fn(),
  startMfaRecovery: vi.fn(),
}));

vi.mock("./infrastructure/supabaseAccessAdapter", () => {
  class AccessManagementError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  }
  return {
    AccessManagementError,
    SupabaseAccessAdapter: class {
      listManagedUsers = adapter.listManagedUsers;
      listPermissionDefinitions = adapter.listPermissionDefinitions;
      listUserSessions = adapter.listUserSessions;
      revokeUserSessions = adapter.revokeUserSessions;
      setManagedUserActive = adapter.setManagedUserActive;
      replaceManagedUserPermissions = adapter.replaceManagedUserPermissions;
      createManagedUser = adapter.createManagedUser;
      startPasswordReset = adapter.startPasswordReset;
      listManagedMfaFactors = adapter.listManagedMfaFactors;
      startMfaRecovery = adapter.startMfaRecovery;
    },
  };
});

import { AccessManagementPage } from "./AccessManagementPage";
import { AccessManagementError } from "./infrastructure/supabaseAccessAdapter";

const owner = {
  userReference: "owner-id",
  username: "owner",
  displayName: "Project Owner",
  contactEmail: null,
  isActive: true,
  permissionCodes: ["users.manage"],
  activeSessionCount: 1,
};
const operator = {
  userReference: "operator-id",
  username: "operator",
  displayName: "Print Operator",
  contactEmail: null,
  isActive: true,
  permissionCodes: [],
  activeSessionCount: 0,
};

function renderPage() {
  adapter.listManagedUsers.mockResolvedValue([owner, operator]);
  adapter.listPermissionDefinitions.mockResolvedValue([
    { code: "users.manage", description: "Manage Suite users." },
    { code: "audit.view", description: "View audit records." },
  ]);
  render(<I18nProvider><AccessManagementPage /></I18nProvider>);
}

describe("protected access management", () => {
  it("requires explicit identification of the lost factor and verification method", async () => {
    const user = userEvent.setup();
    adapter.listManagedMfaFactors.mockResolvedValue([{ id: "factor-one", friendlyName: "Phone", createdAt: "2026-11-19T10:00:00Z" }]);
    adapter.startMfaRecovery.mockResolvedValue({ remainingFactorRequired: false });
    renderPage();
    const operatorCard = (await screen.findByText("Print Operator")).closest("article");
    if (!operatorCard) throw new Error("Operator card was not rendered.");
    await user.click(within(operatorCard).getByRole("button", { name: "Recover lost authenticator" }));
    const dialog = await screen.findByRole("dialog", { name: "Recover authenticator for Print Operator" });
    expect(dialog).toHaveFocus();
    const confirm = within(dialog).getByRole("button", { name: "Revoke factor and start recovery" });
    expect(confirm).toBeDisabled();
    await user.click(within(dialog).getByLabelText(/Phone/));
    expect(confirm).toBeDisabled();
    await user.click(within(dialog).getByLabelText("By calling the known phone number"));
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => { expect(adapter.startMfaRecovery).toHaveBeenCalledWith("operator-id", "factor-one", "known_phone"); });
  });

  it("warns that sessions may have been revoked if recovery status is uncertain", async () => {
    const user = userEvent.setup();
    adapter.listManagedMfaFactors.mockResolvedValue([{ id: "factor-one", friendlyName: "Phone", createdAt: "2026-11-19T10:00:00Z" }]);
    adapter.startMfaRecovery.mockRejectedValue(new AccessManagementError("MFA_RECOVERY_STATUS_UNCERTAIN"));
    renderPage();
    const operatorCard = (await screen.findByText("Print Operator")).closest("article");
    if (!operatorCard) throw new Error("Operator card was not rendered.");
    await user.click(within(operatorCard).getByRole("button", { name: "Recover lost authenticator" }));
    const dialog = await screen.findByRole("dialog", { name: "Recover authenticator for Print Operator" });
    await user.click(within(dialog).getByLabelText(/Phone/));
    await user.click(within(dialog).getByLabelText("In person"));
    await user.click(within(dialog).getByRole("button", { name: "Revoke factor and start recovery" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("sessions may have been revoked");
    expect(within(dialog).queryByText(/Nothing was changed/)).not.toBeInTheDocument();
  });
  it("creates a named user through the protected adapter", async () => {
    const user = userEvent.setup();
    adapter.createManagedUser.mockResolvedValue("new-user-id");
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Create user" }));
    const dialog = screen.getByRole("dialog", { name: "Create a named user" });
    const usernameInput = within(dialog).getByLabelText("Username");
    expect(usernameInput).toHaveFocus();
    await user.type(usernameInput, "new.operator");
    await user.type(within(dialog).getByLabelText("Display name"), "New Operator");
    await user.type(within(dialog).getByLabelText("Initial password"), "violet crane measures seven quiet windows");
    await user.type(within(dialog).getByLabelText("Confirm password"), "violet crane measures seven quiet windows");
    await user.click(within(dialog).getByLabelText(/audit\.view/i));
    await user.click(within(dialog).getByRole("button", { name: "Create user" }));

    await waitFor(() => {
      expect(adapter.createManagedUser).toHaveBeenCalledWith({
        username: "new.operator",
        displayName: "New Operator",
        contactEmail: "",
        password: "violet crane measures seven quiet windows",
        permissionCodes: ["audit.view"],
      });
    });
  });

  it("keeps a password-confirmation error visible inside the creation dialog", async () => {
    const user = userEvent.setup();
    adapter.createManagedUser.mockClear();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Create user" }));
    const dialog = screen.getByRole("dialog", { name: "Create a named user" });
    await user.type(within(dialog).getByLabelText("Username"), "new.operator");
    await user.type(within(dialog).getByLabelText("Display name"), "New Operator");
    await user.type(within(dialog).getByLabelText("Initial password"), "violet crane measures seven quiet windows");
    await user.type(within(dialog).getByLabelText("Confirm password"), "different phrase with enough characters");
    await user.click(within(dialog).getByRole("button", { name: "Create user" }));

    expect(within(dialog).getByRole("alert")).toHaveTextContent("The two password entries do not match.");
    expect(adapter.createManagedUser).not.toHaveBeenCalled();
  });

  it("saves independently selected permissions through the protected adapter", async () => {
    const user = userEvent.setup();
    adapter.replaceManagedUserPermissions.mockResolvedValue(undefined);
    renderPage();

    const operatorCard = (await screen.findByText("Print Operator")).closest("article");
    if (!operatorCard) throw new Error("Operator card was not rendered.");
    await user.click(within(operatorCard).getByRole("button", { name: "Edit permissions" }));
    const dialog = screen.getByRole("dialog", { name: "Permissions for Print Operator" });
    await user.click(within(dialog).getByLabelText(/audit\.view/i));
    await user.click(within(dialog).getByRole("button", { name: "Save permissions" }));

    await waitFor(() => {
      expect(adapter.replaceManagedUserPermissions).toHaveBeenCalledWith("operator-id", ["audit.view"]);
    });
  });

  it("explains a database-enforced self-deactivation lockout", async () => {
    const user = userEvent.setup();
    adapter.setManagedUserActive.mockRejectedValue(
      new AccessManagementError("OWNER_SELF_DEACTIVATION_DENIED"),
    );
    renderPage();

    const ownerCard = (await screen.findByText("Project Owner")).closest("article");
    if (!ownerCard) throw new Error("Owner card was not rendered.");
    await user.click(within(ownerCard).getByRole("button", { name: "Deactivate user" }));
    const dialog = screen.getByRole("alertdialog", { name: "Deactivate this user?" });
    await user.click(within(dialog).getByRole("button", { name: "Deactivate user" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You cannot deactivate your own owner account",
    );
  });

  it("reveals a reset password once after direct identity verification", async () => {
    const user = userEvent.setup();
    adapter.startPasswordReset.mockResolvedValue({
      temporaryPassword: "PLS-one-time-test-value",
      expiresAt: "2026-11-20T08:00:00.000Z",
    });
    renderPage();

    const operatorCard = (await screen.findByText("Print Operator")).closest("article");
    if (!operatorCard) throw new Error("Operator card was not rendered.");
    await user.click(within(operatorCard).getByRole("button", { name: "Reset password" }));
    const dialog = screen.getByRole("dialog", { name: "Reset password for Print Operator" });
    await user.click(within(dialog).getByLabelText("By calling the known phone number"));
    await user.click(within(dialog).getByRole("button", { name: "Reset password" }));

    expect(await within(dialog).findByLabelText("Temporary password")).toHaveTextContent("PLS-one-time-test-value");
    expect(adapter.startPasswordReset).toHaveBeenCalledWith("operator-id", "known_phone");
    await user.click(within(dialog).getByRole("button", { name: "I have delivered it — close" }));
    expect(screen.queryByText("PLS-one-time-test-value")).not.toBeInTheDocument();
  });
});
