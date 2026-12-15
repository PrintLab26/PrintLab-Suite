// D-040 / DIE-INTEGRATION-ARCHITECTURE §2: the files in ./legacy are byte-for-byte
// copies of PrintLab-App commit 3d4ca9bf7181d08f15926e3b471812799d481cbc and must never
// be edited. Line endings are normalized to LF so Git's Windows checkout does not matter.
import { describe, expect, it } from "vitest";

const pinned: Record<string, string> = {
  "src/data/repository.ts": "6bf6f85254df842b25a927630f30761a7fe23636da925a18c6b33fe7d5fb1498",
  "src/data/seed.ts": "f538e6e30301c7f21f31f9cce578554171345c7c50e980262d79aac83d805d2f",
  "src/die-cut-engine/index.ts": "e394222025a4c028759329afb4b3e66189edac1e36d8cc93692fc4cfdd6c925f",
  "src/domain/calculations.ts": "4542b095162e0c4a97442501a4010f1bf8453daa7425ab1465004fb29b184cd2",
  "src/domain/models.ts": "d2c7562c4bdd638a5db25641bb6a7bdbf054aa16ea3f2815acc704691127ab2a",
  "src/domain/optimization.ts": "e1e8203a6b135f60faeaa61bd3dc200fc04aa92b3536c192deef62ff455f7d1f",
  "src/domain/purchase.ts": "596ea9b718dc77a9604186ff68fcddc09be45da84ae03d0b1a3f31516b257970",
  "src/domain/units.ts": "b19e8b390704979d5fe71f85d70c3fe2a96d2f04289bc31f6098300a87fcd571",
  "src/integration/die-cut-tab-contract.ts": "cc53a2c3b8aec5f250176835c52215bda7b050a6673fba08ca6cefa6ea73f82a",
  "tests/calculations.test.ts": "aee1f0b11083aaa727f9b131380b471ec00f1b41c9a0066d4218c54522f4d578",
  "tests/purchase.test.ts": "ed0070270e26e6a02bc00fd8e6a8e824f4fa4a3dd401c208e1cd8b20c3022398",
  "tests/repository.test.ts": "c079a66f7da23f46364c2e10870e1472c1ea03dc61c6d0058e7a3cb23546b00b",
};

const sources = import.meta.glob<string>("./legacy/**/*.ts", { query: "?raw", import: "default", eager: true });

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

describe("pinned legacy Die Cut Designer copy", () => {
  it("contains exactly the pinned files", () => {
    expect(Object.keys(sources).map(path => path.replace("./legacy/", "")).sort()).toEqual(Object.keys(pinned).sort());
  });

  it.each(Object.entries(pinned))("%s is unchanged from the D-040 source", async (path, digest) => {
    const content = sources[`./legacy/${path}`];
    expect(content).toBeDefined();
    expect(await sha256((content ?? "").replace(/\r\n/g, "\n"))).toBe(digest);
  });
});
