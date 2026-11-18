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
});
