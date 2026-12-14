# Access feature

The access feature translates the provider-neutral rules in
`src/domain/access` to the initial Supabase Auth provider.

The browser adapter may use only the public project URL and publishable key.
Username resolution, Auth administration, internal identifiers, and service
credentials stay in trusted functions. Passwords are passed directly to the
trusted username-login function and are never logged or stored by Suite.

Under D-141, ordinary operational access requires a named Suite sign-in on
every device and network. Shared named accounts remain permitted where
approved; there is no unsigned workstation-recognition exception.

Owner lifecycle and permission changes use only the protected RPC boundary.
The database serializes manager-state changes, audits successful mutations,
revokes every session on deactivation, and enforces D-127 even if a client is
modified or two tabs submit changes concurrently.

Account creation uses the authenticated `create-managed-user` Edge Function.
It requires a live AAL2 `users.manage` session, applies the D-128 local password
screen before Auth creation, and never logs or stores the password in Suite
records. A database RPC atomically creates the profile, initial permissions,
and audit event. If that step fails, the function deletes the just-created Auth
identity so provider and Suite records do not remain partially configured.
