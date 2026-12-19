import { pool, ensureSchema } from './db.js';
import { validate } from './validation.js';
const ranges = { temperature: [-40, 60], humidity: [0, 100], light: [0, 100000] };
let ready;
export async function handler(event) {
  ready ||= ensureSchema().catch(e => { ready = undefined; throw e; });
  await ready;
  const batchItemFailures = [];
  for (const record of event.Records) {
    try {
      const { id, measurement: m } = JSON.parse(record.body);
      const error = validate(m); if (error) throw new Error(error);
      const [min, max] = ranges[m.sensor_type];
      await pool.query('INSERT INTO sensor_measurements (id,sensor_id,sensor_type,value,unit,lat,lon,measured_at,is_anomaly) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING', [id,m.sensor_id,m.sensor_type,m.value,m.unit,m.location.lat,m.location.lon,m.measured_at,m.value < min || m.value > max]);
      console.log(JSON.stringify({ message_id: id, sensor_type: m.sensor_type, processed: true }));
    } catch (e) { console.error('message failed', record.messageId, e.message); batchItemFailures.push({ itemIdentifier: record.messageId }); }
  }
  return { batchItemFailures };
}
