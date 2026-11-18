/**
 * Provider-neutral, server-side password screening approved under D-128.
 *
 * The list is deliberately local and versioned: submitted passwords never
 * leave the trusted account-creation boundary and are never logged. This is a
 * curated common/compromised-value screen, not a live breach lookup.
 */

export type PasswordScreeningCode =
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_COMMON_OR_COMPROMISED"
  | "PASSWORD_EXPECTED_CONTEXT"
  | "PASSWORD_PREDICTABLE_PATTERN";

export type PasswordScreeningResult =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly code: PasswordScreeningCode };

export interface PasswordScreeningContext {
  readonly username: string;
  readonly displayName?: string | null;
  readonly contactEmail?: string | null;
}

const MINIMUM_PASSWORD_LENGTH = 15;

const EXPECTED_PRODUCT_TERMS = ["printlab", "printlabsuite", "multimarketing"];

// Compact reviewed values and bases that remain guessable even after a user
// appends digits or punctuation to satisfy a length requirement.
const COMMON_VALUES = new Set([
  "123456789012345",
  "adminadminadmin",
  "changeme123456",
  "correcthorsebatterystaple",
  "iloveyou123456",
  "letmeinletmein",
  "password123456",
  "passwordpassword",
  "qwertyuiop12345",
  "welcome123456789",
]);

const COMMON_BASE_PATTERN = /^(?:admin|changeme|dragon|iloveyou|letmein|monkey|password|qwerty|welcome)\d*$/u;
const OBVIOUS_SEQUENCES = [
  "0123456789",
  "1234567890",
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiop",
  "asdfghjkl",
];

function normalizeForComparison(value: string): string {
  return value
    .normalize("NFKD")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]/gu, "");
}

function comparisonTokens(value: string): readonly string[] {
  const normalizedParts = value
    .normalize("NFKD")
    .toLocaleLowerCase("en")
    .split(/[^a-z0-9]+/gu)
    .map(normalizeForComparison);
  return [normalizeForComparison(value), ...normalizedParts].filter((term) => term.length >= 3);
}

function contextualTerms(context: PasswordScreeningContext): readonly string[] {
  const emailLocalPart = context.contactEmail?.split("@", 1)[0] ?? "";
  return [...new Set([
    ...EXPECTED_PRODUCT_TERMS.flatMap(comparisonTokens),
    ...comparisonTokens(context.username),
    ...comparisonTokens(context.displayName ?? ""),
    ...comparisonTokens(emailLocalPart),
  ])];
}

export function screenPassword(
  password: string,
  context: PasswordScreeningContext,
): PasswordScreeningResult {
  if ([...password].length < MINIMUM_PASSWORD_LENGTH) {
    return { accepted: false, code: "PASSWORD_TOO_SHORT" };
  }

  const normalized = normalizeForComparison(password);
  if (COMMON_VALUES.has(normalized) || COMMON_BASE_PATTERN.test(normalized)) {
    return { accepted: false, code: "PASSWORD_COMMON_OR_COMPROMISED" };
  }

  if (contextualTerms(context).some((term) => normalized.includes(term))) {
    return { accepted: false, code: "PASSWORD_EXPECTED_CONTEXT" };
  }

  const repeatedCharacter = /^(.)\1{14,}$/u.test(password);
  const repeatedShortBlock = /^(.{1,8})\1{2,}$/u.test(password);
  const digitsOnly = /^\d+$/u.test(password);
  const containsObviousSequence = OBVIOUS_SEQUENCES.some((sequence) => normalized.includes(sequence));
  if (repeatedCharacter || repeatedShortBlock || digitsOnly || containsObviousSequence) {
    return { accepted: false, code: "PASSWORD_PREDICTABLE_PATTERN" };
  }

  return { accepted: true };
}
