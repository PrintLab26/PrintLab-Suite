// Isolated failure injection for the trusted recovery proxy. No network or credentials.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import ts from "typescript";

const source = readFileSync("supabase/functions/mfa-recovery-audit-proxy/index.ts", "utf8")
  .replace('import "jsr:@supabase/functions-js/edge-runtime.d.ts";', "")
  .replace(/import\s*\{[\s\S]*?\}\s*from\s*"\.\.\/_shared\/recovery-request\.ts";/, "const { allowedOrigins, bearerToken, corsHeaders, jsonResponse, recoveryAdmin, sessionClaims } = globalThis.testDependencies;");
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;

async function scenario(kind) {
  const calls = []; let handler; let fetchCount = 0;
  const admin = {
    auth: { getUser: async () => ({ data: { user: { id: "synthetic-user" } }, error: null }) },
    rpc: async (name, args) => {
      calls.push({ name, action: args.p_action, result: args.p_result });
      if (kind === "audit-unavailable" && args.p_action === "authorization") return { data: null, error: true };
      if (kind === "audit-after-provider" && args.p_action === "enrollment") return { data: null, error: true };
      return { data: true, error: null };
    },
  };
  const dependencies = {
    allowedOrigins: new Set(), bearerToken: () => "synthetic-token", corsHeaders: () => ({}),
    sessionClaims: () => ({ sessionId: "synthetic-session" }), recoveryAdmin: () => admin,
    jsonResponse: (_origin, body, status = 200) => new Response(JSON.stringify(body), { status }),
  };
  const context = {
    testDependencies: dependencies, Response, Request, JSON, Promise, crypto: webcrypto,
    Deno: { env: { get: (name) => name === "SUPABASE_URL" ? "https://synthetic.invalid" : "synthetic-key" }, serve: (fn) => { handler = fn; } },
    fetch: async () => {
      fetchCount += 1;
      if (kind === "provider-unavailable") throw new Error("synthetic provider failure");
      return new Response(JSON.stringify({ id: "synthetic-factor", totp: { qr_code: "synthetic", secret: "synthetic" } }), { status: 200 });
    },
  };
  vm.runInNewContext(compiled, context);
  const response = await handler(new Request("https://synthetic.invalid", { method: "POST", body: JSON.stringify({ action: "enrollment", recoveryCaseId: "synthetic-case" }) }));
  assert.notEqual(response.status, 200, `${kind} must fail closed`);
  if (kind === "audit-unavailable") assert.equal(fetchCount, 0, "provider must not be called without audit authorization");
  if (kind === "provider-unavailable") {
    assert.equal(fetchCount, 1, "provider failure must actually be exercised");
    assert.ok(calls.some((call) => call.action === "enrollment" && call.result === "failed"), "provider failure must be audited when audit is available");
  }
  if (kind === "audit-after-provider") {
    assert.equal(fetchCount, 1, "provider success must occur before the audit failure");
    assert.ok(!calls.some((call) => call.name === "record_mfa_recovery_factor_evidence"), "evidence must not be issued after audit failure");
  }
}

async function repeatedEnrollment() {
  const names = []; let handler;
  const admin = {
    auth: { getUser: async () => ({ data: { user: { id: "synthetic-user" } }, error: null }) },
    rpc: async () => ({ data: true, error: null }),
  };
  const testDependencies = {
    allowedOrigins: new Set(), bearerToken: () => "synthetic-token", corsHeaders: () => ({}),
    sessionClaims: () => ({ sessionId: "synthetic-session" }), recoveryAdmin: () => admin,
    jsonResponse: (_origin, body, status = 200) => new Response(JSON.stringify(body), { status }),
  };
  vm.runInNewContext(compiled, {
    testDependencies, Response, Request, JSON, Promise, crypto: webcrypto,
    Deno: { env: { get: () => "synthetic" }, serve: (fn) => { handler = fn; } },
    fetch: async (_url, options) => {
      const name = JSON.parse(options.body).friendly_name;
      if (names.includes(name)) return new Response("{}", { status: 422 });
      names.push(name);
      return new Response(JSON.stringify({ id: "synthetic-factor", totp: { qr_code: "synthetic", secret: "synthetic" } }), { status: 200 });
    },
  });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await handler(new Request("https://synthetic.invalid", { method: "POST", body: JSON.stringify({ action: "enrollment", recoveryCaseId: "synthetic-case" }) }));
    assert.equal(response.status, 200, "each enrollment attempt must use a distinct provider name");
  }
  assert.notEqual(names[0], names[1]);
  console.log("repeated enrollment: distinct factor names");
}

for (const kind of ["audit-unavailable", "provider-unavailable", "audit-after-provider"]) {
  await scenario(kind);
  console.log(`${kind}: failed closed`);
}
await repeatedEnrollment();
