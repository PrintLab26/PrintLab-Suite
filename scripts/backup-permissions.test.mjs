import test from 'node:test';
import assert from 'node:assert/strict';
import { permissionsSql } from './backup-permissions.mjs';

const grant = { kind: 'function', object_name: 'public.synthetic(p_id uuid)', owner: 'postgres', grantee: 'postgres', grantor: 'postgres', privilege_type: 'EXECUTE', is_grantable: false };
const base = { version: 1, columnGrants: 0, objectCount: 1, schemaGrants: [], defaults: [] };

test('permission snapshot removes defaults, restores intended grants and verifies them', () => {
  const sql = permissionsSql({ ...base, grants: [grant, { ...grant, grantee: 'authenticated' }] });
  assert.match(sql, /REVOKE ALL PRIVILEGES ON FUNCTION public\.synthetic\(p_id uuid\) FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.synthetic\(p_id uuid\) TO "authenticated"/);
  assert.match(sql, /Restored permissions do not match backup/);
});

test('unsupported or unsafe permission snapshots fail closed', () => {
  assert.throws(() => permissionsSql({ ...base, columnGrants: 1, grants: [grant] }), /Unsupported/);
  assert.throws(() => permissionsSql({ ...base, grants: [{ ...grant, grantee: 'unknown' }] }), /Unsupported/);
  assert.throws(() => permissionsSql({ ...base, grants: [{ ...grant, object_name: 'public.x(); DROP TABLE public.x' }] }), /Unsupported/);
  assert.throws(() => permissionsSql({ ...base, grants: [] }), /empty/);
  assert.throws(() => permissionsSql({ ...base, objectCount: 2, grants: [grant] }), /cover every object/);
});
