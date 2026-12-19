import http from 'node:http';

const expectedKey = process.env.API_KEY || 'local-test-key';
let received = 0;
const server = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/measurements') { res.writeHead(404).end(); return; }
  if (req.headers['x-api-key'] !== expectedKey) { res.writeHead(401).end(); return; }
  let body = '';
  req.on('data', (chunk) => { body += chunk; if (body.length > 8192) req.destroy(); });
  req.on('end', () => {
    try {
      const value = JSON.parse(body);
      if (!value.sensor_id || !['temperature', 'humidity', 'light'].includes(value.sensor_type) || typeof value.value !== 'number' || !value.unit || typeof value.location?.lat !== 'number' || typeof value.location?.lon !== 'number' || !value.measured_at || Number.isNaN(Date.parse(value.measured_at))) throw new Error('Invalid measurement');
      received++;
      if (received % 100 === 0) console.log(`Received ${received} messages`);
      res.writeHead(202, { 'content-type': 'application/json' }).end(JSON.stringify({ message_id: String(received) }));
    } catch { res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Invalid measurement' })); }
  });
});
server.listen(8080, '127.0.0.1', () => console.log('Local receiver: http://127.0.0.1:8080/measurements'));
