import { describe, expect, it } from "vitest";
import { screenPassword } from "./password-screening";

const context = {
  username: "operator.one",
  displayName: "Print Operator",
  contactEmail: "operator@multimarketing.dk",
};

describe("local password screening", () => {
  it("accepts an unrelated long passphrase", () => {
    expect(screenPassword("violet crane measures seven quiet windows", context)).toEqual({
      accepted: true,
    });
  });

  it.each([
    ["short pass", "PASSWORD_TOO_SHORT"],
    ["Password123456!", "PASSWORD_COMMON_OR_COMPROMISED"],
    ["PrintLab2026Secure!", "PASSWORD_EXPECTED_CONTEXT"],
    ["operator.one-safe-phrase", "PASSWORD_EXPECTED_CONTEXT"],
    ["12345678901234567890", "PASSWORD_PREDICTABLE_PATTERN"],
    ["abcabcabcabcabc", "PASSWORD_PREDICTABLE_PATTERN"],
  ])("rejects %s with %s", (password, code) => {
    expect(screenPassword(password, context)).toEqual({ accepted: false, code });
  });

  it("does not apply character-composition rules", () => {
    expect(screenPassword("several unrelated ordinary words", context)).toEqual({ accepted: true });
  });

  it("rejects an individual name component", () => {
    expect(screenPassword("john has many quiet violet windows", {
      username: "jsmith",
      displayName: "John Smith",
    })).toEqual({ accepted: false, code: "PASSWORD_EXPECTED_CONTEXT" });
  });
});
