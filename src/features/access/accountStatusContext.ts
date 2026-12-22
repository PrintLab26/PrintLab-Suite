import { createContext, useContext } from "react";
import type { MyAccount, SupabaseAccessAdapter } from "./infrastructure/supabaseAccessAdapter";

export type AccountStatus =
  | { readonly kind: "checking" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "signed-in"; readonly account: MyAccount }
  | { readonly kind: "ended" };

export interface AccountStatusValue {
  readonly status: AccountStatus;
  readonly adapter: SupabaseAccessAdapter | null;
  readonly refresh: () => Promise<void>;
  readonly markSignedOut: () => void;
}

export const AccountStatusContext = createContext<AccountStatusValue>({
  status: { kind: "unavailable" },
  adapter: null,
  refresh: () => Promise.resolve(),
  markSignedOut: () => undefined,
});

export function useAccountStatus() {
  return useContext(AccountStatusContext);
}

/** True only when the signed-in account holds the permission. */
export function useHasPermission(permissionCode: string) {
  const { status } = useAccountStatus();
  return status.kind === "signed-in" && status.account.permissionCodes.includes(permissionCode);
}
