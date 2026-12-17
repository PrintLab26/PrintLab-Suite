import { describe, expect, it } from "vitest";
import {
  checkDieAttachment, detectDieAttachmentType, DIE_ATTACHMENT_MAX_BYTES, dieAttachmentPath, isUuid, normalizeLogicalName, sha256Hex,
} from "./die-attachment-check";

const bytes = (...values: number[]) => new Uint8Array([...values, 0, 0, 0, 0, 0, 0, 0, 0]);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
const check = (fileName: string, data: Uint8Array, size = data.length, logicalName = "Dieline") => checkDieAttachment({ fileName, logicalName, size, bytes: data });

describe("die attachment checks (D-184, D-200)", () => {
  it("detects the four accepted signatures and nothing else", () => {
    expect(detectDieAttachmentType(PDF)).toBe("application/pdf");
    expect(detectDieAttachmentType(PNG)).toBe("image/png");
    expect(detectDieAttachmentType(JPEG)).toBe("image/jpeg");
    expect(detectDieAttachmentType(WEBP)).toBe("image/webp");
    expect(detectDieAttachmentType(SVG)).toBeNull();
    expect(detectDieAttachmentType(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20))).toBeNull(); // RIFF AVI
    expect(detectDieAttachmentType(new Uint8Array([0x25, 0x50]))).toBeNull();
  });

  it("accepts a file whose extension and signature agree", () => {
    expect(check("supplier/dieline.PDF", PDF)).toEqual({ ok: true, mimeType: "application/pdf", extension: "pdf", fileName: "dieline.PDF", logicalName: "Dieline" });
    expect(check("photo.jpeg", JPEG)).toMatchObject({ ok: true, mimeType: "image/jpeg", extension: "jpg" });
    expect(check("photo.JPG", JPEG)).toMatchObject({ ok: true, extension: "jpg" });
    expect(check("proof.webp", WEBP)).toMatchObject({ ok: true, extension: "webp" });
    expect(check("C:\\files\\proof.png", PNG)).toMatchObject({ ok: true, fileName: "proof.png" });
  });

  it("rejects renamed, excluded and unknown files", () => {
    expect(check("dieline.pdf", PNG)).toEqual({ ok: false, code: "TYPE_MISMATCH" });
    expect(check("image.png", SVG)).toEqual({ ok: false, code: "UNSUPPORTED_TYPE" });
    for (const name of ["dieline.svg", "dieline.ai", "dieline.eps", "dieline.dxf", "dieline", ".pdf"]) {
      expect(check(name, PDF)).toEqual({ ok: false, code: "UNSUPPORTED_TYPE" });
    }
  });

  it("enforces the 20 MB limit and non-empty files", () => {
    expect(check("a.pdf", PDF, DIE_ATTACHMENT_MAX_BYTES)).toMatchObject({ ok: true });
    expect(check("a.pdf", PDF, DIE_ATTACHMENT_MAX_BYTES + 1)).toEqual({ ok: false, code: "TOO_LARGE" });
    expect(check("a.pdf", new Uint8Array(), 0)).toEqual({ ok: false, code: "EMPTY" });
  });

  it("normalizes names and refuses blank or unsafe ones", () => {
    expect(normalizeLogicalName("  Supplier   dieline ")).toBe("Supplier dieline");
    expect(normalizeLogicalName("   ")).toBeNull();
    expect(normalizeLogicalName("a".repeat(121))).toBeNull();
    expect(normalizeLogicalName("bad\u0007name")).toBeNull();
    expect(check("a.pdf", PDF, PDF.length, " ")).toEqual({ ok: false, code: "INVALID_NAME" });
    expect(check("bad\nname.pdf", PDF)).toEqual({ ok: false, code: "INVALID_NAME" });
  });

  it("builds the path the database expects and hashes content", async () => {
    expect(dieAttachmentPath("d", "o", "pdf")).toBe("d/o.pdf");
    expect(isUuid("aa000000-0000-4000-8000-00000000000a")).toBe(true);
    expect(isUuid("../etc")).toBe(false);
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
