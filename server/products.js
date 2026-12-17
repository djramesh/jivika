import { randomUUID } from 'node:crypto';
import { json, transaction } from './db.js';
import { cleanText, httpsUrl, requireValue, sha256 } from './validation.js';

const CATEGORY_CLUSTERS = { Spices: 'spice', Tea: 'tea', Citrus: 'citrus', 'Bamboo & Craft': 'bamboo', 'Agri-Inputs': 'bamboo' };
const MAX_STOCK = 100_000;

export const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

export function paise(value, label, max = 1_000_000) {
  const amount = Math.round(Number(value) * 100);
  requireValue(Number.isSafeInteger(amount) && amount >= 0 && amount <= max * 100 && Math.abs(Number(value) * 100 - amount) < 0.00001,
    `Enter a valid ${label} with up to two decimal places.`);
  return amount;
}

function imagePath(value) {
  const path = cleanText(value, 'image URL', 2000);
  return /^\/(?!\/)[\w./% -]+$/.test(path) ? path : httpsUrl(path, 'image URL');
}

export function normalizeProduct(input, previousVariants = []) {
  requireValue(input && typeof input === 'object' && !Array.isArray(input), 'Enter valid product details.');
  const name = cleanText(input.name, 'product name', 160);
  const category = cleanText(input.category, 'category', 80);
  const description = cleanText(input.description, 'description', 5000, false);
  requireValue(Array.isArray(input.images) && input.images.length <= 12, 'Use up to 12 product photos.');
  const images = input.images.map(imagePath);
  requireValue(Array.isArray(input.variants) && input.variants.length > 0 && input.variants.length <= 30, 'Add between 1 and 30 pack sizes.');
  const known = new Set(previousVariants.map(({ id }) => id));
  const used = new Set();
  const variants = input.variants.map((variant) => {
    requireValue(variant && typeof variant === 'object', 'Enter valid pack details.');
    const id = variant.id || randomUUID();
    requireValue(!used.has(id) && (!variant.id || known.has(id)), 'Pack sizes changed. Reload the product and try again.', 409);
    used.add(id);
    const price = paise(variant.price, 'selling price');
    const mrp = paise(variant.mrp || 0, 'MRP');
    const stock = variant.stock;
    requireValue(Number.isInteger(stock) && stock >= 0 && stock <= MAX_STOCK, 'Enter a whole stock quantity between 0 and 100,000.');
    requireValue(price > 0 || stock === 0, 'Enter a selling price before making this pack available.');
    requireValue(!mrp || mrp >= price, 'MRP must be at least the selling price.');
    return { id, label: cleanText(variant.label, 'pack size', 120), sku: cleanText(variant.sku, 'SKU', 80, false), price, mrp, stock, active: true };
  });
  requireValue(!input.highlights || Array.isArray(input.highlights), 'Enter valid product highlights.');
  requireValue(!input.specs || Array.isArray(input.specs), 'Enter valid product specifications.');
  const highlights = (input.highlights || []).slice(0, 20).map((item) => cleanText(item, 'highlight', 300));
  const specs = (input.specs || []).slice(0, 20).map((spec) => ({ label: cleanText(spec?.label, 'specification', 150), value: cleanText(spec?.value, 'specification value', 300, false) }));
  return {
    detail: {
      name, category, images, description, highlights, specs,
      shortDescription: cleanText(input.shortDescription, 'short description', 700, false) || description.slice(0, 300),
      scientificName: cleanText(input.scientificName, 'scientific name', 160, false),
      origin: cleanText(input.origin, 'origin', 200, false),
      badge: cleanText(input.badge, 'badge', 120, false),
      clusterId: CATEGORY_CLUSTERS[category] || '',
    },
    variants: [...variants, ...previousVariants.filter(({ id }) => !used.has(id)).map((variant) => ({ ...variant, active: false }))],
  };
}

export function presentProduct(row, admin = false) {
  const detail = json(row.detail);
  const variants = json(row.variants).filter((variant) => variant.active).map(({ id, label, sku, price, mrp, stock }) => ({ id, label, sku, price: price / 100, mrp: mrp / 100, stock }));
  const product = {
    ...detail, id: row.id, slug: row.slug, ownerId: row.owner_id, sellerName: row.seller_name || 'Jeevika',
    img: detail.images[0] || '', productImages: detail.images, variants,
    inStock: variants.some(({ price, stock }) => price > 0 && stock > 0),
  };
  if (!admin) return product;
  return {
    ...product, version: row.version, status: row.status, createdAt: row.created_at,
    unit: variants.length === 1 ? variants[0].label : `${variants.length} pack sizes`,
    price: variants[0]?.price, mrp: variants[0]?.mrp, stock: variants.reduce((sum, variant) => sum + variant.stock, 0),
  };
}

export async function listProducts(db, account) {
  const filter = !account ? "p.status = 'active' AND (p.owner_id IS NULL OR a.active)"
    : account.role === 'seller' ? "p.status <> 'archived' AND p.owner_id = ?" : "p.status <> 'archived'";
  const args = account?.role === 'seller' ? [account.id] : [];
  const [rows] = await db.execute(`SELECT p.*, a.name AS seller_name FROM products p LEFT JOIN accounts a ON a.id = p.owner_id
    WHERE ${filter} ORDER BY p.created_at DESC, p.id`, args);
  return rows.map((row) => presentProduct(row, Boolean(account)));
}

export async function lockProducts(tx, ids) {
  const rows = new Map();
  for (const id of [...new Set(ids)].sort()) {
    const [[row]] = await tx.execute('SELECT * FROM products WHERE id = ? FOR UPDATE', [id]);
    if (row) rows.set(id, { ...row, detail: json(row.detail), variants: json(row.variants) });
  }
  return rows;
}

export async function saveStock(tx, products) {
  for (const row of products.values()) {
    await tx.execute('UPDATE products SET variants = ?, version = version + 1 WHERE id = ?', [JSON.stringify(row.variants), row.id]);
  }
}

export function registerProducts(router, db) {
  router.get('/products', async (req, res) => res.json(await listProducts(db, req.account)));

  router.post('/images', async (req, res) => {
    const value = req.body?.image;
    requireValue(typeof value === 'string' && value.length <= 700_000 && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(value), 'Upload a JPEG photo up to 500 KB.');
    const bytes = Buffer.from(value.split(',')[1], 'base64');
    requireValue(bytes.length <= 512_000 && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217, 'Upload a valid JPEG photo up to 500 KB.');
    const id = sha256(bytes);
    await db.execute('INSERT INTO product_images (id, bytes) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id', [id, bytes]);
    res.status(201).json({ url: `/api/images/${id}.jpg` });
  });

  router.post('/products', async (req, res) => {
    const id = randomUUID();
    const row = await saveProduct(db, req.account, id, req.body, true);
    res.status(201).json(row);
  });

  router.patch('/products/:id', async (req, res) => {
    res.json(await saveProduct(db, req.account, req.params.id, req.body));
  });

  router.delete('/products/:id', async (req, res) => {
    await transaction(db, async (tx) => {
      const row = (await lockProducts(tx, [req.params.id])).get(req.params.id);
      requireValue(row && row.status !== 'archived' && (req.account.role === 'admin' || row.owner_id === req.account.id), 'Product not found.', 404);
      await tx.execute("UPDATE products SET status = 'archived', version = version + 1 WHERE id = ?", [row.id]);
    });
    res.sendStatus(204);
  });
}

async function saveProduct(db, account, id, input, create = false) {
  requireValue(input && typeof input === 'object' && !Array.isArray(input), 'Enter valid product details.');
  return transaction(db, async (tx) => {
    const row = create ? null : (await lockProducts(tx, [id])).get(id);
    requireValue(create || (row && row.status !== 'archived' && (account.role === 'admin' || row.owner_id === account.id)), 'Product not found.', 404);
    if (!create) requireValue(input.version === row.version, 'This product changed. Reopen it to load the latest stock.', 409);
    const status = input.status ?? row?.status ?? 'hidden';
    requireValue(['active', 'hidden'].includes(status), 'Choose a product visibility.');
    const owner = account.role === 'seller' ? account.id : input.ownerId === undefined ? (row?.owner_id || null) : input.ownerId || null;
    if (owner) {
      const [[seller]] = await tx.execute("SELECT id FROM accounts WHERE id = ? AND role = 'seller'", [owner]);
      requireValue(seller, 'Producer group not found.', 404);
    }
    const data = create || input.variants ? normalizeProduct(input, row?.variants) : row;
    const slug = row?.slug || `${slugify(data.detail.name) || 'product'}-${id.slice(0, 8)}`;
    const values = [owner, status, JSON.stringify(data.detail), JSON.stringify(data.variants)];
    if (create) await tx.execute('INSERT INTO products (id, slug, owner_id, status, detail, variants) VALUES (?, ?, ?, ?, ?, ?)', [id, slug, ...values]);
    else await tx.execute('UPDATE products SET owner_id = ?, status = ?, detail = ?, variants = ?, version = version + 1 WHERE id = ?', [...values, id]);
    const [[saved]] = await tx.execute('SELECT p.*, a.name AS seller_name FROM products p LEFT JOIN accounts a ON a.id = p.owner_id WHERE p.id = ?', [id]);
    return presentProduct(saved, true);
  });
}
