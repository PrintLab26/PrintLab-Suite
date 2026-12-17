// Reviewed Storage policies a guarded restore must re-create.
//
// The pinned Supabase CLI 3.2.0 schema export excludes the provider-managed
// `storage` schema, so policies on `storage.objects` are not in backups even
// though the buckets, object metadata and the functions the policies call are.
// Every `create policy ... on storage.*` in supabase/migrations must appear here
// with its statement copied exactly; restore-storage-policies.test.mjs checks it.
export const storagePolicies = Object.freeze([
  Object.freeze({
    name: 'die_attachments_read',
    migration: '20261217220000_die_attachments.sql',
    bucket: 'die-attachments',
    requires: 'app_private.die_has_session()',
    command: 'r',
    roles: Object.freeze(['authenticated']),
    statement: `create policy die_attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'die-attachments' and app_private.die_has_session());`,
  }),
]);

const identifier = /^[a-z_][a-z0-9_]*$/;
const literal = value => `'${value.replaceAll("'", "''")}'`;

// One DO block per policy, run in the restore's single database transaction
// after the data and grants. A backup taken before the policy's migration has
// neither its function nor its bucket and is skipped; a backup with the bucket
// but without the function stops the restore. Any failure rolls back the whole
// database stage.
export function storagePoliciesSql(policies = storagePolicies) {
  if (!Array.isArray(policies) || !policies.length) throw new Error('Reviewed Storage policies missing');
  const names = new Set();
  return policies.map(policy => {
    if (!identifier.test(policy?.name || '') || names.has(policy.name) || typeof policy.statement !== 'string' || policy.statement.includes('$printlab_policy$') || !/^[a-z0-9_.]+\(\)$/.test(policy.requires || '') || !/^[a-z0-9-]+$/.test(policy.bucket || '') || !['r', 'a', 'w', 'd', '*'].includes(policy.command) || !Array.isArray(policy.roles) || !policy.roles.length || policy.roles.some(role => !identifier.test(role))) throw new Error('Invalid reviewed Storage policy');
    names.add(policy.name);
    const roles = policy.roles.map(role => `${literal(role)}::pg_catalog.regrole::pg_catalog.oid`).join(', ');
    return `DO $printlab_restore$
BEGIN
  IF pg_catalog.to_regprocedure(${literal(policy.requires)}) IS NULL THEN
    IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = ${literal(policy.bucket)}) THEN
      RAISE EXCEPTION 'Storage policy prerequisite missing: ${policy.name}';
    END IF;
    RETURN;
  END IF;
  EXECUTE $printlab_policy$${policy.statement}$printlab_policy$;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy p
    WHERE p.polrelid = 'storage.objects'::pg_catalog.regclass
      AND p.polname = ${literal(policy.name)}
      AND p.polcmd = ${literal(policy.command)}
      AND p.polpermissive
      AND p.polroles OPERATOR(pg_catalog.=) ARRAY[${roles}]
  ) THEN
    RAISE EXCEPTION 'Storage policy not restored: ${policy.name}';
  END IF;
END $printlab_restore$;`;
  }).join('\n');
}
