import { pool, ensureSchema } from './db.js';
import { timingSafeEqual } from 'node:crypto';
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
let ready;
export async function handler(event) {
  const key = Buffer.from(event.headers?.['x-api-key'] || ''); const expected = Buffer.from(process.env.API_KEY || '');
  if (!expected.length || key.length !== expected.length || !timingSafeEqual(key, expected)) return reply(403, { error: 'Forbidden' });
  const id = event.pathParameters?.sensor_id, q = event.queryStringParameters || {};
  const utc = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/;
  const limit = Number(q.limit || 100);
  if (!id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || !utc.test(q.from || '') || !utc.test(q.to || '') || !Number.isFinite(Date.parse(q.from)) || !Number.isFinite(Date.parse(q.to)) || Date.parse(q.from) > Date.parse(q.to) || !Number.isInteger(limit) || limit < 1 || limit > 500) return reply(400, { error: 'invalid sensor_id, from, to or limit' });
  ready ||= ensureSchema().catch(e => { ready = undefined; throw e; }); await ready;
  const result = await pool.query('SELECT id,sensor_id,sensor_type,value,unit,lat,lon,measured_at,is_anomaly FROM sensor_measurements WHERE sensor_id=$1 AND measured_at BETWEEN $2 AND $3 ORDER BY measured_at DESC LIMIT $4', [id,q.from,q.to,limit]);
  return reply(200, result.rows);
}
