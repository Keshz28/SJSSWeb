// Postgres access for the API (Neon in production), same approach as sjss-accounts.
import pg from 'pg';

const { Pool, types: pgTypes } = pg;

/**
 * The connection string for this deployment. Preview deployments (every push to a
 * branch other than main) never use the live database, even if DATABASE_URL is
 * shared with them by mistake: they use PREVIEW_DATABASE_URL (e.g. a Neon branch)
 * or run without a database, showing the built-in content.
 */
function databaseUrl() {
  return process.env.VERCEL_ENV === 'preview' ? process.env.PREVIEW_DATABASE_URL : process.env.DATABASE_URL;
}

/** True when a Postgres connection string is configured for this deployment. */
export function configured() {
  return Boolean(databaseUrl());
}

// Dates and timestamps come back as the exact strings Postgres produces.
const DATE = 1082, TIMESTAMP = 1114, TIMESTAMPTZ = 1184;
const types = {
  getTypeParser: (oid, format) =>
    oid === DATE || oid === TIMESTAMP || oid === TIMESTAMPTZ ? (v) => v : pgTypes.getTypeParser(oid, format),
};

/** Neon's strings use sslmode=require; pin full certificate verification explicitly. */
export function strictTls(url) {
  return url.replace(/([?&]sslmode=)(require|prefer|verify-ca)(?=&|$)/, '$1verify-full');
}

const holder = globalThis;
function pool() {
  if (!configured()) throw Object.assign(new Error('The database is not configured.'), { status: 503 });
  if (!holder.sjssWebPool) {
    const created = new Pool({
      connectionString: strictTls(databaseUrl()),
      max: Number(process.env.DATABASE_POOL_MAX) || 3,
      // Neon closes idle connections and can scale to zero.
      idleTimeoutMillis: 10_000,
      // A suspended Neon compute can take a few seconds to wake.
      connectionTimeoutMillis: 15_000,
      types,
    });
    created.on('error', (error) => console.error('Database connection closed:', error.message));
    holder.sjssWebPool = created;
  }
  return holder.sjssWebPool;
}

/**
 * Runs `work(sql)` in one transaction. `sql(text, params)` resolves to the rows.
 * Everything is rolled back if `work` throws.
 */
export async function tx(work) {
  const client = await pool().connect();
  let broken = false;
  try {
    await client.query("begin; set local statement_timeout = '15s';");
    const result = await work(async (text, params) => (await client.query(text, params)).rows);
    await client.query('commit');
    return result;
  } catch (error) {
    try { await client.query('rollback'); } catch { broken = true; }
    throw error;
  } finally {
    client.release(broken);
  }
}
