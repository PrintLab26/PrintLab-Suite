import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("PrintLab Suite foundation", () => {
  it("renders only the approved local foundation navigation", () => {
    render(<App />);

    const navigationRegions = screen.getAllByRole("navigation", { name: "Primary navigation" });
    expect(navigationRegions).toHaveLength(2);
    navigationRegions.forEach((navigation) => {
      expect(within(navigation).getAllByRole("link")).toHaveLength(1);
      expect(within(navigation).queryByRole("link", { name: /inventory|lager/i })).not.toBeInTheDocument();
      expect(within(navigation).queryByRole("link", { name: /calculator|beregner/i })).not.toBeInTheDocument();
    });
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
