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
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
values
  ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', now(), now(), now(), 'aal2'),
  ('31000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', now(), now(), now(), 'aal1');
insert into public.session_access_contexts (session_id, user_id, access_mode)
values
  ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'named_onsite'),
  ('31000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'named_onsite');
insert into public.user_permissions (user_id, permission_code, granted_by)
values
  ('30000000-0000-4000-8000-000000000001', 'audit.view', '30000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000001', 'technical.integrations', '30000000-0000-4000-8000-000000000001');
select public.append_security_audit_event(null, 'system', 'test.event', 'succeeded', 'test');
select set_config('printlab.test_technical_reference', public.record_technical_event('development', 'test', 'database', 'test', 'UNEXPECTED_OPERATION_FAILURE', 'failed')::text, true);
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
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"31000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
begin
  if (select count(*) from public.user_profiles) <> 1 then raise exception 'AAL1 operator profile access failed'; end if;
  if (select count(*) from public.material_products where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')) <> 2 then raise exception 'AAL1 ordinary material access failed'; end if;
  if (select count(*) from public.security_audit_events where action_code = 'test.event') <> 0 then raise exception 'Audit denial policy failed'; end if;
  begin
    perform count(*) from public.technical_events;
    raise exception 'Direct technical event read unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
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
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"31000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$
begin
  if (select count(*) from public.user_profiles) <> 1 then raise exception 'AAL2 operator profile RLS failed'; end if;
  if (select count(*) from public.material_products where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')) <> 2 then raise exception 'AAL2 material read policy failed'; end if;
end;
$$;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"31000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
begin
  if (select count(*) from public.security_audit_events where action_code = 'test.event') <> 0 then
    raise exception 'AAL1 protected audit read unexpectedly succeeded';
  end if;
  if public.has_current_permission('audit.view') then
    raise exception 'AAL1 protected permission unexpectedly succeeded';
  end if;
end;
$$;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"31000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
begin
  if (select count(*) from public.security_audit_events where action_code = 'test.event') <> 1 then raise exception 'Audit allow policy failed'; end if;
  if (select count(*) from public.read_technical_events('view', null, 'development', null, current_setting('printlab.test_technical_reference')::uuid, 0, 100, null)) <> 1 then raise exception 'Technical allow policy failed'; end if;
  if not public.has_current_permission('audit.view') then raise exception 'AAL2 protected permission failed'; end if;
  if (select count(*) from public.list_my_sessions()) <> 1 then raise exception 'Own-session list failed'; end if;
end;
$$;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"31000000-0000-4000-8000-000000000002","aal":"aal1"}';
select public.revoke_my_session('31000000-0000-4000-8000-000000000002');
do $$
begin
  if (select count(*) from public.material_products) <> 0 then
    raise exception 'Revoked session retained Suite data access';
  end if;
end;
$$;
reset role;
rollback;
