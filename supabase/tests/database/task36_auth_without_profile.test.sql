-- Synthetic provider identity with no Suite profile; all fixtures roll back.
begin;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at)
values ('dc360000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','task36-orphan@example.invalid','',now(),now());
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal)
values ('dd360000-0000-4000-8000-000000000001','dc360000-0000-4000-8000-000000000001',now(),now(),now(),'aal2');
set local role authenticated;
set local request.jwt.claims = '{"sub":"dc360000-0000-4000-8000-000000000001","session_id":"dd360000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$ begin
  if exists(select 1 from public.get_my_access_context())
    or public.has_current_permission('users.manage')
    or exists(select 1 from public.material_products)
    or exists(select 1 from public.list_managed_users()) then
    raise exception 'Provider identity without Suite profile retained access';
  end if;
  begin perform public.save_coating_adhesive_product(null,null,'TEST','TEST',0,1); raise exception 'Unprofiled identity changed product'; exception when insufficient_privilege then null; end;
end $$;
rollback;
