import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Store objects under generated names so remote object names cannot escape the set.
export async function exportStorage(storage, destination) {
  await mkdir(destination, { recursive: false });
  const { data: buckets, error } = await storage.listBuckets();
  if (error || !Array.isArray(buckets)) throw new Error('Storage bucket enumeration failed');
  const index = { version: 1, buckets: [], objects: [] };
  for (const bucket of buckets) {
    if (!bucket.id || index.buckets.some(existing => existing.id === bucket.id)) throw new Error('Invalid Storage bucket inventory');
    index.buckets.push(bucket);
    const api = storage.from(bucket.id);
    const seen = new Set();
    const walk = async (prefix) => {
      let offset = 0;
      for (;;) {
        const { data, error: listError } = await api.list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
        if (listError || !Array.isArray(data)) throw new Error('Storage object enumeration failed');
        for (const entry of data) {
          if (!entry.name || entry.name.includes('/')) throw new Error('Unexpected Storage entry');
          const name = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (seen.has(name)) throw new Error('Storage inventory changed during export');
          seen.add(name);
          if (entry.id === null) await walk(name);
          else {
            if (!entry.id) throw new Error('Unexpected Storage object');
            const { data: blob, error: downloadError } = await api.download(name);
            if (downloadError || !blob) throw new Error('Storage object download failed');
            if (Number.isSafeInteger(entry.metadata?.size) && entry.metadata.size !== blob.size) throw new Error('Storage object changed during export');
            const file = `object-${String(index.objects.length).padStart(10, '0')}`;
            await writeFile(join(destination, file), Buffer.from(await blob.arrayBuffer()), { flag: 'wx' });
            index.objects.push({ bucket: bucket.id, name, file, metadata: entry.metadata });
          }
        }
        if (data.length < 1000) break;
        offset += data.length;
      }
    };
    await walk('');
  }
  await writeFile(join(destination, 'index.json'), JSON.stringify(index), { flag: 'wx' });
  return index.objects.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [destination] = process.argv.slice(2);
  if (!destination || !process.env.PRINTLAB_BACKUP_URL || !process.env.PRINTLAB_BACKUP_KEY) {
    console.error('Storage export configuration is incomplete.'); process.exitCode = 1;
  } else {
    try {
      const client = createClient(process.env.PRINTLAB_BACKUP_URL, process.env.PRINTLAB_BACKUP_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      await exportStorage(client.storage, destination);
      console.log('Storage export complete.');
    } catch { console.error('Storage export failed; the backup is incomplete.'); process.exitCode = 1; }
  }
}
