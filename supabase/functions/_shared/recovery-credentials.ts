/** Secret material helpers for the password-recovery Edge Functions.
 * Readable values must remain in function memory and one-time responses only.
 */

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

export function generateTemporaryPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `PLS-${base64Url(bytes)}`;
}

export function generateRecoveryCapability(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export function generateBreakGlassPack(): { packIdentifier: string; recoveryKey: string } {
  const identifier = Array.from(crypto.getRandomValues(new Uint8Array(9)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return {
    packIdentifier: `PLS-${identifier}`,
    recoveryKey: `PLS-RK-${base64Url(crypto.getRandomValues(new Uint8Array(32)))}`,
  };
}

export async function capabilityDigest(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `\\x${hex}`;
}
