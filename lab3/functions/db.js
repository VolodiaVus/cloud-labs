import pg from 'pg';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1, idleTimeoutMillis: 5000, connectionTimeoutMillis: 5000 });
export async function ensureSchema() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(71926003)');
    await client.query(`CREATE TABLE IF NOT EXISTS sensor_measurements (
      id UUID PRIMARY KEY, sensor_id VARCHAR(100) NOT NULL, sensor_type VARCHAR(20) NOT NULL,
      value DOUBLE PRECISION NOT NULL, unit VARCHAR(10) NOT NULL, lat DOUBLE PRECISION NOT NULL,
      lon DOUBLE PRECISION NOT NULL, measured_at TIMESTAMPTZ NOT NULL, is_anomaly BOOLEAN NOT NULL)`);
    await client.query('CREATE INDEX IF NOT EXISTS sensor_history_idx ON sensor_measurements (sensor_id, measured_at DESC)');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
