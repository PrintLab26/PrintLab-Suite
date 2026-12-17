-- Synthetic-only regression for die slice 6 attachments. Run after the
-- synthetic Storage stub and the slice 3–6 migrations on an approved isolated
-- test database; the caller rolls everything back. All values are TEST ONLY.
-- Inserting into storage.objects as the superuser stands in for the upload
-- function's service role.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,created_at,updated_at) values
 ('a7000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','file-manager@example.invalid','',now(),now()),
 ('a7000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','file-designer@example.invalid','',now(),now()),
 ('a7000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','file-viewer@example.invalid','',now(),now());
insert into public.user_profiles(user_id,username,normalized_username,display_name) values
 ('a7000000-0000-4000-8000-000000000001','test.file.manager','test.file.manager','TEST ONLY File Manager'),
 ('a7000000-0000-4000-8000-000000000002','test.file.designer','test.file.designer','TEST ONLY File Designer'),
 ('a7000000-0000-4000-8000-000000000003','test.file.viewer','test.file.viewer','TEST ONLY File Viewer');
insert into auth.sessions(id,user_id,created_at,updated_at,refreshed_at,aal) values
 ('a8000000-0000-4000-8000-000000000001','a7000000-0000-4000-8000-000000000001',now(),now(),now(),'aal2'),
 ('a8000000-0000-4000-8000-000000000002','a7000000-0000-4000-8000-000000000002',now(),now(),now(),'aal1'),
 ('a8000000-0000-4000-8000-000000000003','a7000000-0000-4000-8000-000000000003',now(),now(),now(),'aal1');
insert into public.session_access_contexts(session_id,user_id,access_mode) values
 ('a8000000-0000-4000-8000-000000000001','a7000000-0000-4000-8000-000000000001','named_remote'),
 ('a8000000-0000-4000-8000-000000000002','a7000000-0000-4000-8000-000000000002','named_remote'),
 ('a8000000-0000-4000-8000-000000000003','a7000000-0000-4000-8000-000000000003','named_remote');
insert into public.user_permissions(user_id,permission_code) values
 ('a7000000-0000-4000-8000-000000000001','dies.records_manage'),
 ('a7000000-0000-4000-8000-000000000001','dies.settings_manage'),
 ('a7000000-0000-4000-8000-000000000002','dies.designs_edit');

create temp table file_ids(name text primary key, value uuid) on commit drop;
grant all on file_ids to authenticated;
insert into file_ids values
 ('press','a9000000-0000-4000-8000-000000000001'),('finisher','a9000000-0000-4000-8000-000000000002'),
 ('a','aa000000-0000-4000-8000-00000000000a'),('b','aa000000-0000-4000-8000-00000000000b'),
 ('op1','ab000000-0000-4000-8000-000000000001'),('op2','ab000000-0000-4000-8000-000000000002'),
 ('op3','ab000000-0000-4000-8000-000000000003'),('op4','ab000000-0000-4000-8000-000000000004');
create function pg_temp.fid(n text) returns uuid language sql as $$ select value from file_ids where name = n; $$;
create function pg_temp.fpath(die text, op text, ext text) returns text language sql as $$ select pg_temp.fid(die)::text || '/' || pg_temp.fid(op)::text || '.' || ext; $$;
create function pg_temp.fdesign(id uuid, name text) returns jsonb language sql as $$
  select jsonb_build_object('id',id::text,'name',name,'pressProfileId',pg_temp.fid('press')::text,'finisherProfileId',pg_temp.fid('finisher')::text,'dieCutMode','semiRotary',
    'label',jsonb_build_object('shape','rectangle','widthMm',50,'lengthMm',30,'cornerRadiusMm',0,'rotationDegrees',0),
    'layout',jsonb_build_object('labelsAcross',4,'labelsAround',6,'gapAcrossMm',3,'gapAroundMm',3,'autoCenter',true,'staggered',false),
    'cuttingMarginMm',10,'leadingPlateMarginMm',0,'trailingPlateMarginMm',0,
    'plateMarginsVerification','unknown','physicalWebVerification','unknown','registrationRequirementsVerification','unknown',
    'sensorRequirementsVerification','unknown','tolerancesVerification','unknown','operatorReviewVerification','unknown',
    'certificate',jsonb_build_object('perforation',false),'archived',false,'createdAt','2026-12-17T00:00:00.000Z','updatedAt','2026-12-17T00:00:00.000Z');
$$;
create function pg_temp.fver(die uuid) returns bigint language sql as $$ select version from public.list_die_types(true) where id = die; $$;
create function pg_temp.sha(n integer) returns text language sql as $$ select repeat(to_hex(n), 64 / length(to_hex(n))); $$;

-- The bucket is private, limited to the four types and 20 MB (D-184).
do $$ begin
  if not exists(select 1 from storage.buckets where id = 'die-attachments' and not public and file_size_limit = 20971520
      and allowed_mime_types @> array['application/pdf','image/png','image/jpeg','image/webp'] and cardinality(allowed_mime_types) = 4) then
    raise exception 'Bucket settings wrong'; end if;
end $$;

-- Manager creates dies A and B.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000001","session_id":"a8000000-0000-4000-8000-000000000001","aal":"aal2"}';
do $$
declare pv uuid; fv uuid;
begin
  pv := public.publish_die_machine_profile_version(pg_temp.fid('press'),'press',null,
    jsonb_build_object('id',pg_temp.fid('press')::text,'name','TEST press','manufacturer','T','model','P','maxPrintableWidthMm',317,'maxPrintRepeatMm',980,'locallyVerified',true),'TEST ONLY');
  fv := public.publish_die_machine_profile_version(pg_temp.fid('finisher'),'finisher',null,
    jsonb_build_object('id',pg_temp.fid('finisher')::text,'name','TEST finisher','manufacturer','T','model','F','maxWebWidthMm',333,'maxSemiRotaryRepeatMm',558.8,
      'supportedModes',jsonb_build_array('semiRotary'),'defaultCuttingMarginMm',10,'defaultDistortionFactor',1,'physicalWebCheckRequiredForOrdering',true,
      'registrationMarkCheckRequiredForReview',true,'sensorCheckRequiredForReview',true,'tolerancesCheckRequiredForReview',false,'dielineReferenceRequiredForReview',true,
      'supplierNotesRequiredForReview',false,'operatorReviewRequiredForReview',false,'cylinders','[]'::jsonb),'TEST ONLY');
  perform public.create_die_type(gen_random_uuid(),'WF-A',pg_temp.fdesign(pg_temp.fid('a'),'TEST file die A'),pv,fv,3,0);
  perform public.create_die_type(gen_random_uuid(),'WF-B',pg_temp.fdesign(pg_temp.fid('b'),'TEST file die B'),pv,fv,3,0);
end $$;

-- The upload function stores the checked files (service role).
reset role;
insert into storage.objects(bucket_id, name, metadata) values
 ('die-attachments', pg_temp.fpath('a','op1','pdf'), '{"size":1000,"mimetype":"application/pdf"}'),
 ('die-attachments', pg_temp.fpath('a','op2','png'), '{"size":2000,"mimetype":"image/png"}'),
 ('die-attachments', pg_temp.fpath('a','op3','pdf'), '{"size":3000,"mimetype":"application/pdf"}'),
 ('die-attachments', pg_temp.fpath('b','op4','pdf'), '{"size":4000,"mimetype":"application/pdf"}');

-- Viewer: may read objects (so may create signed links) but not upload, register or archive.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000003","session_id":"a8000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ begin
  if (select count(*) from storage.objects where bucket_id = 'die-attachments') <> 4 then raise exception 'Signed-in read wrong'; end if;
  begin insert into storage.objects(bucket_id, name, metadata) values ('die-attachments', 'x/y.pdf', '{}'); raise exception 'Direct upload allowed';
    exception when insufficient_privilege then null; end;
  begin update storage.objects set metadata = '{}' where bucket_id = 'die-attachments';
    if found then raise exception 'Direct object update allowed'; end if; end;
  begin perform public.register_die_attachment(pg_temp.fid('op1'),pg_temp.fid('a'),'Dieline','dieline.pdf',pg_temp.fpath('a','op1','pdf'),'application/pdf',1000,pg_temp.sha(1));
    raise exception 'Viewer registered'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{}';
do $$ begin
  if (select count(*) from storage.objects where bucket_id = 'die-attachments') <> 0 then raise exception 'Unsigned read allowed'; end if;
end $$;

-- Designer: register, replay, validation and versions.
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000002","session_id":"a8000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare first uuid; second uuid; rows integer;
begin
  first := public.register_die_attachment(pg_temp.fid('op1'),pg_temp.fid('a'),'  Supplier   dieline ','dieline.pdf',pg_temp.fpath('a','op1','pdf'),'application/pdf',1000,upper(pg_temp.sha(1)));
  if public.register_die_attachment(pg_temp.fid('op1'),pg_temp.fid('a'),'Supplier dieline','dieline.pdf',pg_temp.fpath('a','op1','pdf'),'application/pdf',1000,pg_temp.sha(1)) <> first then
    raise exception 'Register replay failed'; end if;
  begin perform public.register_die_attachment(pg_temp.fid('op1'),pg_temp.fid('a'),'Other','dieline.pdf',pg_temp.fpath('a','op1','pdf'),'application/pdf',1000,pg_temp.sha(1));
    raise exception 'Conflicting replay accepted'; exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_OPERATION_CONFLICT' then raise; end if; end;
  -- Path, object, size, type and archived-die checks.
  begin perform public.register_die_attachment(pg_temp.fid('op3'),pg_temp.fid('a'),'Proof','p.pdf',pg_temp.fpath('a','op2','png'),'image/png',2000,pg_temp.sha(2));
    raise exception 'Path for another operation accepted'; exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_INVALID_FILE' then raise; end if; end;
  begin perform public.register_die_attachment(gen_random_uuid(),pg_temp.fid('a'),'Proof','p.pdf',pg_temp.fid('a')::text || '/missing.pdf','application/pdf',10,pg_temp.sha(3));
    raise exception 'Missing object accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.register_die_attachment(pg_temp.fid('op3'),pg_temp.fid('a'),'Proof','p.pdf',pg_temp.fpath('a','op3','pdf'),'application/pdf',2999,pg_temp.sha(3));
    raise exception 'Size mismatch accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.register_die_attachment(pg_temp.fid('op3'),pg_temp.fid('a'),'Proof','p.pdf',pg_temp.fpath('a','op3','pdf'),'image/png',3000,pg_temp.sha(3));
    raise exception 'Type mismatch accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.register_die_attachment(pg_temp.fid('op3'),pg_temp.fid('a'),'Proof','p.pdf',pg_temp.fpath('a','op3','pdf'),'application/pdf',3000,'not-a-hash');
    raise exception 'Bad hash accepted'; exception when check_violation then null; end;
  begin perform public.register_die_attachment(pg_temp.fid('op3'),pg_temp.fid('a'),'   ','p.pdf',pg_temp.fpath('a','op3','pdf'),'application/pdf',3000,pg_temp.sha(3));
    raise exception 'Blank name accepted'; exception when invalid_parameter_value then null; end;
  -- Replacing under the same name (any case or spacing) adds version 2; the first stays.
  second := public.register_die_attachment(pg_temp.fid('op2'),pg_temp.fid('a'),'SUPPLIER DIELINE','dieline-v2.png',pg_temp.fpath('a','op2','png'),'image/png',2000,pg_temp.sha(2));
  if (select version_no from public.list_die_attachments(pg_temp.fid('a')) where id = second) <> 2
     or (select latest from public.list_die_attachments(pg_temp.fid('a')) where id = first)
     or not (select latest from public.list_die_attachments(pg_temp.fid('a')) where id = second)
     or (select logical_name from public.list_die_attachments(pg_temp.fid('a')) where id = first) <> 'Supplier dieline'
     or (select sha256 from public.list_die_attachments(pg_temp.fid('a')) where id = first) <> pg_temp.sha(1) then raise exception 'Versioning wrong'; end if;
  perform public.register_die_attachment(pg_temp.fid('op3'),pg_temp.fid('a'),'Proof','proof.pdf',pg_temp.fpath('a','op3','pdf'),'application/pdf',3000,pg_temp.sha(3));
  select count(*) into rows from public.list_die_attachments(pg_temp.fid('a'));
  if rows <> 3 then raise exception 'List count wrong: %', rows; end if;
  -- Archive and restore one version with a reason.
  begin perform public.set_die_attachment_archived(first,1,true,' '); raise exception 'Archive without reason accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.set_die_attachment_archived(first,0,true,'TEST'); raise exception 'Stale archive accepted'; exception when serialization_failure then null; end;
  perform public.set_die_attachment_archived(first,1,true,'TEST superseded');
  if (select count(*) from public.list_die_attachments(pg_temp.fid('a'))) <> 2 or (select count(*) from public.list_die_attachments(pg_temp.fid('a'),true)) <> 3 then
    raise exception 'Archive listing wrong'; end if;
  begin perform public.set_die_attachment_archived(first,2,true,'TEST'); raise exception 'Archiving twice accepted'; exception when invalid_parameter_value then null; end;
  perform public.set_die_attachment_archived(first,2,false,'TEST needed again');
  if not exists(select 1 from public.list_die_type_history(pg_temp.fid('a')) where entry_kind = 'file' and action = 'archive' and reason like 'Supplier dieline v1%')
    then raise exception 'File history missing'; end if;
  -- An archived die takes no new files.
  perform public.set_die_archived(pg_temp.fid('b'),pg_temp.fver(pg_temp.fid('b')),true,'TEST retired');
  begin perform public.register_die_attachment(pg_temp.fid('op4'),pg_temp.fid('b'),'Dieline','d.pdf',pg_temp.fpath('b','op4','pdf'),'application/pdf',4000,pg_temp.sha(4));
    raise exception 'Archived die accepted a file'; exception when invalid_parameter_value then if sqlerrm <> 'PRINTLAB_INVALID_DIE' then raise; end if; end;
end $$;

set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000003","session_id":"a8000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$ declare item record; begin
  select * into item from public.list_die_attachments(pg_temp.fid('a')) limit 1;
  if item.uploaded_by_name <> 'TEST ONLY File Designer' then raise exception 'Viewer list wrong'; end if;
  begin perform public.set_die_attachment_archived(item.id,item.version,true,'TEST'); raise exception 'Viewer archived'; exception when insufficient_privilege then null; end;
end $$;

-- Evidence and direct access.
reset role;
do $$ begin
  begin delete from app_private.die_attachments; raise exception 'Attachment delete allowed'; exception when object_not_in_prerequisite_state then null; end;
  begin update app_private.die_attachment_events set reason = 'x'; raise exception 'File event update allowed'; exception when object_not_in_prerequisite_state then null; end;
  if has_table_privilege('authenticated','app_private.die_attachments','select') or has_function_privilege('anon','public.register_die_attachment(uuid,uuid,text,text,text,text,bigint,text)','execute')
    or has_function_privilege('anon','app_private.die_has_session()','execute') then raise exception 'Direct access allowed'; end if;
  if (select count(*) from public.security_audit_events where action_code like 'dies.file.%') <> 5 then
    raise exception 'File audit count wrong: %', (select count(*) from public.security_audit_events where action_code like 'dies.file.%'); end if;
end $$;
