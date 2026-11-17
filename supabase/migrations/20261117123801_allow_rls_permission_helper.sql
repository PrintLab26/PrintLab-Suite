-- RLS policies execute in the caller's privilege context. Grant only the
-- namespace access and boolean helper required to evaluate approved policies.
-- No table access or other private function execution is granted.
grant usage on schema app_private to authenticated;
grant execute on function app_private.has_permission(text) to authenticated;
