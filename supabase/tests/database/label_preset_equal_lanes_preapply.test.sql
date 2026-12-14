-- Run BEFORE the migration, in an approved fake-data test database only.
-- The invalid legacy fixture and the test constraint both roll back.
begin;
insert into app_private.label_calculator_presets(id,label,max_lanes,labels_per_click,extra_clicks,calculation_type)
values ('a4010000-0000-4000-8000-000000000001','TEST ONLY unequal legacy fixture',6,25,18,'standard');
alter table app_private.label_calculator_presets
  add constraint label_preset_equal_lanes
  check (labels_per_click % nullif(max_lanes,0) = 0) not valid;
do $$ begin
  if not exists(select 1 from app_private.label_calculator_presets where id='a4010000-0000-4000-8000-000000000001' and labels_per_click=25) then raise exception 'Existing invalid row was not retained'; end if;
  begin
    insert into app_private.label_calculator_presets(label,max_lanes,labels_per_click,extra_clicks,calculation_type) values ('TEST ONLY invalid insert',6,25,18,'standard');
    raise exception 'Invalid insert was accepted';
  exception when check_violation then null; end;
  begin
    update app_private.label_calculator_presets set active=false where id='a4010000-0000-4000-8000-000000000001';
    raise exception 'Invalid existing row update was accepted';
  exception when check_violation then null; end;
  update app_private.label_calculator_presets set labels_per_click=24 where id='a4010000-0000-4000-8000-000000000001';
  update app_private.label_calculator_presets set active=false where id='a4010000-0000-4000-8000-000000000001';
  if not exists(select 1 from app_private.label_calculator_presets where id='a4010000-0000-4000-8000-000000000001' and labels_per_click=24 and not active) then raise exception 'Correction or deactivation failed'; end if;
  insert into app_private.label_calculator_presets(label,max_lanes,labels_per_click,extra_clicks,calculation_type) values ('TEST ONLY valid insert',6,24,18,'standard');
end $$;
rollback;
