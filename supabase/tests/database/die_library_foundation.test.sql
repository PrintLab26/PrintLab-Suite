-- Synthetic-only regression for die slice 3 (library foundation). Run only on an
-- explicitly approved isolated test database after the migration. Everything is
-- rolled back by the caller. All names and values are TEST ONLY.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
 ('d1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','die-manager@example.invalid','',now(),now()),
 ('d1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','die-editor@example.invalid','',now(),now()),
 ('d1000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','die-operator@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
 ('d1000000-0000-4000-8000-000000000001','test.die.manager','test.die.manager','TEST ONLY Die Manager'),
 ('d1000000-0000-4000-8000-000000000002','test.die.editor','test.die.editor','TEST ONLY Die Editor'),
 ('d1000000-0000-4000-8000-000000000003','test.die.operator','test.die.operator','TEST ONLY Die Operator');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
 ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002',now(),now(),now(),'aal1'),
 ('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000003',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
 ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','named_remote'),
 ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002','named_remote'),
 ('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000003','named_remote');
insert into public.user_permissions(user_id,permission_code) values
 ('d1000000-0000-4000-8000-000000000001','dies.records_manage'),
 ('d1000000-0000-4000-8000-000000000001','dies.settings_manage'),
 ('d1000000-0000-4000-8000-000000000001','dies.designs_edit'),
 ('d1000000-0000-4000-8000-000000000002','dies.designs_edit');

create function pg_temp.press(id uuid, width numeric) returns jsonb language sql as $$
  select jsonb_build_object('id',id::text,'name','TEST ONLY press','manufacturer','TEST','model','P1','maxPrintableWidthMm',width,'maxPrintRepeatMm',980,'locallyVerified',true);
$$;
create function pg_temp.finisher(id uuid) returns jsonb language sql as $$
  select jsonb_build_object('id',id::text,'name','TEST ONLY finisher','manufacturer','TEST','model','F1','maxWebWidthMm',333,'maxSemiRotaryRepeatMm',558.8,
    'supportedModes',jsonb_build_array('semiRotary'),'defaultCuttingMarginMm',10,'defaultDistortionFactor',1,
    'physicalWebCheckRequiredForOrdering',true,'registrationMarkCheckRequiredForReview',true,'sensorCheckRequiredForReview',true,
    'tolerancesCheckRequiredForReview',false,'dielineReferenceRequiredForReview',true,'supplierNotesRequiredForReview',false,'operatorReviewRequiredForReview',false,
    'cylinders',jsonb_build_array(jsonb_build_object('id','cyl-200z','name','TEST ONLY 200Z','teeth',200,'certifiedCircumferenceMm',635,
      'recommendedMinPlateLengthMm',190.5,'recommendedMaxPlateLengthMm',520.7,'machineSoftwareMaxPlateLengthMm',558.8,'certified',true)));
$$;
create function pg_temp.design(id uuid, name text, press uuid, finisher uuid, across integer) returns jsonb language sql as $$
  select jsonb_build_object('id',id::text,'name',name,'pressProfileId',press::text,'finisherProfileId',finisher::text,'cylinderProfileId','cyl-200z',
    'dieCutMode','semiRotary',
    'label',jsonb_build_object('shape','roundedRectangle','widthMm',48,'lengthMm',196,'cornerRadiusMm',2,'rotationDegrees',0),
    'layout',jsonb_build_object('labelsAcross',across,'labelsAround',1,'gapAcrossMm',4,'gapAroundMm',0,'autoCenter',true,'staggered',false),
    'cuttingMarginMm',10,'cuttingMarginMode','outsideLayout','cuttingMarginConfirmed',true,'distortionFactor',1,'distortionAxis','none',
    'distortionResponsibility','notRequired','leadingPlateMarginMm',0,'trailingPlateMarginMm',0,
    'plateMarginsVerification','unknown','physicalWebVerification','unknown','registrationRequirementsVerification','unknown',
    'sensorRequirementsVerification','unknown','tolerancesVerification','unknown','operatorReviewVerification','unknown',
    'certificate',jsonb_build_object('perforation',false),'archived',false,'createdAt','2026-12-17T00:00:00.000Z','updatedAt','2026-12-17T00:00:00.000Z');
$$;

create temp table ids(name text primary key, value uuid) on commit drop;
grant all on ids to authenticated;
insert into ids values
 ('press','d3000000-0000-4000-8000-000000000001'),('finisher','d3000000-0000-4000-8000-000000000002'),
 ('die1','d4000000-0000-4000-8000-000000000001'),('die2','d4000000-0000-4000-8000-000000000002'),('die3','d4000000-0000-4000-8000-000000000003'),
 ('op1','d5000000-0000-4000-8000-000000000001'),('op2','d5000000-0000-4000-8000-000000000002'),('op3','d5000000-0000-4000-8000-000000000003');

-- Manager with MFA: profiles and record creation.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000001","session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare press uuid := (select value from ids where name='press'); finisher uuid := (select value from ids where name='finisher');
  press_v1 uuid; press_v2 uuid; finisher_v1 uuid; die1 uuid := (select value from ids where name='die1'); result uuid;
begin
  press_v1 := public.publish_die_machine_profile_version(press,'press',null,pg_temp.press(press,317),'TEST ONLY initial entry');
  finisher_v1 := public.publish_die_machine_profile_version(finisher,'finisher',null,pg_temp.finisher(finisher),'TEST ONLY initial entry');
  if (select count(*) from public.list_die_machine_profiles()) <> 2 then raise exception 'Profiles not listed'; end if;
  begin perform public.publish_die_machine_profile_version(press,'press',null,pg_temp.press(press,318),'TEST ONLY'); raise exception 'Duplicate create accepted';
    exception when serialization_failure then null; end;
  begin perform public.publish_die_machine_profile_version(gen_random_uuid(),'press',null,pg_temp.press(press,317),'TEST ONLY'); raise exception 'Mismatched payload id accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.publish_die_machine_profile_version(press,'press',1,pg_temp.press(press,0),'TEST ONLY'); raise exception 'Zero width accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.publish_die_machine_profile_version(finisher,'finisher',1,jsonb_set(pg_temp.finisher(finisher),'{cylinders,0,recommendedMaxPlateLengthMm}','700'),'TEST ONLY'); raise exception 'Cylinder max above circumference accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.publish_die_machine_profile_version(press,'press',1,pg_temp.press(press,317),'  '); raise exception 'Blank reason accepted';
    exception when invalid_parameter_value then null; end;
  press_v2 := public.publish_die_machine_profile_version(press,'press',1,pg_temp.press(press,317),'TEST ONLY corrected notes');
  begin perform public.publish_die_machine_profile_version(press,'press',1,pg_temp.press(press,317),'TEST ONLY'); raise exception 'Stale profile publish accepted';
    exception when serialization_failure then null; end;
  if (select version_no from public.list_die_machine_profiles() where profile_id=press) <> 2 then raise exception 'Press v2 not active'; end if;

  -- A superseded version cannot be pinned by a new record.
  begin perform public.create_die_type((select value from ids where name='op1'),'WINK-0001',pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,6),press_v1,finisher_v1,2,1);
    raise exception 'Superseded pin accepted'; exception when serialization_failure then null; end;
  result := public.create_die_type((select value from ids where name='op1'),' WINK-0001 ',pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,6),press_v2,finisher_v1,2,1);
  if result <> die1 then raise exception 'Create returned wrong id'; end if;
  if (select public.create_die_type((select value from ids where name='op1'),'WINK-0001',pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,6),press_v2,finisher_v1,2,1)) <> die1 then
    raise exception 'Idempotent replay failed'; end if;
  begin perform public.create_die_type((select value from ids where name='op1'),'WINK-0001',pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,6),press_v2,finisher_v1,3,1);
    raise exception 'Conflicting replay accepted'; exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_OPERATION_CONFLICT' then raise; end if; end;
  begin perform public.create_die_type((select value from ids where name='op2'),'WINK-0002',pg_temp.design((select value from ids where name='die2'),'test only die 1 ',press,finisher,6),press_v2,finisher_v1,1,0);
    raise exception 'Duplicate name accepted'; exception when unique_violation then null; end;
  begin perform public.create_die_type((select value from ids where name='op2'),'wink-0001',pg_temp.design((select value from ids where name='die2'),'TEST ONLY Die 2',press,finisher,6),press_v2,finisher_v1,1,0);
    raise exception 'Duplicate WINK accepted'; exception when unique_violation then null; end;
  begin perform public.create_die_type((select value from ids where name='op2'),'',pg_temp.design((select value from ids where name='die2'),'TEST ONLY Die 2',press,finisher,6),press_v2,finisher_v1,1,0);
    raise exception 'Blank WINK accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.create_die_type((select value from ids where name='op2'),'WINK-0002',pg_temp.design((select value from ids where name='die2'),'TEST ONLY Die 2',press,finisher,0),press_v2,finisher_v1,1,0);
    raise exception 'Zero labels across accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.create_die_type((select value from ids where name='op2'),'WINK-0002',jsonb_set(pg_temp.design((select value from ids where name='die2'),'TEST ONLY Die 2',press,finisher,6),'{cylinderProfileId}','"missing"'),press_v2,finisher_v1,1,0);
    raise exception 'Unknown cylinder accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.create_die_type((select value from ids where name='op2'),'WINK-0002',pg_temp.design((select value from ids where name='die2'),'TEST ONLY Die 2',press,finisher,6),press_v2,finisher_v1,-1,0);
    raise exception 'Negative quantity accepted'; exception when invalid_parameter_value then null; end;
  if (select usable_quantity from public.list_die_types(false) where id=die1) <> 2 or (select wink_number from public.list_die_types(false) where id=die1) <> 'WINK-0001' then
    raise exception 'Created record wrong'; end if;
  if (select count(*) from public.list_die_type_history(die1)) <> 2 then raise exception 'Create history or opening movement missing'; end if;
  perform public.set_die_threshold(die1,1,2,'TEST ONLY raise threshold');
  if (select low_stock_threshold from public.list_die_types(false) where id=die1) <> 2 then raise exception 'Threshold not set'; end if;
end $$;

-- Manager without MFA cannot use protected operations.
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000001","session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$ begin
  begin perform public.set_die_threshold((select value from ids where name='die1'),2,3,'TEST ONLY'); raise exception 'AAL1 threshold allowed'; exception when insufficient_privilege then null; end;
  begin perform public.publish_die_machine_profile_version(gen_random_uuid(),'press',null,'{}'::jsonb,'TEST ONLY'); raise exception 'AAL1 publish allowed'; exception when insufficient_privilege then null; end;
end $$;

-- Editor (non-protected permission, AAL1): save, stale save, archive and restore.
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000002","session_id":"d2000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare press uuid := (select value from ids where name='press'); finisher uuid := (select value from ids where name='finisher'); die1 uuid := (select value from ids where name='die1');
  press_v uuid; finisher_v uuid; new_version bigint;
begin
  select version_id into press_v from public.list_die_machine_profiles() where profile_id=press;
  select version_id into finisher_v from public.list_die_machine_profiles() where profile_id=finisher;
  new_version := public.save_die_design(die1,2,pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,5),press_v,finisher_v,null);
  if new_version <> 3 then raise exception 'Save version wrong'; end if;
  if (select (design->'layout'->>'labelsAcross')::int from public.list_die_types(false) where id=die1) <> 5 or (select usable_quantity from public.list_die_types(false) where id=die1) <> 2 then
    raise exception 'Save changed the wrong fields'; end if;
  begin perform public.save_die_design(die1,2,pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,4),press_v,finisher_v,null); raise exception 'Stale save accepted';
    exception when serialization_failure then null; end;
  begin perform public.save_die_design(die1,3,pg_temp.design(gen_random_uuid(),'TEST ONLY Die 1',press,finisher,4),press_v,finisher_v,null); raise exception 'Mismatched design id accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.create_die_type(gen_random_uuid(),'WINK-9',pg_temp.design(gen_random_uuid(),'TEST ONLY denied',press,finisher,6),press_v,finisher_v,1,0); raise exception 'Editor create allowed';
    exception when insufficient_privilege then null; end;
  begin perform public.set_die_threshold(die1,3,5,'TEST ONLY'); raise exception 'Editor threshold allowed'; exception when insufficient_privilege then null; end;
  begin perform public.set_die_archived(die1,3,true,''); raise exception 'Archive without reason accepted'; exception when invalid_parameter_value then null; end;
  perform public.set_die_archived(die1,3,true,'TEST ONLY retired');
  if exists(select 1 from public.list_die_types(false) where id=die1) or not exists(select 1 from public.list_die_types(true) where id=die1 and archived) then raise exception 'Archive listing wrong'; end if;
  begin perform public.save_die_design(die1,4,pg_temp.design(die1,'TEST ONLY Die 1',press,finisher,4),press_v,finisher_v,null); raise exception 'Archived save accepted';
    exception when invalid_parameter_value then null; end;
end $$;

-- An archived name and WINK may be reused; restoring the original then conflicts.
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000001","session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare press uuid := (select value from ids where name='press'); finisher uuid := (select value from ids where name='finisher'); die3 uuid := (select value from ids where name='die3');
  press_v uuid; finisher_v uuid;
begin
  select version_id into press_v from public.list_die_machine_profiles() where profile_id=press;
  select version_id into finisher_v from public.list_die_machine_profiles() where profile_id=finisher;
  perform public.create_die_type((select value from ids where name='op3'),'WINK-0001',pg_temp.design(die3,'TEST ONLY Die 1',press,finisher,6),press_v,finisher_v,1,0);
  begin perform public.set_die_archived((select value from ids where name='die1'),4,false,'TEST ONLY restore'); raise exception 'Conflicting restore accepted';
    exception when unique_violation then null; end;
  -- A new profile version marks existing records as having a newer profile available.
  perform public.publish_die_machine_profile_version(press,'press',2,pg_temp.press(press,317),'TEST ONLY v3');
  if not (select newer_profile_available from public.list_die_types(false) where id=die3) then raise exception 'Newer profile not flagged'; end if;
  if (select (press_payload->>'maxPrintableWidthMm')::numeric from public.list_die_types(false) where id=die3) <> 317 then raise exception 'Pinned payload not returned'; end if;
end $$;

-- Operator without die permissions can read but not change.
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000003","session_id":"d2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ begin
  if (select count(*) from public.list_die_types(true)) <> 2 then raise exception 'Operator read failed'; end if;
  perform * from public.list_die_machine_profiles();
  begin perform public.set_die_archived((select value from ids where name='die3'),1,true,'TEST ONLY'); raise exception 'Operator archive allowed'; exception when insufficient_privilege then null; end;
end $$;

-- Evidence is append-only and tables are not directly reachable.
reset role;
do $$ begin
  begin update app_private.die_type_history set reason='tampered'; raise exception 'History update allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin delete from app_private.die_quantity_movements; raise exception 'Movement delete allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin update app_private.die_machine_profile_versions set payload='{}'::jsonb; raise exception 'Profile payload update allowed'; exception when object_not_in_prerequisite_state then null; end;
  if has_table_privilege('authenticated','app_private.die_types','select') or has_function_privilege('anon','public.list_die_types(boolean)','execute')
    or has_function_privilege('anon','public.create_die_type(uuid,text,jsonb,uuid,uuid,integer,integer)','execute') then raise exception 'Direct access allowed'; end if;
  if (select count(*) from public.security_audit_events where target_type in ('die_type','die_machine_profile')) <> 9 then raise exception 'Die audit count wrong: %', (select count(*) from public.security_audit_events where target_type in ('die_type','die_machine_profile')); end if;
end $$;

-- A revoked session is refused.
insert into public.session_revocations(session_id,user_id,reason_code) values ('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000003','security_event');
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1000000-0000-4000-8000-000000000003","session_id":"d2000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ begin begin perform * from public.list_die_types(false); raise exception 'Revoked session allowed'; exception when insufficient_privilege then null; end; end $$;
reset role;
