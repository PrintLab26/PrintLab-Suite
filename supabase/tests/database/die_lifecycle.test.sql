-- Synthetic-only acceptance story for die slice 7 (D-202): one made-up die
-- through every die workflow, as the different roles would do it, checking
-- stock, alert, order, file and audit evidence at each step. Run after the
-- Storage stub and the slice 3–6 migrations; the caller rolls back. TEST ONLY.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at)
select ('c8000000-0000-4000-8000-0000000000' || n)::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','story-' || n || '@example.invalid','',now(),now()
from unnest(array['01','02','03','04']) n;
insert into public.user_profiles(user_id,username,normalized_username,display_name)
select ('c8000000-0000-4000-8000-0000000000' || n)::uuid,'test.story.' || n,'test.story.' || n,'TEST ONLY Story ' || n
from unnest(array['01','02','03','04']) n;
-- 01 manager (aal2), 02 purchaser (aal2), 03 receiver, 04 plate operator.
-- Literal values so the aal column also accepts them where it is an enum (hosted Development).
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('c8100000-0000-4000-8000-000000000001','c8000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
 ('c8100000-0000-4000-8000-000000000002','c8000000-0000-4000-8000-000000000002',now(),now(),now(),'aal2'),
 ('c8100000-0000-4000-8000-000000000003','c8000000-0000-4000-8000-000000000003',now(),now(),now(),'aal1'),
 ('c8100000-0000-4000-8000-000000000004','c8000000-0000-4000-8000-000000000004',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode)
select ('c8100000-0000-4000-8000-0000000000' || n)::uuid,('c8000000-0000-4000-8000-0000000000' || n)::uuid,'named_remote'
from unnest(array['01','02','03','04']) n;
insert into public.user_permissions(user_id,permission_code) values
 ('c8000000-0000-4000-8000-000000000001','dies.records_manage'),('c8000000-0000-4000-8000-000000000001','dies.settings_manage'),
 ('c8000000-0000-4000-8000-000000000001','dies.designs_edit'),('c8000000-0000-4000-8000-000000000002','dies.orders_manage'),
 ('c8000000-0000-4000-8000-000000000003','dies.receive'),('c8000000-0000-4000-8000-000000000004','dies.plates_operate');
insert into app_private.label_calculator_presets(id,label,max_lanes,labels_per_click,extra_clicks,calculation_type,active) values
 ('c8300000-0000-4000-8000-000000000001','TEST ONLY story preset',4,8,2,'standard',true);

create temp table story(name text primary key, value uuid) on commit drop;
grant all on story to authenticated;
insert into story values ('press','c8400000-0000-4000-8000-000000000001'),('finisher','c8400000-0000-4000-8000-000000000002'),
 ('die','c8500000-0000-4000-8000-000000000001'),('preset','c8300000-0000-4000-8000-000000000001'),('file_op','c8600000-0000-4000-8000-000000000001');
create temp table story_mark on commit drop as select coalesce(max(id), 0) as audit_id from public.security_audit_events;
create function pg_temp.sid(n text) returns uuid language sql as $$ select value from story where name = n $$;
create function pg_temp.design(label text) returns jsonb language sql as $$
  select jsonb_build_object('id',pg_temp.sid('die')::text,'name',label,'pressProfileId',pg_temp.sid('press')::text,'finisherProfileId',pg_temp.sid('finisher')::text,'dieCutMode','semiRotary',
    'label',jsonb_build_object('shape','rectangle','widthMm',50,'lengthMm',30,'cornerRadiusMm',0,'rotationDegrees',0),
    'layout',jsonb_build_object('labelsAcross',4,'labelsAround',6,'gapAcrossMm',3,'gapAroundMm',3,'autoCenter',true,'staggered',false),
    'cuttingMarginMm',10,'leadingPlateMarginMm',0,'trailingPlateMarginMm',0,
    'plateMarginsVerification','unknown','physicalWebVerification','unknown','registrationRequirementsVerification','unknown',
    'sensorRequirementsVerification','unknown','tolerancesVerification','unknown','operatorReviewVerification','unknown',
    'certificate',jsonb_build_object('perforation',false),'archived',false,'createdAt','2026-12-17T00:00:00.000Z','updatedAt','2026-12-17T00:00:00.000Z');
$$;
create function pg_temp.qty() returns integer language sql as $$ select usable_quantity from public.list_die_types(true) where id = pg_temp.sid('die') $$;
create function pg_temp.ver() returns bigint language sql as $$ select version from public.list_die_types(true) where id = pg_temp.sid('die') $$;
create function pg_temp.alert_state() returns text language sql as $$ select state from public.list_die_alerts(true) where die_type_id = pg_temp.sid('die') order by flagged_at desc limit 1 $$;
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"c8000000-0000-4000-8000-0000000000%s","session_id":"c8100000-0000-4000-8000-0000000000%s","aal":"%s"}', n, n,
    case when n in ('01','02') then 'aal2' else 'aal1' end), true)::void;
$$;
insert into storage.objects(bucket_id, name, metadata) values
 ('die-attachments', pg_temp.sid('die') || '/' || pg_temp.sid('file_op') || '.pdf', '{"size":1000,"mimetype":"application/pdf"}');

set local role authenticated;

-- 1. The manager enters the machine profiles and creates the die with two plates, ordering below one.
select pg_temp.as_user('01');
do $$
declare pv uuid; fv uuid;
begin
  pv := public.publish_die_machine_profile_version(pg_temp.sid('press'),'press',null,
    jsonb_build_object('id',pg_temp.sid('press')::text,'name','TEST story press','manufacturer','T','model','P','maxPrintableWidthMm',317,'maxPrintRepeatMm',980,'locallyVerified',true),'TEST ONLY');
  fv := public.publish_die_machine_profile_version(pg_temp.sid('finisher'),'finisher',null,
    jsonb_build_object('id',pg_temp.sid('finisher')::text,'name','TEST story finisher','manufacturer','T','model','F','maxWebWidthMm',333,'maxSemiRotaryRepeatMm',558.8,
      'supportedModes',jsonb_build_array('semiRotary'),'defaultCuttingMarginMm',10,'defaultDistortionFactor',1,'physicalWebCheckRequiredForOrdering',true,
      'registrationMarkCheckRequiredForReview',true,'sensorCheckRequiredForReview',true,'tolerancesCheckRequiredForReview',false,'dielineReferenceRequiredForReview',true,
      'supplierNotesRequiredForReview',false,'operatorReviewRequiredForReview',false,'cylinders','[]'::jsonb),'TEST ONLY');
  insert into story values ('press_version', pv), ('finisher_version', fv);
  perform public.create_die_type(gen_random_uuid(),'STORY-1',pg_temp.design('TEST story die'),pv,fv,2,1);
  if pg_temp.qty() <> 2 or pg_temp.alert_state() is not null then raise exception 'Step 1: % plates, alert %', pg_temp.qty(), pg_temp.alert_state(); end if;
end $$;

-- 2. The press operator mounts the die on a label preset, then reports the mounted plate damaged and keeps the type with the spare.
select pg_temp.as_user('04');
do $$ begin
  perform public.assign_die_plate(gen_random_uuid(), pg_temp.sid('die'), pg_temp.ver(), pg_temp.sid('preset'));
  if (select count(*) from public.list_die_preset_assignments() where preset_id = pg_temp.sid('preset') and die_type_id = pg_temp.sid('die')) <> 1 then raise exception 'Step 2: plate not mounted'; end if;
  perform public.replace_damaged_plate(gen_random_uuid(), pg_temp.sid('die'), pg_temp.ver(), 'TEST story torn edge', 'same', null, null);
  if pg_temp.qty() <> 1 or pg_temp.alert_state() <> 'needs_ordering' then raise exception 'Step 2: % plates, alert %', pg_temp.qty(), pg_temp.alert_state(); end if;
end $$;

-- 3. The purchaser records the supplier order for two plates.
select pg_temp.as_user('02');
do $$
declare a record;
begin
  select * into a from public.list_die_alerts(false) where die_type_id = pg_temp.sid('die');
  perform public.record_die_order(gen_random_uuid(), a.id, a.version, 2, current_date + 7, 'TEST-STORY-PO');
  if pg_temp.alert_state() <> 'ordered' or pg_temp.qty() <> 1 then raise exception 'Step 3: alert %, % plates', pg_temp.alert_state(), pg_temp.qty(); end if;
end $$;

-- 4. Goods in receives one plate, then the second; the order completes and the alert resolves.
select pg_temp.as_user('03');
do $$
declare o record;
begin
  select * into o from public.list_die_orders(false) where die_type_id = pg_temp.sid('die');
  perform public.confirm_die_receipt(gen_random_uuid(), o.id, o.version, 1, 'TEST first box');
  select * into o from public.list_die_orders(false) where die_type_id = pg_temp.sid('die');
  if pg_temp.qty() <> 2 or o.outstanding_quantity <> 1 or o.status <> 'open' then raise exception 'Step 4a: % plates, order %', pg_temp.qty(), o; end if;
  perform public.confirm_die_receipt(gen_random_uuid(), o.id, o.version, 1, 'TEST second box');
  if pg_temp.qty() <> 3 or exists (select 1 from public.list_die_orders(false) where die_type_id = pg_temp.sid('die'))
     or (select status from public.list_die_orders(true) where die_type_id = pg_temp.sid('die')) <> 'received' or pg_temp.alert_state() <> 'resolved'
    then raise exception 'Step 4b: % plates, alert %', pg_temp.qty(), pg_temp.alert_state(); end if;
end $$;

-- 5. The manager saves a design change, adds the supplier dieline and archives that file again.
select pg_temp.as_user('01');
do $$
declare f uuid; v bigint;
begin
  v := pg_temp.ver();
  perform public.save_die_design(pg_temp.sid('die'), v, pg_temp.design('TEST story die renamed'), (select value from story where name = 'press_version'),
    (select value from story where name = 'finisher_version'), null);
  if pg_temp.ver() <> v + 1 or pg_temp.qty() <> 3 then raise exception 'Step 5: design save changed quantity'; end if;
  f := public.register_die_attachment(pg_temp.sid('file_op'), pg_temp.sid('die'), 'Supplier dieline', 'dieline.pdf',
    pg_temp.sid('die') || '/' || pg_temp.sid('file_op') || '.pdf', 'application/pdf', 1000, encode(sha256(convert_to('TEST story file', 'UTF8')), 'hex'));
  perform public.set_die_attachment_archived(f, (select version from public.list_die_attachments(pg_temp.sid('die'), true) where id = f), true, 'TEST superseded');
  if exists (select 1 from public.list_die_attachments(pg_temp.sid('die'), false)) or (select count(*) from public.list_die_attachments(pg_temp.sid('die'), true)) <> 1
    then raise exception 'Step 5: file archive wrong'; end if;
end $$;

-- 6. The operator takes the plate off the preset; the manager archives the die.
select pg_temp.as_user('04');
select public.remove_die_plate(gen_random_uuid(), pg_temp.sid('die'), pg_temp.ver(), 'TEST job finished') is not null as removed;
select pg_temp.as_user('01');
do $$ begin
  perform public.set_die_archived(pg_temp.sid('die'), pg_temp.ver(), true, 'TEST story complete');
  if not (select archived from public.list_die_types(true) where id = pg_temp.sid('die')) or pg_temp.qty() <> 3 then raise exception 'Step 6: archive wrong'; end if;
end $$;

-- Evidence: the die history shows every step, and one succeeded audit event exists per change.
do $$
declare history text[]; audit text[];
begin
  select array_agg(entry_kind || ':' || action order by entry_kind, action) into history from public.list_die_type_history(pg_temp.sid('die'));
  raise notice 'Story history: %', history;
  if history <> array['alert:no_longer_needed','alert:opened','alert:ordered','alert:resolved','file:archive','file:upload','order:record',
    'plate:assign','plate:discard_keep','plate:remove','quantity:discard','quantity:opening','quantity:receipt','quantity:receipt',
    'record:archive','record:create','record:save_design'] then raise exception 'Story history incomplete: %', history; end if;
  reset role;
  select array_agg(action_code order by id) into audit from public.security_audit_events
    where id > (select audit_id from story_mark) and actor_user_id in (select ('c8000000-0000-4000-8000-0000000000' || n)::uuid from unnest(array['01','02','03','04']) n);
  raise notice 'Story audit: %', audit;
  if audit <> array['dies.profile.publish','dies.profile.publish','dies.record.create','dies.plate.assign','dies.plate.discard','dies.order.record',
    'dies.order.receive','dies.order.receive','dies.design.save','dies.file.upload','dies.file.archive','dies.plate.remove','dies.record.archive']
    then raise exception 'Story audit trail wrong: %', audit; end if;
  if exists (select 1 from public.security_audit_events where id > (select audit_id from story_mark) and result_code <> 'succeeded') then raise exception 'Unexpected failed audit event'; end if;
end $$;
reset role;
