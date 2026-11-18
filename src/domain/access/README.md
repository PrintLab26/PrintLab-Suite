# Access domain

This module contains the provider-neutral access decisions approved in D-010
through D-027. It decides when named sign-in or MFA is required and whether a
named session may use a protected permission.

It does **not** recognize a real company workstation or network. That evidence
must come from a replaceable `WorkstationEligibilityProvider`; `unknown` fails
safely by requiring named sign-in. Supabase login, TOTP, session storage, and
revocation transport belong to the infrastructure adapter, not this module.

Compromised-password screening remains unresolved after the project owner
declined the proposed external screening service. No code in this module claims
that gate is complete.
