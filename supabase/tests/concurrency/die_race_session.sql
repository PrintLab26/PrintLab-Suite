-- One side of one die race (D-202). Started twice in parallel by
-- scripts/test-die-races-local.ps1 with -v race=<name> -v side=a|b.
select pg_sleep(case when :'side' = 'b' then 0.5 else 0 end) is null as slept \gset
begin;
select set_config('request.jwt.claims', race.claims(:'race', :'side'), true) is not null as claimed \gset
set local role authenticated;
select race.run(:'race', :'side') as outcome \gset
commit;
