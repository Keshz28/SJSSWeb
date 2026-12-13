// Local stand-in for Neon: a real Postgres (PGlite) on 127.0.0.1:5433, kept in ./.pglite.
//   npm run dev:db     then, in .env.local:
//   DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres?sslmode=disable
//   DATABASE_POOL_MAX=1   (PGlite serves one connection at a time)
// Delete ./.pglite to start again from an empty database.
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create(new URL('../.pglite', import.meta.url).pathname);
const server = new PGLiteSocketServer({ db, port: 5433, host: '127.0.0.1' });
await server.start();
console.log('Local Postgres (PGlite) ready on 127.0.0.1:5433 — Ctrl+C to stop.');
const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
