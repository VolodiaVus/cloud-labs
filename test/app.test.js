import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('HTTP endpoints validate inputs and return database results', async (t) => {
  const calls = [];
  const pool = { async query(sql, params) {
    calls.push({ sql, params });
    if (sql.includes('INSERT INTO authors')) return { rows: [{ id: 1, name: params[0] }], rowCount: 1 };
    if (sql.includes('INSERT INTO posts')) {
      if (params[0] === 99) throw Object.assign(new Error('foreign key'), { code: '23503' });
      return { rows: [{ id: 2, author_id: params[0], title: params[1], body: params[2] }], rowCount: 1 };
    }
    if (sql.includes('WHERE id')) return { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 0 };
  }};
  const server = createApp(pool).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await fetch(base + '/health')).status, 200);
  assert.equal((await post('/authors', { name: '   ' })).status, 400);
  const author = await post('/authors', { name: '  Олена  ' });
  assert.equal(author.status, 201);
  assert.equal((await author.json()).name, 'Олена');
  assert.equal((await post('/posts', { authorId: 0, title: 'x', body: 'y' })).status, 400);
  assert.equal((await post('/posts', { authorId: 99, title: 'x', body: 'y' })).status, 404);
  const created = await post('/posts', { authorId: 1, title: 'x', body: 'y' });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).author_id, 1);
  assert.equal((await fetch(base + '/posts/nope')).status, 400);
  assert.equal((await fetch(base + '/posts/42')).status, 404);
  assert.deepEqual(await (await fetch(base + '/posts')).json(), []);
  assert.equal((await fetch(base + '/posts')).headers.get('x-cache'), 'HIT');
  assert.equal((await fetch(base + '/posts', { headers: { 'Cache-Control': 'no-cache' } })).headers.get('x-cache'), 'BYPASS');
  const metrics = await (await fetch(base + '/metrics/cache')).json();
  assert.equal(metrics.hits, 1);
  assert.equal(metrics.misses, 1);
  assert.equal(metrics.bypasses, 1);
  assert.ok(calls.some(({ params }) => params?.[0] === 'Олена'));
});
