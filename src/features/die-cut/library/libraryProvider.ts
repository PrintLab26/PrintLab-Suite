import { DieOperationError, SupabaseDieAdapter, type DieLibraryProvider } from "../infrastructure/supabaseDieAdapter";
import type { LibraryText } from "./libraryText";

/** The server adapter, or null when Supabase access is not configured. */
export function createDefaultDieProvider(): DieLibraryProvider | null {
  try { return new SupabaseDieAdapter(); } catch { return null; }
}

export function errorMessage(text: LibraryText, error: unknown): string {
  return text.errors[error instanceof DieOperationError ? error.code : "FAILED"];
}
