import { expect, it } from "vitest";
import { capabilityDigest, generateBreakGlassPack } from "./recovery-credentials.ts";

it("creates a public identifier and high-entropy once-only break-glass key", async () => {
  const first = generateBreakGlassPack();
  const second = generateBreakGlassPack();
  expect(first.packIdentifier).toMatch(/^PLS-[A-F0-9]{18}$/);
  expect(first.recoveryKey).toMatch(/^PLS-RK-[A-Za-z0-9_-]{43}$/);
  expect(first.recoveryKey).not.toBe(second.recoveryKey);
  expect(await capabilityDigest(first.recoveryKey)).toMatch(/^\\x[0-9a-f]{64}$/);
});
