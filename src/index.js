import pg from 'pg';
import { createApp } from './app.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
// Serialize initial schema creation when multiple replicas start together.
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(71926001)');
  await client.query(`CREATE TABLE IF NOT EXISTS authors (
  id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`);
  await client.query(`CREATE TABLE IF NOT EXISTS posts (
  id SERIAL PRIMARY KEY, author_id INTEGER NOT NULL REFERENCES authors(id),
  title VARCHAR(200) NOT NULL, body TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`);
  await client.query('CREATE INDEX IF NOT EXISTS posts_created_at_idx ON posts (created_at DESC, id DESC)');
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
}
const server = createApp(pool).listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('API listening'));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => {
  console.log(`Received ${signal}; shutting down`);
  server.close(async () => { await pool.end(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
});
