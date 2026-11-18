# Next Steps

The Operational Inventory MVP requirements and local implementation architecture are approved. The active queue now follows `IMPLEMENTATION-PLAN.md`.

1. **Review the complete Slice 3 diff** — D-127 owner lifecycle and permission safeguards are implemented and validated; commit, push, and deployment remain separate approvals.
2. **Resolve password screening** — The owner declined the proposed HIBP adapter. Do not implement account creation or claim the common/expected/known-compromised password requirement complete until another explicitly approved free method exists.
3. **Create fake development users only with action-time approval** — Use no real credentials or production identities; exercise password, TOTP, remote, protected, denied, and revoked paths.
4. **Keep production untouched** — The reserved production project continues to receive no development migration, seed, test, function, or configuration.
5. **Complete the remaining Slice 3 gate** — After password screening is resolved, validate account creation/recovery and the remaining approved access scenarios before closure.

Production setup details such as exact recipient addresses, workstation/network recognition, the physical USB identity/location, secrets, production connection/configuration, DNS, hosting, and deployment remain outside Git and outside the current Slice 3 development work.
