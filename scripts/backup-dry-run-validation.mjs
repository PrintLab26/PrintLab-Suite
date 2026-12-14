import { createHash } from 'node:crypto';

// Reviewed Supabase CLI 3.2.0 dry-run templates, excluding connection exports.
const hashes = {
  roles: '179a1cef7001ec65d3de2486a263a925f35b2a16556f6e80d2f4cafc4b6a2e0c',
  schema: 'a179f1fbe3541f770c43c0471f5cda9166ce8d6eb1afef57bd7391c645d47a8c',
  data: '7b2fcb77cc0bbe2d3a446c90f70ba24bd4210ba8ef08b23147c3d55fe03ae6f5',
};
const names = ['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE'];

export function validateDryRun(output, kind) {
  if (!Object.hasOwn(hashes, kind) || typeof output !== 'string') throw new Error('Unsupported export template');
  const start = output.indexOf('#!/usr/bin/env bash');
  if (start < 0) throw new Error('Export script missing');
  const lines = output.slice(start).replace(/\r\n/g, '\n').split('\n');
  const credentials = Object.create(null);
  const scriptLines = [];
  for (const line of lines) {
    if (line.startsWith('export ')) {
      const match = /^export (PGHOST|PGPORT|PGUSER|PGPASSWORD|PGDATABASE)="([^"\r\n$`\\]*)"$/.exec(line);
      if (!match || Object.hasOwn(credentials, match[1])) throw new Error('Unsafe or unexpected connection value');
      credentials[match[1]] = match[2];
    } else scriptLines.push(line);
  }
  if (names.some(name => !Object.hasOwn(credentials, name))) throw new Error('Incomplete connection values');
  const script = scriptLines.join('\n').trimEnd();
  if (createHash('sha256').update(script).digest('hex') !== hashes[kind]) throw new Error('Export template changed; review required');
  return { script, credentials };
}
