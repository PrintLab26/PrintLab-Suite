-- Synthetic Development fixtures only; this entire test is rolled back.
begin;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
('cc360000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','task36-aal1@example.invalid','',now(),now()),
('cc360000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','task36-unpermitted@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
('cc360000-0000-4000-8000-000000000001','test.task36.aal1','test.task36.aal1','TEST ONLY AAL1'),
('cc360000-0000-4000-8000-000000000002','test.task36.unpermitted','test.task36.unpermitted','TEST ONLY Unpermitted');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
('cd360000-0000-4000-8000-000000000001','cc360000-0000-4000-8000-000000000001',now(),now(),now(),'aal1'),
('cd360000-0000-4000-8000-000000000002','cc360000-0000-4000-8000-000000000002',now(),now(),now(),'aal2');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
('cd360000-0000-4000-8000-000000000001','cc360000-0000-4000-8000-000000000001','named_remote'),
('cd360000-0000-4000-8000-000000000002','cc360000-0000-4000-8000-000000000002','named_remote');
insert into public.user_permissions(user_id,permission_code) values
('cc360000-0000-4000-8000-000000000001','users.manage'),
('cc360000-0000-4000-8000-000000000001','inventory.products_manage');
set local role authenticated;
do $$
declare claims text;
begin
  foreach claims in array array[
    '{"sub":"cc360000-0000-4000-8000-000000000001","session_id":"cd360000-0000-4000-8000-000000000001","aal":"aal1"}',
    '{"sub":"cc360000-0000-4000-8000-000000000002","session_id":"cd360000-0000-4000-8000-000000000002","aal":"aal2"}'
  ] loop
    perform pg_catalog.set_config('request.jwt.claims', claims, true);
    begin perform public.save_substrate_product(null,null,'TEST','TEST','TEST',null,'TEST',0,null,330,null,null,null,null,null,null,null,null,null); raise exception 'Unpermitted substrate save succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.set_substrate_product_archived('10000000-0000-4000-8000-000000000001',1,true); raise exception 'Unpermitted substrate archive succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.save_coating_adhesive_product(null,null,'TEST','TEST',0,5); raise exception 'Unpermitted coating save succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.set_coating_adhesive_product_archived('10000000-0000-4000-8000-000000000002',1,true); raise exception 'Unpermitted coating archive succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.complete_managed_user_creation('cc360000-0000-4000-8000-000000000002','test.new','TEST ONLY',null,array[]::text[]); raise exception 'Unpermitted user creation succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.set_managed_user_active('cc360000-0000-4000-8000-000000000002',false); raise exception 'Unpermitted user deactivation succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.replace_managed_user_permissions('cc360000-0000-4000-8000-000000000002',array[]::text[]); raise exception 'Unpermitted permission change succeeded'; exception when insufficient_privilege then null; end;
    begin perform public.revoke_user_sessions('cc360000-0000-4000-8000-000000000002','TEST ONLY'); raise exception 'Unpermitted session revocation succeeded'; exception when insufficient_privilege then null; end;
  end loop;
end $$;
rollback;
