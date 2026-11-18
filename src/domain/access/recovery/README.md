# Recovery domain

This directory owns the provider-neutral recovery kinds, states, expiry rule,
allowed transitions, and recovery purposes approved in D-129 through D-135.

It deliberately has no Supabase table names, Auth payloads, service credentials,
or UI concerns. Supabase-specific password, factor, and provider-session work
belongs to the trusted provider adapter in later 3R slices. The database remains
authoritative for persisted state, one-time consumption, pack lifecycle, and the
ordinary-access gate.
