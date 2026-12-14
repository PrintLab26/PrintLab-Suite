// Explicitly owner-authorized one-off fake-data rehearsal; no cleanup or release.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectSets } from './backup-finalize.mjs';
import { validateDryRun } from './backup-dry-run-validation.mjs';
import { permissionsSql } from './backup-permissions.mjs';

const target = 'xztpwmxluqtuvglnswoc';
const source = 'wfthuzatvwvcfyszyogu';
const id = process.argv[2];
if (!/^backup-[0-9a-f-]{36}$/.test(id || '')) throw new Error('Provide the synthetic backup identifier');
const config = JSON.parse(await readFile(join(process.env.TEMP, 'printlab-dev-backup-b1c55eb8503941f9a573d33f3fd4ad4b.json'), 'utf8'));
if (config.projectRef !== source || config.driveLetter !== 'D' || config.label !== 'PRINTLAB') throw new Error('Source backup configuration mismatch');
execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/check-backup-drive.ps1', '-DriveLetter', 'D', '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { stdio: 'ignore' });
const root = 'D:\\PrintLabSuiteBackups\\sets';
if (!(await inspectSets(root)).some(item => item.id === id)) throw new Error('Verified source backup is missing');
const manifest = JSON.parse(await readFile(join(root, id, 'manifest.json'), 'utf8'));
if (manifest?.manifest?.version !== 2) throw new Error('Backup lacks the required permissions snapshot');
const cliEnv = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' };
delete cliEnv.SUPABASE_DB_PASSWORD;
let template;
try {
  template = execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'db', 'dump', `--remote=${target}`, '--dry-run', '--role-only'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'] });
} catch { throw new Error('Could not obtain temporary target connection'); }
const { credentials } = validateDryRun(template, 'roles');
const files = join(root, id, 'files');
// Supabase documents excluding these provider-managed vector tables. Omit only
// empty COPY blocks; never silently discard vector data from a backup.
let data = await readFile(join(files, 'data.sql'), 'utf8');
for (const table of ['buckets_vectors', 'vector_indexes']) {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = new RegExp(`^COPY "storage"\\."${escaped}" \\([^\\r\\n]*\\) FROM stdin;\\r?\\n\\\\\\.\\r?\\n`, 'gm');
  const matches = [...data.matchAll(block)];
  if (matches.length !== 1) throw new Error('Expected empty provider vector table not found; restore stopped');
  data = data.replace(block, '');
}
const permissions = permissionsSql(JSON.parse(await readFile(join(files, 'permissions.json'), 'utf8')));
data += `\nSET ROLE postgres;\n${permissions}`;
const env = { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, ...credentials };
try {
  execFileSync(join(config.pgBin, 'psql.exe'), ['--single-transaction', '--set=ON_ERROR_STOP=1', '--command=SET ROLE postgres', '--file', join(files, 'roles.sql'), '--file', join(files, 'schema.sql'), '--file', '-'], { env, input: data, stdio: ['pipe', 'ignore', 'pipe'], maxBuffer: 1024 * 1024 });
  console.log('PASS: synthetic database restore transaction committed to the reserved rehearsal project');
} catch (error) {
  const message = String(error.stderr || '');
  const reason = /permission denied|must be superuser/i.test(message) ? 'permission denied' : /already exists/i.test(message) ? 'object already exists' : /does not exist/i.test(message) ? 'required object missing' : /invalid command/i.test(message) ? 'unsupported psql command' : /could not connect|authentication failed/i.test(message) ? 'connection or authentication failure' : 'unclassified SQL error';
  const location = message.match(/(roles|schema|data)\.sql:(\d+):/i);
  const object = message.match(/permission denied for (schema|table|database|relation|function|sequence) ([a-z_][a-z0-9_]*)/i);
  console.error(`FAIL: database restore did not commit (${reason}${location ? `, ${location[1]}.sql line ${location[2]}` : ''}${object ? `, ${object[1]} ${object[2]}` : ''}); preserve target for investigation`);
  process.exitCode = 1;
}
