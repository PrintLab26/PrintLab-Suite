-- Checks the die slice 7 race outcomes (D-202) after both sides of every race
-- have finished. Raises an exception, failing the runner, on any lost,
-- duplicated or inconsistent result, or when the two sides did not overlap.
\pset footer off
select race, side, outcome, round(extract(epoch from (finished_at - started_at))::numeric, 2) as seconds from race.results order by race, side;
select action_code, result_code, count(*) from public.security_audit_events where id > (select audit_id from race.mark) group by 1, 2 order by 1, 2;
do $$
declare
  r record; a race.results; b race.results; oks integer; die record; n integer;
  races constant text[] := array['receipt_retry','receipt_double','preset_double','damaged_double','order_double','file_versions','save_vs_archive'];
begin
  for i in 1 .. array_length(races, 1) loop
    select * into a from race.results where race = races[i] and side = 'a';
    select * into b from race.results where race = races[i] and side = 'b';
    if a.race is null or b.race is null then raise exception '% did not run on both sides', races[i]; end if;
    -- b began before a committed and could only finish after it.
    if not (b.started_at < a.finished_at and b.finished_at >= a.finished_at) then raise exception '% sides did not overlap', races[i]; end if;
  end loop;

  -- 1. A retried receipt (same request id) adds the plates once and both calls get the same receipt.
  select * into a from race.results where race = 'receipt_retry' and side = 'a';
  select * into b from race.results where race = 'receipt_retry' and side = 'b';
  if a.outcome not like 'ok:%' or a.outcome <> b.outcome then raise exception 'Receipt retry: %, %', a.outcome, b.outcome; end if;
  select usable_quantity into n from app_private.die_types where id = race.id('die_receipt_retry');
  if n <> 2 or (select count(*) from app_private.die_receipts rc join app_private.die_orders o on o.id = rc.order_id where o.die_type_id = race.id('die_receipt_retry')) <> 1
    then raise exception 'Receipt retry added plates % times or wrong quantity %', (select count(*) from app_private.die_receipts), n; end if;

  -- 2-5, 7. Two different requests against the same version: exactly one wins, the other gets the stated conflict.
  for r in select * from (values ('receipt_double','40001'), ('preset_double','23505'), ('damaged_double','40001'), ('order_double','40001'), ('save_vs_archive','40001')) v(race, code) loop
    select count(*) filter (where outcome like 'ok:%') into oks from race.results where race = r.race;
    if oks <> 1 or not exists (select 1 from race.results where race = r.race and outcome like 'err:' || r.code || ':%') then
      raise exception '% expected one success and one % conflict: %', r.race, r.code, (select string_agg(outcome, ' | ') from race.results where race = r.race);
    end if;
  end loop;
  if (select usable_quantity from app_private.die_types where id = race.id('die_receipt_double')) <> 2
     or (select count(*) from app_private.die_receipts rc join app_private.die_orders o on o.id = rc.order_id where o.die_type_id = race.id('die_receipt_double')) <> 1
    then raise exception 'Double receipt changed stock twice'; end if;
  if (select count(*) from app_private.die_preset_assignments where preset_id = race.id('preset')) <> 1 then raise exception 'Preset has % plates', (select count(*) from app_private.die_preset_assignments where preset_id = race.id('preset')); end if;
  if (select usable_quantity from app_private.die_types where id = race.id('die_damaged')) <> 1 then raise exception 'Damaged plate counted twice'; end if;
  if (select count(*) from app_private.die_orders where die_type_id = race.id('die_order')) <> 1 then raise exception 'Two orders on one alert'; end if;
  select * into die from app_private.die_types where id = race.id('die_save');
  if die.version <> 2 or (die.archived and die.name <> 'TEST race save vs archive') or (not die.archived and die.name <> 'TEST race saved name') then
    raise exception 'Save vs archive left version %, archived %, name %', die.version, die.archived, die.name; end if;

  -- 6. Two same-name uploads both register, as versions 1 and 2 of one file.
  if (select count(*) filter (where outcome like 'ok:%') from race.results where race = 'file_versions') <> 2
     or (select array_agg(version_no order by version_no) from app_private.die_attachments where die_type_id = race.id('die_files')) <> array[1, 2]
     or (select count(distinct name_key) from app_private.die_attachments where die_type_id = race.id('die_files')) <> 1
    then raise exception 'File versions wrong: %', (select string_agg(outcome, ' | ') from race.results where race = 'file_versions'); end if;

  -- Audit: one succeeded event per applied change (the retry replay adds none); nothing for refused attempts.
  select count(*) into n from public.security_audit_events where id > (select audit_id from race.mark);
  if n <> 8 or exists (select 1 from public.security_audit_events where id > (select audit_id from race.mark) and result_code <> 'succeeded') then
    raise exception 'Expected 8 succeeded audit events, found %', n; end if;
  raise notice 'All 7 die races passed';
end $$;
