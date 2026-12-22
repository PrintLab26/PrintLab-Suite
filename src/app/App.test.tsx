import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

vi.mock("../features/access/infrastructure/supabaseAccessAdapter", () => ({
  SupabaseAccessAdapter: class {
    getProtectedAccessState = vi.fn().mockResolvedValue("denied");
    hasStoredSession = vi.fn().mockResolvedValue(false);
    onSessionChange = vi.fn(() => () => undefined);
  },
}));
vi.mock("../features/inventory/InventoryOrdersPage", () => ({
  InventoryOrdersPage: () => <div>Orders test page</div>,
}));

describe("PrintLab Suite foundation", () => {
  beforeEach(() => {
    window.location.hash = "#/";
  });

  it("renders the completed substrate module without later placeholders", () => {
    render(<App />);

    const navigationRegions = screen.getAllByRole("navigation", { name: "Primary navigation" });
    expect(navigationRegions).toHaveLength(2);
    navigationRegions.forEach((navigation) => {
      expect(within(navigation).getAllByRole("link")).toHaveLength(10);
      expect(within(navigation).getByRole("link", { name: "Die library" })).toHaveAttribute("href", "#/dies");
      expect(within(navigation).getByRole("link", { name: "Die Cut Designer" })).toHaveAttribute("href", "#/dies/designer");
      expect(within(navigation).getByRole("link", { name: "Purchase orders" })).toBeInTheDocument();
      expect(within(navigation).getByRole("link", { name: "Substrates" })).toBeInTheDocument();
      expect(within(navigation).getByRole("link", { name: "Label Calculator" })).toHaveAttribute("href", "#/calculators/labels");
    });
  });

  it("provides username-first named sign-in without an email field", () => {
    window.location.hash = "#/sign-in";
    render(<App />);

    expect(screen.getByRole("textbox", { name: "Username" })).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAttribute("minlength", "15");
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
  });

  it("keeps protected access management closed without an authorized session", async () => {
    window.location.hash = "#/access-management";
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in with an account permitted to use this protected function");
    expect(screen.queryByRole("heading", { name: "Users and active sessions" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revoke all sessions" })).not.toBeInTheDocument();
  });

  it("switches the typed catalogue to Danish", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "DA" }));

    expect(screen.getByRole("heading", { name: "Driftsoversigt" })).toBeInTheDocument();
    screen.getAllByRole("navigation", { name: "Primær navigation" }).forEach((navigation) => {
      expect(within(navigation).getByRole("link", { name: "Etiketberegner" })).toHaveAttribute("href", "#/calculators/labels");
    });
    expect(document.documentElement).toHaveAttribute("lang", "da");
  });

  it("shows the current page in the shell in English and Danish", async () => {
    window.location.hash = "#/inventory/orders";
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Purchase orders");
    await user.click(screen.getByRole("button", { name: "DA" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Indkøbsordrer");
  });

  it("switches between the approved light and dark themes", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toBeInTheDocument();
  });

  it("moves keyboard focus to the main content without changing the route", async () => {
    const user = userEvent.setup();
    render(<App />);
    const routeBeforeSkip = window.location.hash;

    await user.click(screen.getByRole("link", { name: "Skip to main content" }));

    expect(screen.getByRole("main")).toHaveFocus();
    expect(window.location.hash).toBe(routeBeforeSkip);
  });
});
