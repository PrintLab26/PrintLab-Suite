import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { HermaCamera } from "./HermaCamera";

vi.mock("./hermaImageDecoder", () => ({ decodeHermaImage: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("reports denied camera access without submitting a barcode", async () => {
  const onCode = vi.fn();
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(new Error("denied")) } });
  render(<I18nProvider><HermaCamera onCode={onCode} /></I18nProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Scan HERMA barcode" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Camera unavailable");
  expect(onCode).not.toHaveBeenCalled();
});

it("releases a camera stream that arrives after the user cancels", async () => {
  const stop = vi.fn(); let finish: ((stream: unknown) => void) | undefined;
  const pending = new Promise(resolve => { finish = resolve; });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn().mockReturnValue(pending) } });
  render(<I18nProvider><HermaCamera onCode={vi.fn()} /></I18nProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Scan HERMA barcode" }));
  await userEvent.click(screen.getByRole("button", { name: "Stop HERMA camera" }));
  finish?.({ getTracks: () => [{ stop }] });
  await waitFor(() => { expect(stop).toHaveBeenCalledOnce(); });
});
