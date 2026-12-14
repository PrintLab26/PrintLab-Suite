import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SupabaseAccessAdapter } from "./supabaseAccessAdapter";

describe("MFA recovery start failure mapping", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://synthetic.invalid");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "synthetic-public-key");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  function adapter() {
    return new SupabaseAccessAdapter({ auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "synthetic-token" } } }) } } as never);
  }

  it("treats provider failure after revocation as an uncertain outcome", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "MFA_RECOVERY_FAILED" }), { status: 503 })));
    await expect(adapter().startMfaRecovery("synthetic-user", "synthetic-factor", "in_person"))
      .rejects.toMatchObject({ code: "MFA_RECOVERY_STATUS_UNCERTAIN" });
  });

  it("treats a lost network response as an uncertain outcome", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("synthetic network failure")));
    await expect(adapter().startMfaRecovery("synthetic-user", "synthetic-factor", "known_phone"))
      .rejects.toMatchObject({ code: "MFA_RECOVERY_STATUS_UNCERTAIN" });
  });

  it("keeps the specific duplicate-start message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "MFA_RECOVERY_IN_PROGRESS" }), { status: 409 })));
    await expect(adapter().startMfaRecovery("synthetic-user", "synthetic-factor", "in_person"))
      .rejects.toMatchObject({ code: "MFA_RECOVERY_IN_PROGRESS" });
  });
});
