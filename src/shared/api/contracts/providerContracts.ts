/**
 * Provider-neutral backend contracts for PrintLab Suite.
 *
 * D-105 and D-126 require Supabase to remain replaceable. Feature modules depend
 * on these contracts; provider-specific payloads stay inside adapters.
 */

export type StableErrorCode =
  | 'UNEXPECTED_OPERATION_FAILURE'
  | 'STOCK_INTEGRITY_RISK'
  | 'NONESSENTIAL_RETRY_USED'

export interface ProviderFailure {
  readonly code: StableErrorCode
  readonly referenceId?: string
  readonly safeMessage: string
}

export type ProviderResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ProviderFailure }

export interface SessionPrincipal {
  readonly kind: 'named-user' | 'shared-workstation'
  readonly userId?: string
  readonly sessionReference: string
}

export interface IdentityProvider {
  getCurrentPrincipal(): Promise<ProviderResult<SessionPrincipal | null>>
  hasPermission(permissionCode: string): Promise<ProviderResult<boolean>>
}

export interface MaterialProductSummary {
  readonly id: string
  readonly kind: 'substrate' | 'coating-adhesive'
  readonly displayName: string
  readonly storageLocation: string
  readonly lowStockCount: number
  readonly archived: boolean
}

export interface InventoryReadProvider {
  listProducts(): Promise<ProviderResult<readonly MaterialProductSummary[]>>
}

export interface AuditEventInput {
  readonly actionCode: string
  readonly result: 'succeeded' | 'failed' | 'denied'
  readonly targetType: string
  readonly targetReference?: string
  readonly safeMetadata?: Readonly<Record<string, unknown>>
}

export interface SecurityAuditProvider {
  append(event: AuditEventInput): Promise<ProviderResult<string>>
}

export interface TechnicalEventInput {
  readonly code: StableErrorCode
  readonly module: string
  readonly operation: string
  readonly resultCode: string
  readonly safeContext?: Readonly<Record<string, unknown>>
}

export interface TechnicalEventProvider {
  record(event: TechnicalEventInput): Promise<ProviderResult<{ readonly referenceId: string }>>
}

export interface OutboxMessageInput {
  readonly deterministicKey: string
  readonly eventType: string
  readonly recipients: readonly string[]
  readonly templateKey: string
  readonly safePayload: Readonly<Record<string, unknown>>
}

export interface TransactionalEmailOutboxProvider {
  enqueue(message: OutboxMessageInput): Promise<ProviderResult<string>>
}
