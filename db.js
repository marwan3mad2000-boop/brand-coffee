'use strict';

const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.HABBA_DB || path.join(__dirname, 'data', 'habba.db');

const CONFIG = {
  deliveryFee: 35,
  freeOver: 800,
  areas: ['٦ أكتوبر', 'الشيخ زايد', 'حدايق أكتوبر', 'الجيزة', 'المهندسين', 'مكان تاني'],
  currency: 'ج.م',
};

const ROASTS = [
  {
    id: 'light',
    name_ar: 'إثيوبيا جوجي',
    level_ar: 'تحميصة فاتحة',
    notes: ['ياسمين', 'خوخ', 'عسل'],
    desc_ar:
      'بنخفّف التحميص عشان الحمضية والفواكهة تفضل طالعة. أحسن حاجة في الـ V60 أو أي فلتر، وسيبها تبرد شوية قبل ما تشرب.',
    acidity: 90,
    body: 30,
    sweetness: 60,
    price250: 320,
    price1000: 1050,
    image: 'bag-light.webp',
    sort: 1,
  },
  {
    id: 'mid',
    name_ar: 'كولومبيا هويلا',
    level_ar: 'تحميصة وسط',
    notes: ['كراميل', 'بندق', 'برتقال'],
    desc_ar:
      'التحميصة اللي بنشربها كل يوم. متوازنة وحلوة، وتنفع إسبريسو وميكر من غير ما تحتاج تظبطها كتير.',
    acidity: 55,
    body: 60,
    sweetness: 80,
    price250: 280,
    price1000: 920,
    image: 'bag-mid.webp',
    sort: 2,
  },
  {
    id: 'dark',
    name_ar: 'البرازيل سيرادو',
    level_ar: 'تحميصة غامقة',
    notes: ['شوكولاتة', 'كاكاو', 'لوز محمص'],
    desc_ar:
      'غامقة وحلوة من غير مرارة. معمولة للحليب واللاتيه، وبتطلع كريمية في الإسبريسو.',
    acidity: 15,
    body: 95,
    sweetness: 55,
    price250: 240,
    price1000: 780,
    image: 'bag-dark.webp',
    sort: 3,
  },
];

function migrate(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS roasts (
      id TEXT PRIMARY KEY,
      name_ar TEXT NOT NULL,
      level_ar TEXT NOT NULL,
      notes TEXT NOT NULL,
      desc_ar TEXT NOT NULL,
      acidity INTEGER NOT NULL,
      body INTEGER NOT NULL,
      sweetness INTEGER NOT NULL,
      image TEXT NOT NULL,
      sort INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      roast_id TEXT NOT NULL REFERENCES roasts(id),
      name_ar TEXT NOT NULL,
      weight_g INTEGER NOT NULL,
      price INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      area TEXT NOT NULL,
      address TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      subtotal INTEGER NOT NULL,
      delivery INTEGER NOT NULL,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'registered',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      weight_g INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      qty INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(code);
    CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
  `);
}

function seed(db) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM roasts').get().c;
  if (count > 0) return;

  const insertRoast = db.prepare(
    `INSERT INTO roasts (id, name_ar, level_ar, notes, desc_ar, acidity, body, sweetness, image, sort)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertProduct = db.prepare(
    `INSERT INTO products (id, roast_id, name_ar, weight_g, price, active, sort) VALUES (?, ?, ?, ?, ?, 1, ?)`
  );

  db.exec('BEGIN');
  try {
    ROASTS.forEach((r) => {
      insertRoast.run(
        r.id, r.name_ar, r.level_ar, JSON.stringify(r.notes), r.desc_ar,
        r.acidity, r.body, r.sweetness, r.image, r.sort
      );
      insertProduct.run(`${r.id}-250`, r.id, r.name_ar, 250, r.price250, r.sort * 10);
      insertProduct.run(`${r.id}-1000`, r.id, r.name_ar, 1000, r.price1000, r.sort * 10 + 1);
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

let db;

function getDb() {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  migrate(db);
  seed(db);
  return db;
}

function listRoasts() {
  return getDb()
    .prepare('SELECT * FROM roasts ORDER BY sort')
    .all()
    .map((r) => ({ ...r, notes: JSON.parse(r.notes) }));
}

function listProducts() {
  return getDb()
    .prepare(
      `SELECT p.id, p.roast_id, p.name_ar, p.weight_g, p.price, p.sort,
              r.level_ar, r.notes, r.image
         FROM products p JOIN roasts r ON r.id = p.roast_id
        WHERE p.active = 1
        ORDER BY p.sort`
    )
    .all()
    .map((p) => ({ ...p, notes: JSON.parse(p.notes) }));
}

const PHONE = /^01[0125]\d{8}$/;

class OrderError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

function clean(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function createOrder(input) {
  const name = clean(input.name, 60);
  const phone = clean(input.phone, 20).replace(/[\s-]/g, '');
  const area = clean(input.area, 40);
  const address = clean(input.address, 220);
  const notes = clean(input.notes, 300);

  if (name.length < 2) throw new OrderError('اكتب اسمك بالكامل.');
  if (!PHONE.test(phone)) throw new OrderError('رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015.');
  if (!CONFIG.areas.includes(area)) throw new OrderError('اختار المنطقة من القايمة.');
  if (address.length < 8) throw new OrderError('اكتب عنوان واضح، الشارع ورقم العمارة.');

  const items = Array.isArray(input.items) ? input.items : [];
  if (items.length === 0) throw new OrderError('السلة فاضية.');
  if (items.length > 12) throw new OrderError('عدد الأصناف كبير.');

  const db = getDb();
  const lookup = db.prepare(
    `SELECT p.id, p.name_ar, p.weight_g, p.price, p.active FROM products p WHERE p.id = ?`
  );

  const lines = [];
  let subtotal = 0;

  for (const raw of items) {
    const id = clean(raw && raw.id, 40);
    const qty = Math.max(1, Math.min(10, Number(raw && raw.qty) || 1));
    const product = lookup.get(id);
    if (!product || !product.active) throw new OrderError('في صنف في السلة مش موجود.');
    subtotal += product.price * qty;
    lines.push({
      product_id: product.id,
      name_ar: product.name_ar,
      weight_g: product.weight_g,
      unit_price: product.price,
      qty,
    });
  }

  const delivery = subtotal >= CONFIG.freeOver ? 0 : CONFIG.deliveryFee;
  const total = subtotal + delivery;
  const code = makeCode(db);
  const now = new Date().toISOString();

  const insertOrder = db.prepare(
    `INSERT INTO orders (code, customer_name, phone, area, address, notes, subtotal, delivery, total, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'registered', ?)`
  );
  const insertItem = db.prepare(
    `INSERT INTO order_items (order_id, product_id, name_ar, weight_g, unit_price, qty) VALUES (?, ?, ?, ?, ?, ?)`
  );

  db.exec('BEGIN');
  try {
    const info = insertOrder.run(code, name, phone, area, address, notes, subtotal, delivery, total, now);
    const orderId = Number(info.lastInsertRowid);
    for (const line of lines) {
      insertItem.run(orderId, line.product_id, line.name_ar, line.weight_g, line.unit_price, line.qty);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { code, subtotal, delivery, total, status: 'registered', createdAt: now, items: lines };
}

const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function makeCode(db) {
  const exists = db.prepare('SELECT 1 FROM orders WHERE code = ?');
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let body = '';
    for (let i = 0; i < 4; i += 1) {
      body += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    const code = `HB-${body}`;
    if (!exists.get(code)) return code;
  }
  return `HB-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

function getOrder(code) {
  const clean_code = clean(code, 12).toUpperCase();
  if (!/^HB-[A-Z0-9]{3,6}$/.test(clean_code)) return null;
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE code = ?').get(clean_code);
  if (!order) return null;
  const items = db
    .prepare('SELECT product_id, name_ar, weight_g, unit_price, qty FROM order_items WHERE order_id = ?')
    .all(order.id);
  return {
    code: order.code,
    status: order.status,
    createdAt: order.created_at,
    subtotal: order.subtotal,
    delivery: order.delivery,
    total: order.total,
    area: order.area,
    items,
  };
}

function orderStats() {
  const db = getDb();
  const orders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
  const products = db.prepare('SELECT COUNT(*) AS c FROM products WHERE active = 1').get().c;
  return { orders, products };
}

module.exports = { CONFIG, OrderError, listRoasts, listProducts, createOrder, getOrder, orderStats, DB_PATH };
