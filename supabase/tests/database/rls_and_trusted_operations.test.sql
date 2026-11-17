-- Allowed and denied path assertions. All rows are rolled back.
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@example.invalid', '', now(), now()),
  ('30000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'operator@example.invalid', '', now(), now());
insert into public.user_profiles (user_id, username, normalized_username, display_name)
values
  ('30000000-0000-4000-8000-000000000001', 'demo.owner', 'demo.owner', 'DEMO Owner'),
  ('30000000-0000-4000-8000-000000000002', 'demo.operator', 'demo.operator', 'DEMO Operator');
insert into public.user_permissions (user_id, permission_code, granted_by)
values
  ('30000000-0000-4000-8000-000000000001', 'audit.view', '30000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000001', 'technical.integrations', '30000000-0000-4000-8000-000000000001');
select public.append_security_audit_event(null, 'system', 'test.event', 'succeeded', 'test');
select public.record_technical_event('development', 'test', 'database', 'test', 'UNEXPECTED_OPERATION_FAILURE', 'failed');
do $$
declare first_id bigint; second_id bigint;
begin
  first_id := public.enqueue_email('test:one', 'test', array['test@example.invalid'], 'test-template');
  second_id := public.enqueue_email('test:one', 'test', array['test@example.invalid'], 'test-template');
  if first_id <> second_id then raise exception 'Outbox operation is not idempotent'; end if;
  begin
    update public.security_audit_events set action_code = 'changed';
    raise exception 'Audit mutation unexpectedly succeeded';
  exception when sqlstate '55000' then null;
  end;
  begin
    insert into public.inventory_movements (
      operation_id, product_id, movement_type, item_count_delta,
      before_count, after_count, actor_context, reason_code
    ) values (
      '40000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      'correction', 1, 5, 6, 'system', 'invented_reason'
    );
    raise exception 'Unapproved correction reason unexpectedly succeeded';
  exception when check_violation then null;
  end;
end;
$$;
set local role authenticated;
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000002';
do $$
begin
  if (select count(*) from public.user_profiles) <> 1 then raise exception 'Operator profile RLS failed'; end if;
  if (select count(*) from public.material_products) <> 2 then raise exception 'Material read policy failed'; end if;
  if (select count(*) from public.security_audit_events) <> 0 then raise exception 'Audit denial policy failed'; end if;
  if (select count(*) from public.technical_events) <> 0 then raise exception 'Technical denial policy failed'; end if;
  begin
    perform count(*) from public.email_outbox;
    raise exception 'Direct outbox read unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_technical_event('development', 'test', 'database', 'denied', 'UNEXPECTED_OPERATION_FAILURE', 'failed');
    raise exception 'Authenticated trusted-function call unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.material_products (product_kind, display_name, storage_location)
    values ('substrate', 'Denied', 'Denied');
    raise exception 'Direct product write unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
do $$
begin
  if (select count(*) from public.security_audit_events) <> 1 then raise exception 'Audit allow policy failed'; end if;
  if (select count(*) from public.technical_events) <> 1 then raise exception 'Technical allow policy failed'; end if;
end;
$$;
reset role;
rollback;
