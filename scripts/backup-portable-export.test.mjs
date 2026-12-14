import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, rmSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { portableExport } from './backup-portable-export.mjs';

const env = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' };
const cli = join(process.cwd(), 'node_modules', 'supabase', 'dist', 'supabase.js');
const template = execFileSync(process.execPath, [cli, 'db', 'dump', '--remote=postgresql://test:test@127.0.0.1:5432/postgres', '--dry-run'], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'ignore'] });

test('portable exporter separates credentials and writes exclusively to staging', () => {
  const dir = mkdtempSync(join(tmpdir(), 'printlab-export-'));
  try {
    const output = join(dir, 'schema.sql'); let calls = 0;
    const invoke = (_cmd, _args, options) => {
      calls++;
      if (calls === 1) { assert.equal(options.env.SUPABASE_DB_PASSWORD, undefined); return template; }
      assert.doesNotMatch(options.input, /^export PG/m);
      assert.match(options.input, /--quote-all-identifiers /);
      assert.doesNotMatch(options.input, /--quote-all-identifier /);
      assert.equal(options.env.PGHOST, '127.0.0.1');
      assert.equal(options.env.PRINTLAB_BACKUP_KEY, undefined);
      writeSync(options.stdio[1], 'synthetic backup');
    };
    portableExport({ cli, projectRef: 'synthetic', kind: 'schema', output, pgBin: dir, gitBin: dir }, invoke);
    assert.equal(readFileSync(output, 'utf8'), 'synthetic backup');
    assert.throws(() => portableExport({ cli, projectRef: 'synthetic', kind: 'schema', output, pgBin: dir, gitBin: dir }, () => template), /failed/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('template and process failures do not produce a successful export', () => {
  const dir = mkdtempSync(join(tmpdir(), 'printlab-export-'));
  try {
    const output = join(dir, 'schema.sql');
    const config = { cli, projectRef: 'synthetic', kind: 'schema', output, pgBin: dir, gitBin: dir };
    assert.throws(() => portableExport(config, () => 'bad template'), /missing/);
    assert.equal(existsSync(output), false);
    let count = 0;
    assert.throws(() => portableExport(config, () => { if (!count++) return template; throw new Error('synthetic process failure'); }), /failed/);
    assert.equal(readFileSync(output, 'utf8'), '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('real portable pipeline fails closed when the synthetic database is unreachable', { skip: process.platform !== 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'printlab-export-'));
  const pgBin = join(tmpdir(), 'printlab-pg17-reviewed');
  const gitBin = join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'usr', 'bin');
  try {
    assert.ok(existsSync(join(pgBin, 'pg_dump.exe')) && existsSync(join(gitBin, 'bash.exe')), 'Reviewed portable tools are unavailable');
    const config = { cli, projectRef: 'synthetic', kind: 'schema', output: join(dir, 'schema.sql'), pgBin, gitBin };
    let count = 0;
    assert.throws(() => portableExport(config, (cmd, args, options) => count++ === 0 ? template : execFileSync(cmd, args, options)), /failed/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
