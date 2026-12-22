-- The 2026-11-17 revoke covered only the sequences that existed then. The order
-- history table came later and its sequence kept the platform default rights
-- for anon and authenticated. Rows are written only by the security-definer
-- trigger app_private.record_order_history, so no client role needs them.
revoke all on sequence public.inventory_order_history_id_seq from public, anon, authenticated;
