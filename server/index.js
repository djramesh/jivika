import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bootstrapAdmin, registerAuth } from './auth.js';
import { importCatalog, readCatalog } from './catalog-import.js';
import { createDatabase, migrate } from './db.js';
import { checkoutConfig, expireOrders, registerCheckout, registerOrderAdmin, registerWebhook } from './orders.js';
import { listProducts, registerProducts } from './products.js';
import { requireValue } from './validation.js';

const production = process.env.NODE_ENV === 'production';
const db = createDatabase();
const config = checkoutConfig();
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const indexFile = fileURLToPath(new URL('../dist/index.html', import.meta.url));
if (production && !existsSync(indexFile)) throw new Error('Build the storefront before starting the production service.');
await migrate(db);
await bootstrapAdmin(db);
if (process.env.CATALOG_BOOTSTRAP !== 'false') await importCatalog(db, await readCatalog(), { onlyEmpty: true });

const app = express();
if (process.env.RAILWAY_ENVIRONMENT_ID || process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 1));
app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  contentSecurityPolicy: production ? {
    directives: {
      scriptSrc: ["'self'", 'https://checkout.razorpay.com', 'https://cdn.razorpay.com'],
      scriptSrcAttr: ["'none'"],
      connectSrc: ["'self'", 'https://*.razorpay.com'],
      frameSrc: ["'self'", 'https://*.razorpay.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
    },
  } : false,
}));

registerWebhook(app, db, config, express.raw({ type: 'application/json', limit: '256kb' }));
app.use('/api', express.json({ limit: '740kb' }));
const throttle = (limit, windowMs) => rateLimit({ limit, windowMs, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests. Try again shortly.' } });
const api = express.Router();
app.use('/api', api);
api.get('/health', async (_req, res) => { await db.query('SELECT 1'); res.json({ status: 'ok' }); });
api.get('/products', async (_req, res) => { res.set('Cache-Control', 'no-store').json(await listProducts(db)); });
api.get('/images/:file', async (req, res) => {
  const id = req.params.file.match(/^([a-f0-9]{64})\.jpg$/)?.[1];
  requireValue(id, 'Image not found.', 404);
  const [[photo]] = await db.execute('SELECT bytes FROM product_images WHERE id = ?', [id]);
  requireValue(photo, 'Image not found.', 404);
  res.type('jpeg').set('Cache-Control', 'public, max-age=31536000, immutable').send(photo.bytes);
});

const noCache = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
api.use('/orders', noCache);
registerCheckout(api, db, config, throttle(30, 10 * 60_000));

const admin = express.Router();
api.use('/admin', noCache, admin);
admin.use((req, _res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) requireValue(req.get('X-Jeevika-Request') === '1', 'Invalid request.', 403);
  next();
});
registerAuth(admin, db, throttle(20, 15 * 60_000), production);
registerProducts(admin, db);
registerOrderAdmin(admin, db);
api.use((_req, res) => res.status(404).json({ error: 'API route not found.' }));

if (existsSync(indexFile)) {
  app.use(express.static(dist, { index: false }));
  app.get('/{*path}', (req, res, next) => {
    if (!req.accepts('html')) return next();
    res.set('Cache-Control', 'no-cache').sendFile(indexFile);
  });
}
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That identifier is already in use.' });
  const status = error.status || 500;
  if (status >= 500) console.error('Request failed:', error.code || error.name, status);
  res.status(status).json({ error: status === 500 ? 'The store could not complete the request.' : error.type === 'entity.parse.failed' ? 'Invalid JSON request.' : error.message });
});

const server = app.listen(Number(process.env.PORT || 4000), '0.0.0.0', () => console.log(`Jeevika listening on ${server.address().port}`));
const cleanup = setInterval(async () => {
  try {
    await expireOrders(db);
    await db.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()');
  } catch (error) {
    console.error('Order/session cleanup failed:', error.code || error.name);
  }
}, 60_000);
cleanup.unref();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(cleanup);
    server.close(() => { void db.end(); });
  });
}
