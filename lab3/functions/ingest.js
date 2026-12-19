import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { timingSafeEqual, randomUUID } from 'node:crypto';
import { validate } from './validation.js';
const sqs = new SQSClient({});
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
export async function handler(event) {
  const key = Buffer.from(event.headers?.['x-api-key'] || '');
  const expected = Buffer.from(process.env.API_KEY || '');
  if (!expected.length || key.length !== expected.length || !timingSafeEqual(key, expected)) return reply(403, { error: 'Forbidden' });
  let m; try { m = JSON.parse(event.body || ''); } catch { return reply(400, { error: 'invalid JSON' }); }
  const error = validate(m); if (error) return reply(400, { error });
  const id = randomUUID();
  await sqs.send(new SendMessageCommand({ QueueUrl: process.env.QUEUE_URL, MessageBody: JSON.stringify({ id, measurement: m }) }));
  return reply(202, { message_id: id });
}
