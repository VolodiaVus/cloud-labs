const url = process.env.INGEST_URL || 'http://127.0.0.1:8080/measurements';
const apiKey = process.env.API_KEY || 'local-test-key';
const duration = Number(process.env.DURATION_SECONDS || 300);
const definitions = [
  { id: 'temperature-1', type: 'temperature', unit: '°C', interval: Number(process.env.TEMPERATURE_INTERVAL_MS || 100), value: () => 18 + Math.random() * 12 },
  { id: 'humidity-1', type: 'humidity', unit: '%', interval: Number(process.env.HUMIDITY_INTERVAL_MS || 100), value: () => 35 + Math.random() * 35 },
  { id: 'light-1', type: 'light', unit: 'lux', interval: Number(process.env.LIGHT_INTERVAL_MS || 100), value: () => 100 + Math.random() * 900 },
];
if (!Number.isFinite(duration) || duration <= 0 || duration > 600) throw new Error('DURATION_SECONDS must be between 0 and 600');
if (definitions.some((s) => !Number.isInteger(s.interval) || s.interval < 20 || s.interval > 100)) throw new Error('Sensor intervals must be integers between 20 and 100 ms');
let sent = 0, errors = 0, stopped = false;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stop = () => { stopped = true; };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setTimeout(stop, duration * 1000);
const log = setInterval(() => console.log(JSON.stringify({ sent, errors })), 5000);
console.log(`Starting ${definitions.length} sensors; duration ${duration}s`);
await Promise.all(definitions.map(async (sensor) => {
  while (!stopped) {
    const start = Date.now();
    const measurement = { sensor_id: sensor.id, sensor_type: sensor.type, value: Number(sensor.value().toFixed(2)), unit: sensor.unit, location: { lat: 49.8397, lon: 24.0297 }, measured_at: new Date().toISOString() };
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey }, body: JSON.stringify(measurement), signal: AbortSignal.timeout(5000) });
      if (response.status !== 202) throw new Error(`HTTP ${response.status}`);
      sent++;
    } catch (error) { errors++; console.error(`${sensor.id}: ${error.message}`); }
    await wait(Math.max(0, sensor.interval - (Date.now() - start)));
  }
}));
clearInterval(log);
console.log(JSON.stringify({ sent, errors, finished: true }));
