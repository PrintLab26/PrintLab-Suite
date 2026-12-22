-- No application sequence may grant rights to PUBLIC, anon or authenticated.
-- Client writes go through security-definer functions and triggers.
-- Read-only check; nothing is changed.
begin;
do $$
declare offending text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ' order by n.nspname, c.relname)
  into offending
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'S'
    and n.nspname in ('public', 'app_private')
    and (
      has_sequence_privilege('anon', c.oid, 'USAGE,SELECT,UPDATE')
      or has_sequence_privilege('authenticated', c.oid, 'USAGE,SELECT,UPDATE')
      or exists (select 1 from aclexplode(c.relacl) a where a.grantee = 0)
    );
  if offending is not null then
    raise exception 'Sequences grant client rights: %', offending;
  end if;
end $$;
rollback;
