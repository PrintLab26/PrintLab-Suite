-- Dependency-free schema assertions for hosted development validation.
-- Any failed assertion raises an exception and rolls back the test transaction.
begin;
do $$
declare required_table text; rls_enabled boolean;
begin
  foreach required_table in array array[
    'user_profiles', 'session_access_contexts', 'session_revocations',
    'security_audit_events', 'technical_events',
    'email_outbox', 'material_products', 'substrate_stock_groups',
    'coating_adhesive_stock', 'inventory_movements'
  ] loop
    if to_regclass('public.' || required_table) is null then
      raise exception 'Missing required table: %', required_table;
    end if;
  end loop;
  foreach required_table in array array[
    'user_profiles', 'session_access_contexts', 'session_revocations',
    'security_audit_events', 'technical_events',
    'email_outbox', 'material_products', 'substrate_specifications',
    'coating_adhesive_specifications', 'substrate_stock_groups',
    'coating_adhesive_stock', 'inventory_movements'
  ] loop
    select relrowsecurity into rls_enabled
    from pg_class where oid = ('public.' || required_table)::regclass;
    if not rls_enabled then raise exception 'RLS is not enabled: %', required_table; end if;
  end loop;
end;
$$;
rollback;
