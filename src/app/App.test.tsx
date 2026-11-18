import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";

describe("PrintLab Suite foundation", () => {
  beforeEach(() => {
    window.location.hash = "#/";
  });

  it("renders only the approved local foundation navigation", () => {
    render(<App />);

    const navigationRegions = screen.getAllByRole("navigation", { name: "Primary navigation" });
    expect(navigationRegions).toHaveLength(2);
    navigationRegions.forEach((navigation) => {
      expect(within(navigation).getAllByRole("link")).toHaveLength(2);
      expect(within(navigation).queryByRole("link", { name: /inventory|lager/i })).not.toBeInTheDocument();
      expect(within(navigation).queryByRole("link", { name: /calculator|beregner/i })).not.toBeInTheDocument();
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

    expect(await screen.findByRole("heading", { name: "Users and active sessions" })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Access management is unavailable");
    expect(screen.queryByRole("button", { name: "Revoke all sessions" })).not.toBeInTheDocument();
  });

  it("switches the typed catalogue to Danish", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "DA" }));

    expect(screen.getByRole("heading", { name: "PrintLab Suite tager form" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("lang", "da");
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
