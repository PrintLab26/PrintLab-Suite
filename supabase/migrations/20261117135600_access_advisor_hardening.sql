-- Slice 3 advisor hardening.
--
-- Direct Data API access to these provider-internal session tables remains
-- denied. Trusted SECURITY DEFINER functions are the only application boundary.

create policy session_access_contexts_deny_direct_access
on public.session_access_contexts
as restrictive
for all
to authenticated
using (false)
with check (false);

create policy session_revocations_deny_direct_access
on public.session_revocations
as restrictive
for all
to authenticated
using (false)
with check (false);

create index session_access_contexts_user_id_idx
on public.session_access_contexts (user_id);

create index session_revocations_user_id_idx
on public.session_revocations (user_id);

create index session_revocations_revoked_by_idx
on public.session_revocations (revoked_by)
where revoked_by is not null;
