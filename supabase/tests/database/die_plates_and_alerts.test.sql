-- Synthetic-only regression for die slice 4 (plates and alerts). Run after the
-- slice 3 and slice 4 migrations on an approved isolated test database; the
-- caller rolls everything back. All names and values are TEST ONLY.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
 ('e1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','plate-manager@example.invalid','',now(),now()),
 ('e1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','plate-operator@example.invalid','',now(),now()),
 ('e1000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','plate-purchaser@example.invalid','',now(),now()),
 ('e1000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','plate-viewer@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
 ('e1000000-0000-4000-8000-000000000001','test.plate.manager','test.plate.manager','TEST ONLY Plate Manager'),
 ('e1000000-0000-4000-8000-000000000002','test.plate.operator','test.plate.operator','TEST ONLY Plate Operator'),
 ('e1000000-0000-4000-8000-000000000003','test.plate.purchaser','test.plate.purchaser','TEST ONLY Plate Purchaser'),
 ('e1000000-0000-4000-8000-000000000004','test.plate.viewer','test.plate.viewer','TEST ONLY Plate Viewer');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
 ('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal1'),
 ('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003',now(),now(),now(),'aal2'),
 ('e2000000-0000-4000-8000-000000000004','e1000000-0000-4000-8000-000000000004',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
 ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','named_remote'),
 ('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','named_remote'),
 ('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003','named_remote'),
 ('e2000000-0000-4000-8000-000000000004','e1000000-0000-4000-8000-000000000004','named_remote');
insert into public.user_permissions(user_id,permission_code) values
 ('e1000000-0000-4000-8000-000000000001','dies.records_manage'),
 ('e1000000-0000-4000-8000-000000000001','dies.settings_manage'),
 ('e1000000-0000-4000-8000-000000000001','dies.designs_edit'),
 ('e1000000-0000-4000-8000-000000000002','dies.plates_operate'),
 ('e1000000-0000-4000-8000-000000000003','dies.orders_manage');
insert into app_private.label_calculator_presets(id,label,max_lanes,labels_per_click,extra_clicks,calculation_type,active) values
 ('e3000000-0000-4000-8000-000000000001','TEST ONLY preset 1',4,8,2,'standard',true),
 ('e3000000-0000-4000-8000-000000000002','TEST ONLY preset 2',4,8,2,'standard',true),
 ('e3000000-0000-4000-8000-000000000003','TEST ONLY preset inactive',4,8,2,'standard',false);

create function pg_temp.design(id uuid, name text, press uuid, finisher uuid) returns jsonb language sql as $$
  select jsonb_build_object('id',id::text,'name',name,'pressProfileId',press::text,'finisherProfileId',finisher::text,'dieCutMode','semiRotary',
    'label',jsonb_build_object('shape','rectangle','widthMm',50,'lengthMm',30,'cornerRadiusMm',0,'rotationDegrees',0),
    'layout',jsonb_build_object('labelsAcross',4,'labelsAround',6,'gapAcrossMm',3,'gapAroundMm',3,'autoCenter',true,'staggered',false),
    'cuttingMarginMm',10,'leadingPlateMarginMm',0,'trailingPlateMarginMm',0,
    'plateMarginsVerification','unknown','physicalWebVerification','unknown','registrationRequirementsVerification','unknown',
    'sensorRequirementsVerification','unknown','tolerancesVerification','unknown','operatorReviewVerification','unknown',
    'certificate',jsonb_build_object('perforation',false),'archived',false,'createdAt','2026-12-17T00:00:00.000Z','updatedAt','2026-12-17T00:00:00.000Z');
$$;
create function pg_temp.ver(die uuid) returns bigint language sql as $$ select version from public.list_die_types(true) where id = die; $$;
create function pg_temp.qty(die uuid) returns integer language sql as $$ select usable_quantity from public.list_die_types(true) where id = die; $$;
create function pg_temp.alert_state(die uuid) returns text language sql as $$
  select state from public.list_die_alerts(false) where die_type_id = die;
$$;
create function pg_temp.plate_of(preset uuid) returns uuid language sql as $$
  select die_type_id from public.list_die_preset_assignments() where preset_id = preset;
$$;

create temp table plate_ids(name text primary key, value uuid) on commit drop;
grant all on plate_ids to authenticated;
insert into plate_ids values
 ('press','e4000000-0000-4000-8000-000000000001'),('finisher','e4000000-0000-4000-8000-000000000002'),
 ('a','e5000000-0000-4000-8000-00000000000a'),('b','e5000000-0000-4000-8000-00000000000b'),('c','e5000000-0000-4000-8000-00000000000c'),
 ('p1','e3000000-0000-4000-8000-000000000001'),('p2','e3000000-0000-4000-8000-000000000002'),('p3','e3000000-0000-4000-8000-000000000003'),
 ('discard1','e6000000-0000-4000-8000-000000000001');
create function pg_temp.id(n text) returns uuid language sql as $$ select value from plate_ids where name = n; $$;

-- Manager: profiles and three dies. C starts at its threshold, so its alert opens on creation.
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare pv uuid; fv uuid;
begin
  pv := public.publish_die_machine_profile_version(pg_temp.id('press'),'press',null,
    jsonb_build_object('id',pg_temp.id('press')::text,'name','TEST press','manufacturer','T','model','P','maxPrintableWidthMm',317,'maxPrintRepeatMm',980,'locallyVerified',true),'TEST ONLY');
  fv := public.publish_die_machine_profile_version(pg_temp.id('finisher'),'finisher',null,
    jsonb_build_object('id',pg_temp.id('finisher')::text,'name','TEST finisher','manufacturer','T','model','F','maxWebWidthMm',333,'maxSemiRotaryRepeatMm',558.8,
      'supportedModes',jsonb_build_array('semiRotary'),'defaultCuttingMarginMm',10,'defaultDistortionFactor',1,'physicalWebCheckRequiredForOrdering',true,
      'registrationMarkCheckRequiredForReview',true,'sensorCheckRequiredForReview',true,'tolerancesCheckRequiredForReview',false,'dielineReferenceRequiredForReview',true,
      'supplierNotesRequiredForReview',false,'operatorReviewRequiredForReview',false,'cylinders','[]'::jsonb),'TEST ONLY');
  perform public.create_die_type(gen_random_uuid(),'W-A',pg_temp.design(pg_temp.id('a'),'TEST die A',pg_temp.id('press'),pg_temp.id('finisher')),pv,fv,3,1);
  perform public.create_die_type(gen_random_uuid(),'W-B',pg_temp.design(pg_temp.id('b'),'TEST die B',pg_temp.id('press'),pg_temp.id('finisher')),pv,fv,2,0);
  perform public.create_die_type(gen_random_uuid(),'W-C',pg_temp.design(pg_temp.id('c'),'TEST die C',pg_temp.id('press'),pg_temp.id('finisher')),pv,fv,1,1);
  if pg_temp.alert_state(pg_temp.id('c')) is distinct from 'needs_ordering' then raise exception 'C alert not opened at threshold'; end if;
  if pg_temp.alert_state(pg_temp.id('a')) is not null or pg_temp.alert_state(pg_temp.id('b')) is not null then raise exception 'Unexpected alert'; end if;
  begin perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),pg_temp.id('p1')); raise exception 'Manager without plates_operate assigned';
    exception when insufficient_privilege then null; end;
end $$;

-- Operator (non-protected permission, AAL1): assignments and conflicts.
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000002","session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare op uuid := gen_random_uuid(); v bigint;
begin
  v := public.assign_die_plate(op,pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),pg_temp.id('p1'));
  if pg_temp.plate_of(pg_temp.id('p1')) <> pg_temp.id('a') then raise exception 'Assignment missing'; end if;
  if public.assign_die_plate(op,pg_temp.id('a'),1,pg_temp.id('p1')) <> v then raise exception 'Assign replay failed'; end if;
  begin perform public.assign_die_plate(op,pg_temp.id('b'),1,pg_temp.id('p1')); raise exception 'Conflicting replay accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_OPERATION_CONFLICT' then raise; end if; end;
  begin perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),pg_temp.id('p1')); raise exception 'Second plate on preset accepted';
    exception when unique_violation then if sqlerrm <> 'PRINTLAB_PLATE_ASSIGNED' then raise; end if; end;
  begin perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),pg_temp.id('p2')); raise exception 'Plate on two presets accepted';
    exception when unique_violation then null; end;
  begin perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),pg_temp.id('p3')); raise exception 'Inactive preset accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b'))-1,pg_temp.id('p2')); raise exception 'Stale assign accepted';
    exception when serialization_failure then null; end;
  perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),pg_temp.id('p2'));
  begin perform public.correct_die_quantity(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),5,'TEST'); raise exception 'Operator correction allowed';
    exception when insufficient_privilege then null; end;
end $$;

-- Damaged plates (D-178/D-179) and threshold-driven alerts (D-193).
do $$
declare v bigint; movements_before integer;
begin
  -- Spare available: A 3 -> 2, same type stays, 2 > threshold 1: no alert.
  perform public.replace_damaged_plate(pg_temp.id('discard1'),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST torn edge','same',null,null);
  if pg_temp.qty(pg_temp.id('a')) <> 2 or pg_temp.plate_of(pg_temp.id('p1')) <> pg_temp.id('a') or pg_temp.alert_state(pg_temp.id('a')) is not null then raise exception 'Discard keep wrong'; end if;
  -- Retrying the same request does not discard twice.
  select count(*) into movements_before from public.list_die_type_history(pg_temp.id('a')) where entry_kind = 'quantity';
  perform public.replace_damaged_plate(pg_temp.id('discard1'),pg_temp.id('a'),1,'TEST torn edge','same',null,null);
  if pg_temp.qty(pg_temp.id('a')) <> 2 or (select count(*) from public.list_die_type_history(pg_temp.id('a')) where entry_kind = 'quantity') <> movements_before then
    raise exception 'Replay discarded twice'; end if;
  begin perform public.replace_damaged_plate(pg_temp.id('discard1'),pg_temp.id('b'),1,'TEST','same',null,null); raise exception 'Conflicting discard replay accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_OPERATION_CONFLICT' then raise; end if; end;
  begin perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),' ','same',null,null); raise exception 'Blank reason accepted';
    exception when invalid_parameter_value then null; end;
  -- A 2 -> 1 reaches the threshold: alert opens.
  perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST worn','same',null,null);
  if pg_temp.alert_state(pg_temp.id('a')) is distinct from 'needs_ordering' then raise exception 'Alert not opened at threshold'; end if;
  -- No spare left.
  begin perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST','same',null,null); raise exception 'Keep without spare accepted';
    exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_NO_SPARE' then raise; end if; end;
  -- Switching to B fails while B is on preset 2, and nothing changes.
  begin perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST','switch',pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')));
    raise exception 'Switch to assigned plate accepted'; exception when unique_violation then null; end;
  if pg_temp.qty(pg_temp.id('a')) <> 1 or pg_temp.plate_of(pg_temp.id('p1')) <> pg_temp.id('a') then raise exception 'Rejected switch changed state'; end if;
end $$;

-- Any signed-in user may acknowledge; acknowledgment does not resolve (D-180).
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000004","session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}';
do $$
declare alert record;
begin
  select * into alert from public.list_die_alerts(false) where die_type_id = pg_temp.id('a');
  perform public.acknowledge_die_alert(alert.id, alert.version);
  if (select acknowledged_by_name from public.list_die_alerts(false) where die_type_id = pg_temp.id('a')) <> 'TEST ONLY Plate Viewer'
    or pg_temp.alert_state(pg_temp.id('a')) <> 'needs_ordering' then raise exception 'Acknowledge wrong'; end if;
  begin perform public.acknowledge_die_alert(alert.id, alert.version); raise exception 'Stale acknowledge accepted'; exception when serialization_failure then null; end;
  begin perform public.remove_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),'TEST'); raise exception 'Viewer removed plate';
    exception when insufficient_privilege then null; end;
end $$;

-- Operator frees B, then replaces A's last plate with B: A 1 -> 0 re-flags the open alert.
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000002","session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ begin
  begin perform public.remove_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),''); raise exception 'Remove without reason accepted';
    exception when invalid_parameter_value then null; end;
  perform public.remove_die_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),'TEST moved');
  if pg_temp.plate_of(pg_temp.id('p2')) is not null then raise exception 'Remove failed'; end if;
  perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST cracked','switch',pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')));
  if pg_temp.qty(pg_temp.id('a')) <> 0 or pg_temp.plate_of(pg_temp.id('p1')) <> pg_temp.id('b') or pg_temp.qty(pg_temp.id('b')) <> 2 then raise exception 'Switch wrong'; end if;
  if (select acknowledged_at from public.list_die_alerts(false) where die_type_id = pg_temp.id('a')) is not null then raise exception 'Re-flag kept acknowledgment'; end if;
  if (select count(*) from public.list_die_alerts(true) where die_type_id = pg_temp.id('a')) <> 1 then raise exception 'Duplicate alert'; end if;
  -- With no plate on the die, the damaged flow is refused.
  begin perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST','none',null,null); raise exception 'Discard of unassigned die accepted';
    exception when invalid_parameter_value then null; end;
  -- No replacement: B 2 -> 1, preset shows no plate; B threshold 0, so no alert.
  perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('b'),pg_temp.ver(pg_temp.id('b')),'TEST bent','none',null,null);
  if pg_temp.plate_of(pg_temp.id('p1')) is not null or pg_temp.qty(pg_temp.id('b')) <> 1 or pg_temp.alert_state(pg_temp.id('b')) is not null then raise exception 'Discard clear wrong'; end if;
end $$;

-- Correction restores A above the threshold: alert becomes No longer needed (D-187); lowering C's threshold does the same.
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  begin perform public.correct_die_quantity(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),-1,'TEST'); raise exception 'Negative correction accepted';
    exception when invalid_parameter_value then null; end;
  perform public.correct_die_quantity(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),3,'TEST counted');
  if pg_temp.alert_state(pg_temp.id('a')) <> 'no_longer_needed' then raise exception 'Need not cleared'; end if;
  perform public.set_die_threshold(pg_temp.id('c'),pg_temp.ver(pg_temp.id('c')),0,'TEST lower');
  if pg_temp.alert_state(pg_temp.id('c')) <> 'no_longer_needed' then raise exception 'Threshold change not evaluated'; end if;
  -- Raising it again while not closed re-opens the same alert.
  perform public.set_die_threshold(pg_temp.id('c'),pg_temp.ver(pg_temp.id('c')),2,'TEST raise');
  if pg_temp.alert_state(pg_temp.id('c')) <> 'needs_ordering' or (select count(*) from public.list_die_alerts(true) where die_type_id = pg_temp.id('c')) <> 1 then
    raise exception 'Reopen wrong'; end if;
end $$;

-- Closing needs dies.orders_manage (D-194) and only applies to No longer needed.
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000002","session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ declare alert record; begin
  select * into alert from public.list_die_alerts(false) where die_type_id = pg_temp.id('a');
  begin perform public.close_die_alert(alert.id, alert.version, 'TEST'); raise exception 'Operator closed alert'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000003","session_id":"e2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ declare alert record; begin
  select * into alert from public.list_die_alerts(false) where die_type_id = pg_temp.id('a');
  begin perform public.close_die_alert(alert.id, alert.version, 'TEST'); raise exception 'AAL1 close allowed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000003","session_id":"e2000000-0000-4000-8000-000000000003","aal":"aal2"}';
do $$ declare alert record; open_c record; begin
  select * into alert from public.list_die_alerts(false) where die_type_id = pg_temp.id('a');
  begin perform public.close_die_alert(alert.id, alert.version, ' '); raise exception 'Close without reason accepted'; exception when invalid_parameter_value then null; end;
  perform public.close_die_alert(alert.id, alert.version, 'TEST counted stock');
  if pg_temp.alert_state(pg_temp.id('a')) is not null or (select state from public.list_die_alerts(true) where id = alert.id) <> 'closed' then raise exception 'Close wrong'; end if;
  select * into open_c from public.list_die_alerts(false) where die_type_id = pg_temp.id('c');
  begin perform public.close_die_alert(open_c.id, open_c.version, 'TEST'); raise exception 'Closing a needed alert accepted'; exception when invalid_parameter_value then null; end;
end $$;

-- After closure a new drop opens a new alert; archiving clears the assignment and the need (D-186, D-187).
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000002","session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$ begin
  perform public.assign_die_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),pg_temp.id('p2'));
  perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST','same',null,null);
  perform public.replace_damaged_plate(gen_random_uuid(),pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),'TEST','same',null,null);
  if pg_temp.qty(pg_temp.id('a')) <> 1 or pg_temp.alert_state(pg_temp.id('a')) <> 'needs_ordering' or (select count(*) from public.list_die_alerts(true) where die_type_id = pg_temp.id('a')) <> 2 then
    raise exception 'New alert after closure wrong'; end if;
end $$;
set local request.jwt.claims = '{"sub":"e1000000-0000-4000-8000-000000000001","session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  perform public.set_die_archived(pg_temp.id('a'),pg_temp.ver(pg_temp.id('a')),true,'TEST retired');
  if pg_temp.plate_of(pg_temp.id('p2')) is not null or pg_temp.alert_state(pg_temp.id('a')) <> 'no_longer_needed' then raise exception 'Archive did not clear'; end if;
  if not exists(select 1 from public.list_die_type_history(pg_temp.id('a')) where entry_kind = 'plate' and action = 'archive_clear') then raise exception 'Archive clear not in history'; end if;
  if not exists(select 1 from public.list_die_type_history(pg_temp.id('a')) where entry_kind = 'alert' and action = 're_flagged') then raise exception 'Alert events not in history'; end if;
end $$;

-- Evidence and direct access.
reset role;
do $$ begin
  begin update app_private.die_preset_assignment_history set reason = 'x'; raise exception 'Plate history update allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin delete from app_private.die_purchase_alert_events; raise exception 'Alert event delete allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin delete from app_private.die_purchase_alerts; raise exception 'Alert delete allowed'; exception when object_not_in_prerequisite_state then null; end;
  if has_table_privilege('authenticated','app_private.die_preset_assignments','select') or has_table_privilege('authenticated','app_private.die_purchase_alerts','update')
    or has_function_privilege('anon','public.replace_damaged_plate(uuid,uuid,bigint,text,text,uuid,bigint)','execute')
    or has_function_privilege('authenticated','app_private.die_evaluate_alert(uuid,integer,uuid)','execute') then raise exception 'Direct access allowed'; end if;
  if (select count(*) from public.security_audit_events where action_code in ('dies.plate.assign','dies.plate.remove','dies.plate.discard','dies.quantity.correct',
    'dies.alert.acknowledge','dies.alert.close')) <> 13 then
    raise exception 'Plate/alert audit count wrong: %', (select count(*) from public.security_audit_events where action_code in ('dies.plate.assign','dies.plate.remove',
      'dies.plate.discard','dies.quantity.correct','dies.alert.acknowledge','dies.alert.close'));
  end if;
  -- Preset rows themselves are untouched by plate operations.
  if (select version from app_private.label_calculator_presets where id = 'e3000000-0000-4000-8000-000000000001') <> 1 then raise exception 'Preset row changed'; end if;
end $$;
