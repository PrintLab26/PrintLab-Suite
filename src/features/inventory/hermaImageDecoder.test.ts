import { beforeEach, describe, expect, it, vi } from "vitest";

const decoder = vi.hoisted(() => ({ decodeSingle: vi.fn() }));
vi.mock("@ericblade/quagga2", () => ({ default: decoder }));
import { decodeHermaImage } from "./hermaImageDecoder";

describe("HERMA image decoder adapter", () => {
  beforeEach(() => decoder.decodeSingle.mockReset());
  it("returns a valid EAN-13, including leading zeroes, from a local frame", async () => {
    decoder.decodeSingle.mockResolvedValue({ codeResult: { code: "0000000000000" } });
    expect(await decodeHermaImage("data:image/png;base64,AA==")).toBe("0000000000000");
    expect(decoder.decodeSingle).toHaveBeenCalledWith(expect.objectContaining({ numOfWorkers: 0, decoder: { readers: ["ean_reader"] } }));
  });
  it("rejects remote sources, bad checksums and decoder failures", async () => {
    expect(await decodeHermaImage("https://example.invalid/frame.png")).toBeNull();
    expect(decoder.decodeSingle).not.toHaveBeenCalled();
    decoder.decodeSingle.mockResolvedValueOnce({ codeResult: { code: "0000000000001" } }).mockRejectedValueOnce(new Error("unreadable"));
    expect(await decodeHermaImage("data:image/png;base64,AA==")).toBeNull();
    expect(await decodeHermaImage("data:image/png;base64,AA==")).toBeNull();
  });
});
