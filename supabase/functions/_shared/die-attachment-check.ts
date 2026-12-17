// Pure checks for die attachment uploads (D-184, D-200). Used by the
// die-attachment-upload Edge Function and tested with Vitest; no Deno or
// browser APIs apart from Web Crypto.

export const DIE_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

export type DieAttachmentMime = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

/** Extension stored in the object path for each accepted type. */
export const STORED_EXTENSION: Record<DieAttachmentMime, string> = {
  "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
};

const EXTENSIONS: Record<string, DieAttachmentMime> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

/** Identifies the file type from its leading bytes, or null when not accepted. */
export function detectDieAttachmentType(bytes: Uint8Array): DieAttachmentMime | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp"; // RIFF....WEBP
  return null;
}

export type DieAttachmentCheck =
  | { ok: true; mimeType: DieAttachmentMime; extension: string; fileName: string; logicalName: string }
  | { ok: false; code: "EMPTY" | "TOO_LARGE" | "UNSUPPORTED_TYPE" | "TYPE_MISMATCH" | "INVALID_NAME" };

/** Collapses spaces; a name is 1–120 characters with no control characters. */
export function normalizeLogicalName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, " ");
  // eslint-disable-next-line no-control-regex
  if (name.length === 0 || name.length > 120 || /[\u0000-\u001f\u007f]/.test(name)) return null;
  return name;
}

/**
 * Accepts PDF, PNG, JPEG and WebP up to 20 MB. The extension and the
 * signature bytes must both name the same accepted type; SVG, AI, EPS, DXF and
 * everything else are rejected (D-184).
 */
export function checkDieAttachment(input: { fileName: string; logicalName: string; size: number; bytes: Uint8Array }): DieAttachmentCheck {
  const logicalName = normalizeLogicalName(input.logicalName);
  const fileName = input.fileName.trim().split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  if (!logicalName || fileName.length === 0 || fileName.length > 255 || /[\u0000-\u001f\u007f]/.test(fileName)) return { ok: false, code: "INVALID_NAME" };
  if (input.size <= 0 || input.bytes.length === 0) return { ok: false, code: "EMPTY" };
  if (input.size > DIE_ATTACHMENT_MAX_BYTES || input.bytes.length > DIE_ATTACHMENT_MAX_BYTES) return { ok: false, code: "TOO_LARGE" };
  const dot = fileName.lastIndexOf(".");
  const declared = dot > 0 ? EXTENSIONS[fileName.slice(dot + 1).toLowerCase()] : undefined;
  if (!declared) return { ok: false, code: "UNSUPPORTED_TYPE" };
  const detected = detectDieAttachmentType(input.bytes);
  if (!detected) return { ok: false, code: "UNSUPPORTED_TYPE" };
  if (detected !== declared) return { ok: false, code: "TYPE_MISMATCH" };
  return { ok: true, mimeType: detected, extension: STORED_EXTENSION[detected], fileName, logicalName };
}

/** Object path the database expects: '<die id>/<operation id>.<extension>'. */
export function dieAttachmentPath(dieId: string, operationId: string, extension: string): string {
  return `${dieId}/${operationId}.${extension}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}
