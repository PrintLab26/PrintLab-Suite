-- Synthetic-only fixtures. Execute inside a transaction and roll back.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values ('b1000000-0000-4000-8000-000000000011','00000000-0000-0000-0000-000000000000','authenticated','authenticated','email-events@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values ('b1000000-0000-4000-8000-000000000011','test.email.events','test.email.events','TEST ONLY Email Events');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values ('b2000000-0000-4000-8000-000000000011','b1000000-0000-4000-8000-000000000011',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values ('b2000000-0000-4000-8000-000000000011','b1000000-0000-4000-8000-000000000011','named_remote');
insert into public.material_products(id,product_kind,display_name,storage_location,low_stock_count) values ('b3000000-0000-4000-8000-000000000011','substrate','TEST ONLY Email Events','Test',1);
insert into public.substrate_specifications(product_id,width_mm) values ('b3000000-0000-4000-8000-000000000011',330);
insert into public.substrate_stock_groups(id,product_id,metres_per_roll,full_roll_count) values ('b4000000-0000-4000-8000-000000000011','b3000000-0000-4000-8000-000000000011',4000,2);
insert into public.inventory_orders(id,product_id,ordered_count,ordered_metres_per_roll,expected_delivery_date) values ('b5000000-0000-4000-8000-000000000011','b3000000-0000-4000-8000-000000000011',2,4000,'2026-12-01'),('b5000000-0000-4000-8000-000000000012','b3000000-0000-4000-8000-000000000011',2,4000,'2026-11-30');
insert into app_private.inventory_notification_recipients(id,email,enabled,low_stock,delivery_reminder,overdue_digest,receipt_variance) values ('b6000000-0000-4000-8000-000000000011','test-events@example.invalid',true,true,true,true,true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000011","session_id":"b2000000-0000-4000-8000-000000000011","aal":"aal1"}';
select public.pick_inventory('b7000000-0000-4000-8000-000000000011','b3000000-0000-4000-8000-000000000011','b4000000-0000-4000-8000-000000000011');
select public.receive_inventory('b7000000-0000-4000-8000-000000000012','b3000000-0000-4000-8000-000000000011',1,4000,'b5000000-0000-4000-8000-000000000011');
reset role;
set local role service_role;
select public.queue_inventory_delivery_emails('2026-12-01 10:00:00+00');
select public.queue_inventory_delivery_emails('2026-12-01 10:01:00+00');
reset role;
do $$ begin
  if (select count(*) from public.email_outbox where recipient_addresses=array['test-events@example.invalid'] and event_type in ('low_stock','receipt_variance','delivery_reminder','overdue_digest'))<>0 then raise exception 'Unexpected inventory emails'; end if;
end $$;
