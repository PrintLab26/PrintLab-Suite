-- Synthetic-only fixture for the die slice 7 two-session race tests (D-202).
-- Runs as the local test superuser in a disposable database that already holds
-- the synthetic Auth and Storage stubs and every migration. It is committed so
-- that two separate sessions can race against it. Everything is TEST ONLY.
-- Race outcomes are recorded by race.run(); die_races.verify.sql checks them.

insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at)
select ('c7000000-0000-4000-8000-0000000000' || n)::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','race-' || n || '@example.invalid','',now(),now()
from unnest(array['01','02','03','04','05','06','07','08']) n;
insert into public.user_profiles(user_id,username,normalized_username,display_name)
select ('c7000000-0000-4000-8000-0000000000' || n)::uuid,'test.race.' || n,'test.race.' || n,'TEST ONLY Race user ' || n
from unnest(array['01','02','03','04','05','06','07','08']) n;
-- 01 manager (aal2), 02/03 purchasers (aal2), 04/05 receivers, 06/07 plate operators, 08 designer.
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal)
select ('c7100000-0000-4000-8000-0000000000' || n)::uuid,('c7000000-0000-4000-8000-0000000000' || n)::uuid,now(),now(),now(),
  case when n in ('01','02','03') then 'aal2' else 'aal1' end
from unnest(array['01','02','03','04','05','06','07','08']) n;
insert into public.session_access_contexts(session_id,user_id,access_mode)
select ('c7100000-0000-4000-8000-0000000000' || n)::uuid,('c7000000-0000-4000-8000-0000000000' || n)::uuid,'named_remote'
from unnest(array['01','02','03','04','05','06','07','08']) n;
insert into public.user_permissions(user_id,permission_code) values
 ('c7000000-0000-4000-8000-000000000001','dies.records_manage'),('c7000000-0000-4000-8000-000000000001','dies.settings_manage'),
 ('c7000000-0000-4000-8000-000000000001','dies.designs_edit'),
 ('c7000000-0000-4000-8000-000000000002','dies.orders_manage'),('c7000000-0000-4000-8000-000000000003','dies.orders_manage'),
 ('c7000000-0000-4000-8000-000000000004','dies.receive'),('c7000000-0000-4000-8000-000000000005','dies.receive'),
 ('c7000000-0000-4000-8000-000000000006','dies.plates_operate'),('c7000000-0000-4000-8000-000000000007','dies.plates_operate'),
 ('c7000000-0000-4000-8000-000000000008','dies.designs_edit');
insert into app_private.label_calculator_presets(id,label,max_lanes,labels_per_click,extra_clicks,calculation_type,active) values
 ('c7300000-0000-4000-8000-000000000001','TEST ONLY race preset',4,8,2,'standard',true),
 ('c7300000-0000-4000-8000-000000000002','TEST ONLY race preset damaged',4,8,2,'standard',true);

create schema race;
grant usage on schema race to authenticated;
create table race.ids(name text primary key, value uuid not null);
create table race.results(race text not null, side text not null, outcome text not null, started_at timestamptz not null, finished_at timestamptz not null,
  primary key (race, side));
grant select on race.ids to authenticated;
grant select, insert on race.results to authenticated;
insert into race.ids values
 ('press','c7400000-0000-4000-8000-000000000001'),('finisher','c7400000-0000-4000-8000-000000000002'),
 ('die_receipt_retry','c7500000-0000-4000-8000-000000000001'),('die_receipt_double','c7500000-0000-4000-8000-000000000002'),
 ('die_preset_a','c7500000-0000-4000-8000-000000000003'),('die_preset_b','c7500000-0000-4000-8000-000000000004'),
 ('die_damaged','c7500000-0000-4000-8000-000000000005'),('die_order','c7500000-0000-4000-8000-000000000006'),
 ('die_files','c7500000-0000-4000-8000-000000000007'),('die_save','c7500000-0000-4000-8000-000000000008'),
 ('preset','c7300000-0000-4000-8000-000000000001'),('preset_damaged','c7300000-0000-4000-8000-000000000002'),
 ('receipt_op','c7600000-0000-4000-8000-000000000001'),
 ('file_op_a','c7600000-0000-4000-8000-000000000002'),('file_op_b','c7600000-0000-4000-8000-000000000003');

create function race.id(n text) returns uuid language sql stable as $$ select value from race.ids where name = n $$;
create function race.design(n text, label text) returns jsonb language sql stable as $$
  select jsonb_build_object('id',race.id(n)::text,'name',label,'pressProfileId',race.id('press')::text,'finisherProfileId',race.id('finisher')::text,'dieCutMode','semiRotary',
    'label',jsonb_build_object('shape','rectangle','widthMm',50,'lengthMm',30,'cornerRadiusMm',0,'rotationDegrees',0),
    'layout',jsonb_build_object('labelsAcross',4,'labelsAround',6,'gapAcrossMm',3,'gapAroundMm',3,'autoCenter',true,'staggered',false),
    'cuttingMarginMm',10,'leadingPlateMarginMm',0,'trailingPlateMarginMm',0,
    'plateMarginsVerification','unknown','physicalWebVerification','unknown','registrationRequirementsVerification','unknown',
    'sensorRequirementsVerification','unknown','tolerancesVerification','unknown','operatorReviewVerification','unknown',
    'certificate',jsonb_build_object('perforation',false),'archived',false,'createdAt','2026-12-17T00:00:00.000Z','updatedAt','2026-12-17T00:00:00.000Z');
$$;
grant execute on function race.id(text), race.design(text, text) to authenticated;

-- The manager publishes profiles and creates the dies; a purchaser orders for two of them.
grant insert on race.ids to authenticated; -- only while the fixture records the profile versions
set role authenticated;
select set_config('request.jwt.claims','{"sub":"c7000000-0000-4000-8000-000000000001","session_id":"c7100000-0000-4000-8000-000000000001","aal":"aal2"}',false);
do $$
declare pv uuid; fv uuid;
begin
  pv := public.publish_die_machine_profile_version(race.id('press'),'press',null,
    jsonb_build_object('id',race.id('press')::text,'name','TEST race press','manufacturer','T','model','P','maxPrintableWidthMm',317,'maxPrintRepeatMm',980,'locallyVerified',true),'TEST ONLY');
  fv := public.publish_die_machine_profile_version(race.id('finisher'),'finisher',null,
    jsonb_build_object('id',race.id('finisher')::text,'name','TEST race finisher','manufacturer','T','model','F','maxWebWidthMm',333,'maxSemiRotaryRepeatMm',558.8,
      'supportedModes',jsonb_build_array('semiRotary'),'defaultCuttingMarginMm',10,'defaultDistortionFactor',1,'physicalWebCheckRequiredForOrdering',true,
      'registrationMarkCheckRequiredForReview',true,'sensorCheckRequiredForReview',true,'tolerancesCheckRequiredForReview',false,'dielineReferenceRequiredForReview',true,
      'supplierNotesRequiredForReview',false,'operatorReviewRequiredForReview',false,'cylinders','[]'::jsonb),'TEST ONLY');
  insert into race.ids values ('press_version',pv),('finisher_version',fv);
  perform public.create_die_type(gen_random_uuid(),'RACE-1',race.design('die_receipt_retry','TEST race receipt retry'),pv,fv,0,1);
  perform public.create_die_type(gen_random_uuid(),'RACE-2',race.design('die_receipt_double','TEST race receipt double'),pv,fv,0,1);
  perform public.create_die_type(gen_random_uuid(),'RACE-3',race.design('die_preset_a','TEST race preset A'),pv,fv,1,0);
  perform public.create_die_type(gen_random_uuid(),'RACE-4',race.design('die_preset_b','TEST race preset B'),pv,fv,1,0);
  perform public.create_die_type(gen_random_uuid(),'RACE-5',race.design('die_damaged','TEST race damaged plate'),pv,fv,2,0);
  perform public.create_die_type(gen_random_uuid(),'RACE-6',race.design('die_order','TEST race double order'),pv,fv,0,1);
  perform public.create_die_type(gen_random_uuid(),'RACE-7',race.design('die_files','TEST race file versions'),pv,fv,1,0);
  perform public.create_die_type(gen_random_uuid(),'RACE-8',race.design('die_save','TEST race save vs archive'),pv,fv,1,0);
end $$;
select set_config('request.jwt.claims','{"sub":"c7000000-0000-4000-8000-000000000002","session_id":"c7100000-0000-4000-8000-000000000002","aal":"aal2"}',false);
do $$
declare a record;
begin
  for a in select * from public.list_die_alerts(false) where die_type_id in (race.id('die_receipt_retry'), race.id('die_receipt_double')) loop
    perform public.record_die_order(gen_random_uuid(),a.id,a.version,2,current_date + 7,'TEST-RACE');
  end loop;
  if (select count(*) from public.list_die_orders(false) where die_type_id in (race.id('die_receipt_retry'), race.id('die_receipt_double'))) <> 2 then
    raise exception 'Race order setup failed';
  end if;
end $$;
-- The damaged-plate flow applies to a mounted plate, so an operator mounts that die first.
select set_config('request.jwt.claims','{"sub":"c7000000-0000-4000-8000-000000000006","session_id":"c7100000-0000-4000-8000-000000000006","aal":"aal1"}',false);
select public.assign_die_plate(gen_random_uuid(), race.id('die_damaged'), (select version from public.list_die_types(false) where id = race.id('die_damaged')), race.id('preset_damaged'));
reset role;
select set_config('request.jwt.claims','',false);
revoke insert on race.ids from authenticated;

-- Objects as the upload function would have stored them for the two same-name files.
insert into storage.objects(bucket_id, name, metadata) values
 ('die-attachments', race.id('die_files') || '/' || race.id('file_op_a') || '.pdf', '{"size":1000,"mimetype":"application/pdf"}'),
 ('die-attachments', race.id('die_files') || '/' || race.id('file_op_b') || '.pdf', '{"size":2000,"mimetype":"application/pdf"}');

create function race.claims(p_race text, p_side text) returns text language sql stable as $$
  select format('{"sub":"c7000000-0000-4000-8000-0000000000%s","session_id":"c7100000-0000-4000-8000-0000000000%s","aal":"%s"}', u, u,
    case when u in ('01','02','03') then 'aal2' else 'aal1' end)
  from (select case p_race
    when 'receipt_retry' then '04'  -- one receiver retrying the same request in two tabs
    when 'receipt_double' then case p_side when 'a' then '04' else '05' end
    when 'preset_double' then case p_side when 'a' then '06' else '07' end
    when 'damaged_double' then case p_side when 'a' then '06' else '07' end
    when 'order_double' then case p_side when 'a' then '02' else '03' end
    when 'file_versions' then case p_side when 'a' then '01' else '08' end
    when 'save_vs_archive' then case p_side when 'a' then '01' else '08' end
  end as u) users;
$$;
grant execute on function race.claims(text, text) to authenticated;

-- Runs one side of one race as the session's signed-in user. Side a holds its
-- transaction open for 1.5 s after its operation; side b starts 0.5 s later, so
-- it reads the state before a commits and must wait for or reject against it.
create function race.run(p_race text, p_side text) returns text language plpgsql as $$
declare
  started timestamptz := clock_timestamp();
  outcome text;
  die_version bigint;
  ord record;
  alert record;
begin
  begin
    case p_race
      when 'receipt_retry', 'receipt_double' then
        select * into ord from public.list_die_orders(false)
          where die_type_id = race.id(case p_race when 'receipt_retry' then 'die_receipt_retry' else 'die_receipt_double' end);
        outcome := public.confirm_die_receipt(case when p_race = 'receipt_retry' then race.id('receipt_op') else gen_random_uuid() end,
          ord.id, ord.version, 2, 'TEST race receipt')::text;
      when 'preset_double' then
        select version into die_version from public.list_die_types(false) where id = race.id(case p_side when 'a' then 'die_preset_a' else 'die_preset_b' end);
        outcome := public.assign_die_plate(gen_random_uuid(), race.id(case p_side when 'a' then 'die_preset_a' else 'die_preset_b' end), die_version, race.id('preset'))::text;
      when 'damaged_double' then
        select version into die_version from public.list_die_types(false) where id = race.id('die_damaged');
        perform public.replace_damaged_plate(gen_random_uuid(), race.id('die_damaged'), die_version, 'TEST race torn edge', 'same', null, null);
        outcome := 'done';
      when 'order_double' then
        select * into alert from public.list_die_alerts(false) where die_type_id = race.id('die_order');
        outcome := public.record_die_order(gen_random_uuid(), alert.id, alert.version, 1, current_date + 7, 'TEST-RACE-' || p_side)::text;
      when 'file_versions' then
        outcome := public.register_die_attachment(race.id(case p_side when 'a' then 'file_op_a' else 'file_op_b' end), race.id('die_files'),
          case p_side when 'a' then 'Dieline' else '  DIELINE ' end, 'dieline-' || p_side || '.pdf',
          race.id('die_files') || '/' || race.id(case p_side when 'a' then 'file_op_a' else 'file_op_b' end) || '.pdf',
          'application/pdf', case p_side when 'a' then 1000 else 2000 end, encode(sha256(convert_to('TEST race file ' || p_side, 'UTF8')), 'hex'))::text;
      when 'save_vs_archive' then
        select version into die_version from public.list_die_types(false) where id = race.id('die_save');
        if p_side = 'a' then
          perform public.save_die_design(race.id('die_save'), die_version, race.design('die_save', 'TEST race saved name'),
            race.id('press_version'), race.id('finisher_version'), null);
        else
          perform public.set_die_archived(race.id('die_save'), die_version, true, 'TEST race archive');
        end if;
        outcome := 'done';
      else raise exception 'Unknown race %', p_race;
    end case;
    outcome := 'ok:' || coalesce(outcome, '');
  exception when others then
    outcome := 'err:' || sqlstate || ':' || sqlerrm;
  end;
  if p_side = 'a' then perform pg_sleep(1.5); end if;
  insert into race.results values (p_race, p_side, outcome, started, clock_timestamp());
  return outcome;
end $$;
grant execute on function race.run(text, text) to authenticated;

-- Audit rows after this mark belong to the races.
create table race.mark as select coalesce(max(id), 0) as audit_id from public.security_audit_events;
