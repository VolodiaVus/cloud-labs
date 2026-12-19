import http from 'k6/http';
import { check, sleep } from 'k6';

const base = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const users = Number(__ENV.USERS || 10);
const cacheHeaders = __ENV.CACHE_MODE === 'off' ? { 'Cache-Control': 'no-cache' } : {};
export const options = {
  stages: [
    { duration: '3m', target: users },
    { duration: '5m', target: users },
    { duration: '2m', target: 0 },
  ],
  thresholds: { http_req_failed: ['rate<0.05'] },
};

export function setup() {
  const response = http.post(`${base}/authors`, JSON.stringify({ name: `Load test ${Date.now()}` }), { headers: { 'Content-Type': 'application/json' } });
  if (response.status !== 201) throw new Error(`Could not create test author: ${response.status} ${response.body}`);
  return { authorId: response.json('id') };
}

export default function (data) {
  const headers = { 'Content-Type': 'application/json' };
  const created = http.post(`${base}/posts`, JSON.stringify({ title: `Test ${__VU}-${__ITER}`, body: 'Load testing', authorId: data.authorId }), { headers });
  if (!check(created, { 'post created': (r) => r.status === 201 })) { sleep(1); return; }
  const id = created.json('id');
  for (let i = 0; i < 9; i++) {
    const path = i % 3 === 0 ? `/posts/${id}` : i % 3 === 1 ? `/authors/${data.authorId}` : '/posts';
    check(http.get(base + path, { headers: cacheHeaders }), { 'read succeeds': (r) => r.status === 200 });
  }
  sleep(1);
}
