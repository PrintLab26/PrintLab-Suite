-- Synthetic-only regression for die slice 5 (orders and receipts). Run after
-- the slice 3, 4 and 5 migrations on an approved isolated test database; the
-- caller rolls everything back. All names and values are TEST ONLY.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
 ('f1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','order-manager@example.invalid','',now(),now()),
 ('f1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','order-purchaser@example.invalid','',now(),now()),
 ('f1000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','order-receiver@example.invalid','',now(),now()),
 ('f1000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','order-viewer@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
 ('f1000000-0000-4000-8000-000000000001','test.order.manager','test.order.manager','TEST ONLY Order Manager'),
 ('f1000000-0000-4000-8000-000000000002','test.order.purchaser','test.order.purchaser','TEST ONLY Order Purchaser'),
 ('f1000000-0000-4000-8000-000000000003','test.order.receiver','test.order.receiver','TEST ONLY Order Receiver'),
 ('f1000000-0000-4000-8000-000000000004','test.order.viewer','test.order.viewer','TEST ONLY Order Viewer');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
 ('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2'),
 ('f2000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',now(),now(),now(),'aal1'),
 ('f2000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000004',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
 ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','named_remote'),
 ('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','named_remote'),
 ('f2000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003','named_remote'),
 ('f2000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000004','named_remote');
insert into public.user_permissions(user_id,permission_code) values
 ('f1000000-0000-4000-8000-000000000001','dies.records_manage'),
 ('f1000000-0000-4000-8000-000000000001','dies.settings_manage'),
 ('f1000000-0000-4000-8000-000000000001','dies.designs_edit'),
 ('f1000000-0000-4000-8000-000000000002','dies.orders_manage'),
 ('f1000000-0000-4000-8000-000000000003','dies.receive');

create temp table order_ids(name text primary key, value uuid) on commit drop;
grant all on order_ids to authenticated;
insert into order_ids values
 ('press','f4000000-0000-4000-8000-000000000001'),('finisher','f4000000-0000-4000-8000-000000000002'),
 ('a','f5000000-0000-4000-8000-00000000000a'),('b','f5000000-0000-4000-8000-00000000000b'),('c','f5000000-0000-4000-8000-00000000000c'),
 ('order_a','f6000000-0000-4000-8000-000000000001'),('receipt1','f6000000-0000-4000-8000-000000000002');
create function pg_temp.oid_(n text) returns uuid language sql as $$ select value from order_ids where name = n; $$;
create function pg_temp.odesign(id uuid, name text) returns jsonb language sql as $$
  select jsonb_build_object('id',id::text,'name',name,'pressProfileId',pg_temp.oid_('press')::text,'finisherProfileId',pg_temp.oid_('finisher')::text,'dieCutMode','semiRotary',
    'label',jsonb_build_object('shape','rectangle','widthMm',50,'lengthMm',30,'cornerRadiusMm',0,'rotationDegrees',0),
    'layout',jsonb_build_object('labelsAcross',4,'labelsAround',6,'gapAcrossMm',3,'gapAroundMm',3,'autoCenter',true,'staggered',false),
    'cuttingMarginMm',10,'leadingPlateMarginMm',0,'trailingPlateMarginMm',0,
    'plateMarginsVerification','unknown','physicalWebVerification','unknown','registrationRequirementsVerification','unknown',
    'sensorRequirementsVerification','unknown','tolerancesVerification','unknown','operatorReviewVerification','unknown',
    'certificate',jsonb_build_object('perforation',false),'archived',false,'createdAt','2026-12-17T00:00:00.000Z','updatedAt','2026-12-17T00:00:00.000Z');
$$;
create function pg_temp.over(die uuid) returns bigint language sql as $$ select version from public.list_die_types(true) where id = die; $$;
create function pg_temp.oqty(die uuid) returns integer language sql as $$ select usable_quantity from public.list_die_types(true) where id = die; $$;
-- Temp views give the helpers a row type; the functions still run as the caller.
create temp view oalerts as select * from public.list_die_alerts(false);
create temp view oorders as select * from public.list_die_orders(false);
grant select on oalerts, oorders to authenticated;
create function pg_temp.oalert(die uuid) returns oalerts language sql as $$ select * from oalerts where die_type_id = die; $$;
create function pg_temp.oorder(die uuid) returns oorders language sql as $$ select * from oorders where die_type_id = die; $$;

-- Manager: profiles and three dies. A (1, threshold 1) and C (0, threshold 2) open alerts on creation; B (3, threshold 1) does not.
set local role authenticated;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare pv uuid; fv uuid;
begin
  pv := public.publish_die_machine_profile_version(pg_temp.oid_('press'),'press',null,
    jsonb_build_object('id',pg_temp.oid_('press')::text,'name','TEST press','manufacturer','T','model','P','maxPrintableWidthMm',317,'maxPrintRepeatMm',980,'locallyVerified',true),'TEST ONLY');
  fv := public.publish_die_machine_profile_version(pg_temp.oid_('finisher'),'finisher',null,
    jsonb_build_object('id',pg_temp.oid_('finisher')::text,'name','TEST finisher','manufacturer','T','model','F','maxWebWidthMm',333,'maxSemiRotaryRepeatMm',558.8,
      'supportedModes',jsonb_build_array('semiRotary'),'defaultCuttingMarginMm',10,'defaultDistortionFactor',1,'physicalWebCheckRequiredForOrdering',true,
      'registrationMarkCheckRequiredForReview',true,'sensorCheckRequiredForReview',true,'tolerancesCheckRequiredForReview',false,'dielineReferenceRequiredForReview',true,
      'supplierNotesRequiredForReview',false,'operatorReviewRequiredForReview',false,'cylinders','[]'::jsonb),'TEST ONLY');
  perform public.create_die_type(gen_random_uuid(),'WO-A',pg_temp.odesign(pg_temp.oid_('a'),'TEST order die A'),pv,fv,1,1);
  perform public.create_die_type(gen_random_uuid(),'WO-B',pg_temp.odesign(pg_temp.oid_('b'),'TEST order die B'),pv,fv,3,1);
  perform public.create_die_type(gen_random_uuid(),'WO-C',pg_temp.odesign(pg_temp.oid_('c'),'TEST order die C'),pv,fv,0,2);
  if (pg_temp.oalert(pg_temp.oid_('a'))).state <> 'needs_ordering' or (pg_temp.oalert(pg_temp.oid_('c'))).state <> 'needs_ordering'
     or (pg_temp.oalert(pg_temp.oid_('b'))).id is not null then raise exception 'Setup alerts wrong'; end if;
  begin perform public.record_die_order(gen_random_uuid(),(pg_temp.oalert(pg_temp.oid_('a'))).id,(pg_temp.oalert(pg_temp.oid_('a'))).version,1,current_date+7,null);
    raise exception 'Manager without orders_manage recorded'; exception when insufficient_privilege then null; end;
end $$;

-- Only purchasers with MFA record orders (D-182, D-196).
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ begin
  begin perform public.record_die_order(gen_random_uuid(),(pg_temp.oalert(pg_temp.oid_('a'))).id,(pg_temp.oalert(pg_temp.oid_('a'))).version,1,current_date+7,null);
    raise exception 'AAL1 order accepted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000003","session_id":"f2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ begin
  begin perform public.record_die_order(gen_random_uuid(),(pg_temp.oalert(pg_temp.oid_('a'))).id,(pg_temp.oalert(pg_temp.oid_('a'))).version,1,current_date+7,null);
    raise exception 'Receiver recorded order'; exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$
declare alert record; o uuid; ord record; v bigint;
begin
  alert := pg_temp.oalert(pg_temp.oid_('a'));
  begin perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,0,current_date+7,null); raise exception 'Zero order accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,1,null,null); raise exception 'Order without date accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.record_die_order(gen_random_uuid(),alert.id,alert.version - 1,1,current_date+7,null); raise exception 'Stale alert accepted';
    exception when serialization_failure then null; end;
  begin perform public.record_die_order(gen_random_uuid(),gen_random_uuid(),1,1,current_date+7,null); raise exception 'Unknown alert accepted';
    exception when invalid_parameter_value then null; end;
  o := public.record_die_order(pg_temp.oid_('order_a'),alert.id,alert.version,2,current_date+7,'  TEST-PO-1  ');
  ord := pg_temp.oorder(pg_temp.oid_('a'));
  if ord.id <> o or ord.ordered_quantity <> 2 or ord.received_quantity <> 0 or ord.outstanding_quantity <> 2 or ord.reference <> 'TEST-PO-1'
     or ord.overdue or ord.status <> 'open' or ord.created_by_name <> 'TEST ONLY Order Purchaser' then raise exception 'Order row wrong: %', ord; end if;
  if (pg_temp.oalert(pg_temp.oid_('a'))).state <> 'ordered' then raise exception 'Alert not ordered'; end if;
  -- Replays return the same order; a different payload under the same id conflicts.
  if public.record_die_order(pg_temp.oid_('order_a'),alert.id,alert.version,2,current_date+7,'TEST-PO-1') <> o then raise exception 'Order replay failed'; end if;
  begin perform public.record_die_order(pg_temp.oid_('order_a'),alert.id,alert.version,3,current_date+7,'TEST-PO-1'); raise exception 'Conflicting replay accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_OPERATION_CONFLICT' then raise; end if; end;
  -- An alert that is already Ordered takes no second order (D-196).
  alert := pg_temp.oalert(pg_temp.oid_('a'));
  begin perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,1,current_date+7,null); raise exception 'Second order accepted';
    exception when invalid_parameter_value then null; end;
  -- Edits: stale, no-op and valid change with before/after history.
  begin perform public.edit_die_order(o,ord.version - 1,3,current_date+7,'TEST-PO-1',null); raise exception 'Stale edit accepted';
    exception when serialization_failure then null; end;
  begin perform public.edit_die_order(o,ord.version,2,current_date+7,'TEST-PO-1',null); raise exception 'No-op edit accepted';
    exception when invalid_parameter_value then null; end;
  v := public.edit_die_order(o,ord.version,3,current_date+10,'TEST-PO-1b','TEST supplier asked');
  ord := pg_temp.oorder(pg_temp.oid_('a'));
  if ord.version <> v or ord.ordered_quantity <> 3 or ord.expected_date <> current_date+10 or ord.reference <> 'TEST-PO-1b' then raise exception 'Edit wrong'; end if;
  -- The replay check compares with the order as first recorded, not as edited.
  if public.record_die_order(pg_temp.oid_('order_a'),alert.id,1,2,current_date+7,'TEST-PO-1') <> o then raise exception 'Replay after edit failed'; end if;
end $$;

-- Viewer: sees orders, cannot receive.
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000004","session_id":"f2000000-0000-4000-8000-000000000004","aal":"aal1"}';
do $$ declare ord record; begin
  ord := pg_temp.oorder(pg_temp.oid_('a'));
  if ord.id is null then raise exception 'Viewer cannot see orders'; end if;
  begin perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version,1,null); raise exception 'Viewer received'; exception when insufficient_privilege then null; end;
end $$;

-- Receiver (non-protected permission, AAL1): partial receipt, replay, limits (D-180, D-198).
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000003","session_id":"f2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ declare ord record; v bigint; begin
  ord := pg_temp.oorder(pg_temp.oid_('a'));
  begin perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version,4,null); raise exception 'Over-receipt accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_EXCEEDS_OUTSTANDING' then raise; end if; end;
  begin perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version - 1,1,null); raise exception 'Stale receipt accepted';
    exception when serialization_failure then null; end;
  v := public.confirm_die_receipt(pg_temp.oid_('receipt1'),ord.id,ord.version,1,'TEST delivery note 1');
  if pg_temp.oqty(pg_temp.oid_('a')) <> 2 then raise exception 'Receipt did not add stock'; end if;
  ord := pg_temp.oorder(pg_temp.oid_('a'));
  if ord.version <> v or ord.received_quantity <> 1 or ord.outstanding_quantity <> 2 or ord.status <> 'open' then raise exception 'Partial receipt wrong'; end if;
  -- Above the threshold now: the need disappears while the balance stays open (D-193, D-180).
  if (pg_temp.oalert(pg_temp.oid_('a'))).state <> 'no_longer_needed' then raise exception 'Partial receipt alert wrong'; end if;
  -- An uncertain retry adds nothing; the same id with another quantity conflicts.
  if public.confirm_die_receipt(pg_temp.oid_('receipt1'),ord.id,1,1,'TEST delivery note 1') <> v or pg_temp.oqty(pg_temp.oid_('a')) <> 2 then raise exception 'Receipt replay wrong'; end if;
  begin perform public.confirm_die_receipt(pg_temp.oid_('receipt1'),ord.id,ord.version,2,null); raise exception 'Conflicting receipt replay accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_OPERATION_CONFLICT' then raise; end if; end;
  if not exists(select 1 from public.list_die_type_history(pg_temp.oid_('a')) where entry_kind = 'quantity' and action = 'receipt' and quantity_before = 1 and quantity_after = 2)
    then raise exception 'Receipt movement missing'; end if;
end $$;

-- Purchaser: never below received; an open order blocks closing its alert.
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare ord record; alert record; begin
  ord := pg_temp.oorder(pg_temp.oid_('a'));
  begin perform public.edit_die_order(ord.id,ord.version,1,ord.expected_date,ord.reference,null); raise exception 'Edit to received accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_BELOW_RECEIVED' then raise; end if; end;
  begin perform public.cancel_die_order(ord.id,ord.version,'TEST'); raise exception 'Cancel after receipt accepted';
    exception when invalid_parameter_value then null; end;
  alert := pg_temp.oalert(pg_temp.oid_('a'));
  begin perform public.close_die_alert(alert.id,alert.version,'TEST'); raise exception 'Closed alert with open order';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_ORDER_OPEN' then raise; end if; end;
end $$;

-- Manager: archive blocked while ordered; a correction that brings the need back reopens the alert as Ordered.
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  begin perform public.set_die_archived(pg_temp.oid_('a'),pg_temp.over(pg_temp.oid_('a')),true,'TEST'); raise exception 'Archived with open order';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_ORDER_OPEN' then raise; end if; end;
  perform public.correct_die_quantity(gen_random_uuid(),pg_temp.oid_('a'),pg_temp.over(pg_temp.oid_('a')),0,'TEST two found damaged');
  if (pg_temp.oalert(pg_temp.oid_('a'))).state <> 'ordered' then raise exception 'Reopen with open order not Ordered'; end if;
end $$;

-- Receiver: the rest arrives; it lifts the quantity above the threshold, so the alert resolves (D-180).
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000003","session_id":"f2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ declare ord record; alert_id uuid; begin
  ord := pg_temp.oorder(pg_temp.oid_('a')); alert_id := ord.alert_id;
  perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version,2,null);
  if pg_temp.oqty(pg_temp.oid_('a')) <> 2 or (pg_temp.oorder(pg_temp.oid_('a'))).id is not null then raise exception 'Full receipt wrong'; end if;
  if (select status from public.list_die_orders(true) where id = ord.id) <> 'received' then raise exception 'Order not received'; end if;
  if (pg_temp.oalert(pg_temp.oid_('a'))).id is not null or (select state from public.list_die_alerts(true) where id = alert_id) <> 'resolved' then raise exception 'Alert not resolved'; end if;
  begin perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version + 1,1,null); raise exception 'Receipt on received order accepted';
    exception when invalid_parameter_value then null; end;
end $$;

-- Short order (D-197): C stays at or below its threshold after a full receipt.
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000004","session_id":"f2000000-0000-4000-8000-000000000004","aal":"aal1"}';
do $$ declare alert record; begin
  alert := pg_temp.oalert(pg_temp.oid_('c'));
  perform public.acknowledge_die_alert(alert.id,alert.version);
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare alert record; begin
  alert := pg_temp.oalert(pg_temp.oid_('c'));
  if alert.acknowledged_at is null then raise exception 'Acknowledge missing'; end if;
  perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,1,current_date+7,null);
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000003","session_id":"f2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ declare ord record; alert record; begin
  ord := pg_temp.oorder(pg_temp.oid_('c'));
  perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version,1,null);
  alert := pg_temp.oalert(pg_temp.oid_('c'));
  if pg_temp.oqty(pg_temp.oid_('c')) <> 1 or alert.id <> ord.alert_id or alert.state <> 'needs_ordering' or alert.acknowledged_at is not null then
    raise exception 'Short order alert wrong: %', alert; end if;
end $$;

-- Cancel and remainder closure return to Needs ordering while the need remains (D-181).
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare alert record; ord record; begin
  alert := pg_temp.oalert(pg_temp.oid_('c'));
  perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,3,current_date+7,'TEST-PO-C2');
  ord := pg_temp.oorder(pg_temp.oid_('c'));
  begin perform public.cancel_die_order(ord.id,ord.version,'  '); raise exception 'Cancel without reason accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.close_die_order_remainder(ord.id,ord.version,'TEST'); raise exception 'Remainder close on unreceived accepted';
    exception when invalid_parameter_value then null; end;
  perform public.cancel_die_order(ord.id,ord.version,'TEST supplier cannot deliver');
  if (select status from public.list_die_orders(true) where id = ord.id) <> 'cancelled' or (pg_temp.oalert(pg_temp.oid_('c'))).state <> 'needs_ordering' then
    raise exception 'Cancel wrong'; end if;
  alert := pg_temp.oalert(pg_temp.oid_('c'));
  perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,3,current_date+7,'TEST-PO-C3');
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000003","session_id":"f2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ declare ord record; begin
  ord := pg_temp.oorder(pg_temp.oid_('c'));
  perform public.confirm_die_receipt(gen_random_uuid(),ord.id,ord.version,1,null);
  if (pg_temp.oalert(pg_temp.oid_('c'))).state <> 'ordered' then raise exception 'Partial below threshold should stay Ordered'; end if;
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare ord record; alert record; begin
  ord := pg_temp.oorder(pg_temp.oid_('c'));
  perform public.close_die_order_remainder(ord.id,ord.version,'TEST rest backordered too long');
  if (select status from public.list_die_orders(true) where id = ord.id) <> 'remainder_closed' or (pg_temp.oalert(pg_temp.oid_('c'))).state <> 'needs_ordering'
     or pg_temp.oqty(pg_temp.oid_('c')) <> 2 then raise exception 'Remainder close wrong'; end if;
  -- An expected date already passed is shown overdue (Copenhagen date).
  alert := pg_temp.oalert(pg_temp.oid_('c'));
  perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,1,current_date-3,null);
  if not (pg_temp.oorder(pg_temp.oid_('c'))).overdue then raise exception 'Overdue not derived'; end if;
end $$;

-- Cancelling after the need disappeared leaves No longer needed, which can then be closed.
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  perform public.set_die_threshold(pg_temp.oid_('b'),pg_temp.over(pg_temp.oid_('b')),3,'TEST raise');
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare alert record; begin
  alert := pg_temp.oalert(pg_temp.oid_('b'));
  perform public.record_die_order(gen_random_uuid(),alert.id,alert.version,2,current_date+7,null);
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  perform public.correct_die_quantity(gen_random_uuid(),pg_temp.oid_('b'),pg_temp.over(pg_temp.oid_('b')),6,'TEST found box');
  if (pg_temp.oalert(pg_temp.oid_('b'))).state <> 'no_longer_needed' then raise exception 'B need not cleared'; end if;
end $$;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000002","session_id":"f2000000-0000-4000-8000-000000000002","aal":"aal2"}';
do $$ declare ord record; alert record; begin
  ord := pg_temp.oorder(pg_temp.oid_('b'));
  perform public.cancel_die_order(ord.id,ord.version,'TEST not needed');
  alert := pg_temp.oalert(pg_temp.oid_('b'));
  if alert.state <> 'no_longer_needed' then raise exception 'Cancel without need changed state'; end if;
  perform public.close_die_alert(alert.id,alert.version,'TEST stock found');
  if not exists(select 1 from public.list_die_type_history(pg_temp.oid_('b')) where entry_kind = 'order' and action = 'cancel' and reason like '%TEST not needed%')
    then raise exception 'Order cancel not in history'; end if;
  if not exists(select 1 from public.list_die_type_history(pg_temp.oid_('b')) where entry_kind = 'alert' and action = 'order_cancelled')
    then raise exception 'Alert order event not in history'; end if;
end $$;

-- Evidence and direct access.
reset role;
do $$ begin
  begin update app_private.die_receipts set note = 'x'; raise exception 'Receipt update allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin delete from app_private.die_order_history; raise exception 'Order history delete allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin delete from app_private.die_orders; raise exception 'Order delete allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin update app_private.die_orders set received_quantity = ordered_quantity + 1 where die_type_id = 'f5000000-0000-4000-8000-00000000000c';
    raise exception 'Over-received order allowed'; exception when check_violation then null; end;
  begin insert into app_private.die_orders(operation_id, alert_id, die_type_id, ordered_quantity, expected_date, created_by, updated_by)
    select gen_random_uuid(), alert_id, die_type_id, 1, current_date, created_by, created_by from app_private.die_orders where die_type_id = 'f5000000-0000-4000-8000-00000000000c' and status = 'open';
    raise exception 'Second open order allowed'; exception when unique_violation then null; end;
  if has_table_privilege('authenticated','app_private.die_orders','select') or has_table_privilege('authenticated','app_private.die_receipts','insert')
    or has_function_privilege('anon','public.confirm_die_receipt(uuid,uuid,bigint,integer,text)','execute')
    or has_function_privilege('authenticated','app_private.die_stop_order(uuid,bigint,text,text)','execute')
    or has_function_privilege('authenticated','app_private.die_alert_after_order(app_private.die_orders,text,uuid,text)','execute') then raise exception 'Direct access allowed'; end if;
  if (select count(*) from public.security_audit_events where action_code like 'dies.order.%') <> 14 then
    raise exception 'Order audit count wrong: %', (select count(*) from public.security_audit_events where action_code like 'dies.order.%');
  end if;
  if not exists(select 1 from public.permission_definitions where code = 'dies.receive' and not is_protected) then raise exception 'dies.receive missing'; end if;
end $$;
