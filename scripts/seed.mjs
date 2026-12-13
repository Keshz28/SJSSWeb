// Loads db/seed/content.json into site_content. Only fills sections that are still
// empty, so it never overwrites edits made in the admin. --force replaces everything
// (a copy of what was there is kept in content_history first).
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { parseDoc } from '../api/_lib/content.mjs';

const force = process.argv.includes('--force');
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) { console.error('Set DATABASE_URL_UNPOOLED (or DATABASE_URL) in .env.local first.'); process.exit(1); }
const seed = JSON.parse(readFileSync(new URL('../db/seed/content.json', import.meta.url), 'utf8'));
const client = new pg.Client({
  connectionString: url.replace(/([?&]sslmode=)(require|prefer|verify-ca)(?=&|$)/, '$1verify-full'),
});
try {
  await client.connect();
  await client.query('begin');
  for (const [doc, raw] of Object.entries(seed)) {
    const data = parseDoc(doc, raw);
    const { rows } = await client.query('select data from public.site_content where doc = $1', [doc]);
    if (rows.length && !force) { console.log(`  · ${doc}: already has content, left alone`); continue; }
    if (rows.length)
      await client.query(`insert into public.content_history(doc, action, data) values ($1, 'Before re-seeding', $2)`, [doc, rows[0].data]);
    await client.query(
      `insert into public.site_content(doc, data) values ($1, $2)
       on conflict (doc) do update set data = excluded.data, updated_at = now(), updated_by = null`, [doc, data]);
    await client.query(`insert into public.content_history(doc, action, data) values ($1, 'Imported starting content', $2)`, [doc, data]);
    console.log(`  ✓ ${doc}`);
  }
  await client.query('commit');
  console.log('Seed done.');
} catch (error) {
  await client.query('rollback').catch(() => {});
  console.error(`Seed stopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
