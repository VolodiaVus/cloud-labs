import express from 'express';

export function createApp(pool) {
  const app = express();
  const cache = { value: null, expiresAt: 0, hits: 0, misses: 0, bypasses: 0, databaseReads: 0 };
  const cacheEnabled = process.env.CACHE_ENABLED !== 'false';
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', async (_req, res, next) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', version: '1.1.0' });
    } catch (error) { next(error); }
  });

  app.post('/authors', async (req, res, next) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 120) return res.status(400).json({ error: 'name must contain 1–120 characters' });
    try {
      const result = await pool.query('INSERT INTO authors (name) VALUES ($1) RETURNING id, name, created_at', [name]);
      res.status(201).json(result.rows[0]);
    } catch (error) { next(error); }
  });

  app.get('/authors/:id', async (req, res, next) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: 'invalid author id' });
    try {
      const result = await pool.query('SELECT id, name, created_at FROM authors WHERE id = $1', [req.params.id]);
      if (!result.rowCount) return res.status(404).json({ error: 'author not found' });
      res.json(result.rows[0]);
    } catch (error) { next(error); }
  });

  app.post('/posts', async (req, res, next) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const authorId = req.body?.authorId;
    if (!title || title.length > 200 || !body || body.length > 10000 || !validId(authorId)) {
      return res.status(400).json({ error: 'title (1–200), body (1–10000), and a positive integer authorId are required' });
    }
    try {
      const result = await pool.query('INSERT INTO posts (author_id, title, body) VALUES ($1, $2, $3) RETURNING id, author_id, title, body, created_at', [authorId, title, body]);
      res.status(201).json(result.rows[0]);
    } catch (error) {
      if (error.code === '23503') return res.status(404).json({ error: 'author not found' });
      next(error);
    }
  });

  app.get('/posts', async (_req, res, next) => {
    try {
      const bypass = !cacheEnabled || _req.get('Cache-Control') === 'no-cache';
      if (!bypass && cache.value && Date.now() < cache.expiresAt) {
        cache.hits++;
        res.set('X-Cache', 'HIT');
        return res.json(cache.value);
      }
      if (bypass) cache.bypasses++; else cache.misses++;
      cache.databaseReads++;
      const result = await pool.query('SELECT id, author_id, title, body, created_at FROM posts ORDER BY created_at DESC, id DESC LIMIT 50');
      if (!bypass) { cache.value = result.rows; cache.expiresAt = Date.now() + 30000; }
      res.set('X-Cache', bypass ? 'BYPASS' : 'MISS');
      res.json(result.rows);
    } catch (error) { next(error); }
  });

  app.get('/metrics/cache', (_req, res) => {
    res.json({ enabled: cacheEnabled, hits: cache.hits, misses: cache.misses, bypasses: cache.bypasses, databaseReads: cache.databaseReads, ttlSeconds: 30 });
  });

  app.get('/posts/:id', async (req, res, next) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: 'invalid post id' });
    try {
      const result = await pool.query('SELECT id, author_id, title, body, created_at FROM posts WHERE id = $1', [req.params.id]);
      if (!result.rowCount) return res.status(404).json({ error: 'post not found' });
      res.json(result.rows[0]);
    } catch (error) { next(error); }
  });

  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'request body too large' });
    console.error('Request failed:', error.message);
    res.status(500).json({ error: 'internal server error' });
  });
  return app;
}

function validId(value) {
  return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647;
}
