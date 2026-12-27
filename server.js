'use strict';

const path = require('path');
const express = require('express');

const db = require('./db');
const render = require('./lib/render');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: '7d',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  })
);

app.get('/', (req, res) => {
  const html = render.page({
    products: db.listProducts(),
    roasts: db.listRoasts(),
    config: db.CONFIG,
  });
  res.set('Cache-Control', 'no-cache');
  res.type('html').send(html);
});

app.get('/api/products', (req, res) => {
  res.json({ products: db.listProducts() });
});

app.get('/api/roasts', (req, res) => {
  res.json({ roasts: db.listRoasts() });
});

app.get('/api/config', (req, res) => {
  res.json(db.CONFIG);
});

app.post('/api/orders', (req, res, next) => {
  try {
    const order = db.createOrder(req.body || {});
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

app.get('/api/orders/:code', (req, res) => {
  const order = db.getOrder(req.params.code);
  if (!order) {
    return res.status(404).json({ error: 'مفيش أوردر بالكود ده. راجع الكود وجرب تاني.' });
  }
  res.json({ order });
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, ...db.orderStats() });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'المسار مش موجود.' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'حصلت مشكلة عندنا، جرب تاني بعد شوية.' : err.message,
  });
});

const server = app.listen(PORT, () => {
  console.log(`حبة — http://localhost:${PORT}`);
  console.log(`قاعدة البيانات: ${db.DB_PATH}`);
});

module.exports = server;
