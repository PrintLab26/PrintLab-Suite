# Access feature

The access feature translates the provider-neutral rules in
`src/domain/access` to the initial Supabase Auth provider.

The browser adapter may use only the public project URL and publishable key.
Username resolution, Auth administration, internal identifiers, and service
credentials stay in trusted functions. Passwords are passed directly to the
trusted username-login function and are never logged or stored by Suite.

Production workstation/network recognition is deliberately absent. Until a
separately approved eligibility provider supplies trusted evidence, an unknown
shared-workstation context requires named sign-in.

Owner lifecycle and permission changes use only the protected RPC boundary.
The database serializes manager-state changes, audits successful mutations,
revokes every session on deactivation, and enforces D-127 even if a client is
modified or two tabs submit changes concurrently. Account creation remains
absent until the approved password-screening requirement is resolved.
