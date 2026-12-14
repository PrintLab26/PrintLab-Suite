import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { validateDryRun } from './backup-dry-run-validation.mjs';

test('rejects missing scripts, unexpected types and unsafe connection values', () => {
  assert.throws(() => validateDryRun('not a script', 'roles'), /missing/);
  assert.throws(() => validateDryRun('', 'unknown'), /Unsupported/);
  assert.throws(() => validateDryRun('#!/usr/bin/env bash\nexport PGPASSWORD="$(bad)"', 'roles'), /Unsafe/);
  assert.throws(() => validateDryRun('#!/usr/bin/env bash\nexport PGHOST="localhost"\nexport PGHOST="other"', 'roles'), /unexpected/);
});

test('accepts each reviewed CLI template and removes connection exports', () => {
  for (const [kind, flags] of [['roles', ['--role-only']], ['schema', []], ['data', ['--data-only', '--use-copy']]]) {
    const output = execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'db', 'dump', '--remote=postgresql://test:test@127.0.0.1:5432/postgres', '--dry-run', ...flags], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] });
    const result = validateDryRun(output, kind);
    assert.equal(result.credentials.PGHOST, '127.0.0.1');
    assert.doesNotMatch(result.script, /^export PG/m);
  }
});

test('rejects unreviewed scripts and incomplete credentials', () => {
  const exports = ['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE'].map(name => `export ${name}="synthetic"`).join('\n');
  assert.throws(() => validateDryRun(`#!/usr/bin/env bash\n${exports}\necho changed`, 'roles'), /review required/);
  assert.throws(() => validateDryRun('#!/usr/bin/env bash\nexport PGHOST="synthetic"', 'data'), /Incomplete/);
});
