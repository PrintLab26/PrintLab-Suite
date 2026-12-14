-- Synthetic Development fixture; changes are rolled back.
begin;
insert into public.material_products(id,product_kind,display_name,storage_location)
values ('d1360000-0000-4000-8000-000000000001','substrate','TEST ONLY immutable history','TEST');
insert into public.inventory_movements(operation_id,product_id,movement_type,item_count_delta,before_count,after_count,actor_context)
values ('d2360000-0000-4000-8000-000000000001','d1360000-0000-4000-8000-000000000001','opening',1,0,1,'system');
do $$ begin
  if has_table_privilege('anon','public.inventory_movements','select')
    or has_table_privilege('authenticated','public.inventory_movements','update')
    or has_table_privilege('authenticated','public.inventory_movements','delete') then
    raise exception 'Unexpected movement-history table privilege';
  end if;
  begin
    update public.inventory_movements set reason_note='TEST ONLY changed' where operation_id='d2360000-0000-4000-8000-000000000001';
    raise exception 'Movement update unexpectedly succeeded';
  exception when sqlstate '55000' then null; end;
  begin
    delete from public.inventory_movements where operation_id='d2360000-0000-4000-8000-000000000001';
    raise exception 'Movement deletion unexpectedly succeeded';
  exception when sqlstate '55000' then null; end;
  if (select count(*) from public.inventory_movements where operation_id='d2360000-0000-4000-8000-000000000001' and reason_note is null) <> 1 then
    raise exception 'Original movement was not retained';
  end if;
end $$;
rollback;
