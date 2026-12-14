-- Confirm that an anonymous caller cannot reach ordinary data or protected RPCs.
begin;
set local role anon;
do $$ begin
  begin
    perform count(*) from public.material_products;
    raise exception 'Anonymous operational read unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_managed_users();
    raise exception 'Anonymous protected RPC unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
