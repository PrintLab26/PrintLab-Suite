-- Protected delivery view: expose only the details needed for operational review.
create function app_private.list_email_delivery_status() returns table(id bigint,event_type text,recipient_addresses text[],created_at timestamptz,status text,final_result_code text) language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  return query select e.id,e.event_type,e.recipient_addresses,e.created_at,e.status,e.final_result_code from public.email_outbox e order by e.created_at desc,e.id desc limit 200;
end $$;
create function public.list_email_delivery_status() returns table(id bigint,event_type text,recipient_addresses text[],created_at timestamptz,status text,final_result_code text) language sql security invoker set search_path='' as $$ select * from app_private.list_email_delivery_status(); $$;
revoke all on function app_private.list_email_delivery_status(),public.list_email_delivery_status() from public,anon,authenticated;
grant execute on function app_private.list_email_delivery_status(),public.list_email_delivery_status() to authenticated;
create function app_private.retry_failed_email(p_id bigint) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not app_private.has_permission('technical.integrations') then raise exception using errcode='42501',message='PRINTLAB_PERMISSION_DENIED'; end if;
  if not public.retry_confirmed_email_failure(p_id) then return false; end if;
  perform public.append_security_audit_event(auth.uid(),'named_user','email.retry_confirmed_failure','succeeded','email_outbox',p_id::text,'{}'::jsonb);
  return true;
end $$;
create function public.retry_failed_email(p_id bigint) returns boolean language sql security invoker set search_path='' as $$ select app_private.retry_failed_email(p_id); $$;
revoke all on function app_private.retry_failed_email(bigint),public.retry_failed_email(bigint) from public,anon,authenticated;
grant execute on function app_private.retry_failed_email(bigint),public.retry_failed_email(bigint) to authenticated;
