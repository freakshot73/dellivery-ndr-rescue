import pg from 'pg';
import { schema } from './schema.mjs';
const url = process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL for the private database migration.');
const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10000 });
try {
  await client.connect();
  await client.query('BEGIN');
  await client.query("SET LOCAL lock_timeout = '8s'");
  await client.query('SELECT pg_advisory_xact_lock(3171002)');
  await client.query(schema);
  await client.query('COMMIT');
  console.log('PostgreSQL schema ready.');
} catch {
  console.error('Migration failed. Check the database, access and TLS.');
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
