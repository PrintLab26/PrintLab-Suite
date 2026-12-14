import { execFileSync } from 'node:child_process';
import { closeSync, openSync, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { validateDryRun } from './backup-dry-run-validation.mjs';

const flags = { roles: ['--role-only'], schema: [], data: ['--data-only', '--use-copy'] };

// Test-only dependency injection permits failure checks without executing a dump.
export function portableExport({ cli, projectRef, kind, output, pgBin, gitBin }, invoke = execFileSync) {
  if (!Object.hasOwn(flags, kind) || !/^[a-z0-9]+$/.test(projectRef) || !cli || !output || !pgBin || !gitBin) throw new Error('Invalid portable export configuration');
  let template;
  try {
    const cliEnv = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' };
    delete cliEnv.SUPABASE_DB_PASSWORD;
    template = invoke(process.execPath, [cli, 'db', 'dump', `--remote=${projectRef}`, '--dry-run', ...flags[kind]], {
      encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1024 * 1024,
    });
  } catch { throw new Error('Unable to obtain export template'); }
  const { script, credentials } = validateDryRun(template, kind);
  // CLI 3.2.0 emits the singular spelling, which PostgreSQL 17 rejects.
  // Only rewrite the already hash-verified option, preserving its meaning.
  const option = '--quote-all-identifier \\';
  if (script.split(option).length !== 2) throw new Error('Expected export option missing or repeated');
  const executableScript = script.replace(option, '--quote-all-identifiers \\');
  const env = {
    SystemRoot: process.env.SystemRoot,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    PATH: [pgBin, gitBin, join(process.env.SystemRoot || 'C:\\Windows', 'System32')].join(delimiter),
    ...credentials,
  };
  let fd;
  try {
    fd = openSync(output, 'wx');
    invoke(join(gitBin, 'bash.exe'), ['--noprofile', '--norc', '-s'], { input: executableScript, env, stdio: ['pipe', fd, 'ignore'] });
    if (statSync(output).size === 0) throw new Error('Empty export');
  } catch { throw new Error('Portable database export failed'); }
  finally { if (fd !== undefined) closeSync(fd); }
}
