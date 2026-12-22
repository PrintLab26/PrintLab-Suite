import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { ThemeProvider } from "../../shared/theme/ThemeProvider";

const adapter = vi.hoisted(() => ({
  hasStoredSession: vi.fn(),
  onSessionChange: vi.fn(() => () => undefined),
  getMyAccount: vi.fn(),
  signOutCurrent: vi.fn(),
  signOutAll: vi.fn(),
  listMySessions: vi.fn(),
  revokeMySession: vi.fn(),
}));
const offline = vi.hoisted(() => ({ listOfflineMovements: vi.fn() }));

vi.mock("./infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    hasStoredSession = adapter.hasStoredSession;
    onSessionChange = adapter.onSessionChange;
    getMyAccount = adapter.getMyAccount;
    signOutCurrent = adapter.signOutCurrent;
    signOutAll = adapter.signOutAll;
    listMySessions = adapter.listMySessions;
    revokeMySession = adapter.revokeMySession;
  },
}));
vi.mock("../inventory/offlineStore", () => ({ listOfflineMovements: offline.listOfflineMovements }));
vi.mock("../inventory/offlineSync", () => ({ syncOfflineQueue: () => Promise.resolve() }));
vi.mock("../inventory/hermaOfflineSync", () => ({ syncHermaQueue: () => Promise.resolve() }));

import { AppShell } from "../../app/layout/AppShell";
import { MySessionsPage } from "./MySessionsPage";

const operator = {
  username: "test.operator",
  displayName: "Test Operator",
  assuranceLevel: "aal1",
  sessionReference: "session-current",
  permissionCodes: [],
  isOwner: false,
};

function renderShell(path = "/") {
  render(
    <ThemeProvider><I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppShell>
          <Routes>
            <Route path="/" element={<p>Home page</p>} />
            <Route path="/sign-in" element={<p>Sign-in page</p>} />
            <Route path="/account/sessions" element={<MySessionsPage />} />
          </Routes>
        </AppShell>
      </MemoryRouter>
    </I18nProvider></ThemeProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  adapter.hasStoredSession.mockResolvedValue(true);
  adapter.getMyAccount.mockResolvedValue(operator);
  adapter.signOutCurrent.mockResolvedValue(undefined);
  adapter.signOutAll.mockResolvedValue(undefined);
  offline.listOfflineMovements.mockResolvedValue([]);
});

describe("account menu and session state (D-208)", () => {
  it("offers Sign in in the top bar, not in the navigation, when signed out", async () => {
    adapter.hasStoredSession.mockResolvedValue(false);
    renderShell();
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    for (const navigation of screen.getAllByRole("navigation")) {
      expect(within(navigation).queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
    }
  });

  it("shows the signed-in account with My sessions and both sign-out choices", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(await screen.findByRole("button", { name: /Test Operator/ }));
    expect(screen.getByText("@test.operator")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My sessions" })).toHaveAttribute("href", "/account/sessions");
    expect(screen.getByRole("button", { name: "Sign out on this device" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out everywhere" })).toBeInTheDocument();
  });

  it("signs out on this device and goes to sign-in", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(await screen.findByRole("button", { name: /Test Operator/ }));
    await user.click(screen.getByRole("button", { name: "Sign out on this device" }));
    expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
    expect(adapter.signOutCurrent).toHaveBeenCalledOnce();
    expect(adapter.signOutAll).not.toHaveBeenCalled();
  });

  it("asks before signing out everywhere", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(await screen.findByRole("button", { name: /Test Operator/ }));
    await user.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    const confirmation = await screen.findByRole("alertdialog");
    expect(confirmation).toHaveTextContent("every device");
    expect(adapter.signOutAll).not.toHaveBeenCalled();
    await user.click(within(confirmation).getByRole("button", { name: "Sign out everywhere" }));
    await waitFor(() => { expect(adapter.signOutAll).toHaveBeenCalledOnce(); });
  });

  it("warns about unsynchronized offline movements before signing out", async () => {
    const user = userEvent.setup();
    offline.listOfflineMovements.mockResolvedValue([{ operationId: "op-1", syncStatus: undefined }]);
    renderShell();
    await user.click(await screen.findByRole("button", { name: /Test Operator/ }));
    await user.click(screen.getByRole("button", { name: "Sign out on this device" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("not synchronized");
    expect(adapter.signOutCurrent).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Sign out anyway" }));
    await waitFor(() => { expect(adapter.signOutCurrent).toHaveBeenCalledOnce(); });
  });

  it("says the session ended when the database no longer authorizes it", async () => {
    adapter.getMyAccount.mockResolvedValue(null);
    renderShell();
    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has ended");
    expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute("href", "/sign-in");
    expect(adapter.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("does not treat a failed check as an ended session", async () => {
    adapter.getMyAccount.mockRejectedValue(new Error("ACCESS_CONTEXT_UNAVAILABLE"));
    renderShell();
    await waitFor(() => { expect(adapter.getMyAccount).toHaveBeenCalled(); });
    expect(screen.queryByText(/Your session has ended/)).not.toBeInTheDocument();
    expect(adapter.signOutCurrent).not.toHaveBeenCalled();
  });

  it("does not end a session that is still being set up on the sign-in page", async () => {
    adapter.getMyAccount.mockResolvedValue(null);
    renderShell("/sign-in");
    await waitFor(() => { expect(adapter.getMyAccount).toHaveBeenCalled(); });
    expect(screen.queryByText(/Your session has ended/)).not.toBeInTheDocument();
    expect(adapter.signOutCurrent).not.toHaveBeenCalled();
  });

  it("lists my sessions and ends another one without MFA", async () => {
    const user = userEvent.setup();
    adapter.listMySessions.mockResolvedValue([
      { sessionReference: "session-current", createdAt: "2026-12-22T08:00:00Z", lastRefreshedAt: "2026-12-22T09:00:00Z", assuranceLevel: "aal1", isCurrent: true, isRevoked: false },
      { sessionReference: "session-phone", createdAt: "2026-12-21T08:00:00Z", lastRefreshedAt: null, assuranceLevel: "aal2", isCurrent: false, isRevoked: false },
      { sessionReference: "session-old", createdAt: "2026-12-20T08:00:00Z", lastRefreshedAt: null, assuranceLevel: "aal1", isCurrent: false, isRevoked: true },
    ]);
    adapter.revokeMySession.mockResolvedValue(undefined);
    renderShell("/account/sessions");
    expect(await screen.findByText(/This device/)).toBeInTheDocument();
    expect(screen.getByText("MFA used")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "End session" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "End session" }));
    await waitFor(() => { expect(adapter.revokeMySession).toHaveBeenCalledWith("session-phone"); });
  });
});
