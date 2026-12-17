import { createHmac, randomBytes } from 'node:crypto';
import { json, transaction } from './db.js';
import { lockProducts, paise, saveStock } from './products.js';
import { cleanText, httpsUrl, HttpError, requireValue, secureEqual, sha256 } from './validation.js';

const HOLD_MINUTES = 20;
const STATUS_NEXT = { Pending: 'Packed', Packed: 'Shipped', Shipped: 'Delivered' };
const PAYMENT_LABELS = { cod: 'Cash on Delivery', online: 'Razorpay' };

export function checkoutConfig(env = process.env) {
  const online = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
  const cod = env.COD_ENABLED === 'true';
  return {
    online, cod,
    shipping: paise(env.SHIPPING_FEE_INR ?? 60, 'shipping fee'),
    freeShippingAt: paise(env.FREE_SHIPPING_MIN_INR ?? 999, 'free shipping minimum'),
    key: env.RAZORPAY_KEY_ID,
    secret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  };
}

function orderToken(req) {
  const value = req.get('X-Order-Token');
  requireValue(typeof value === 'string' && /^[a-f0-9]{64}$/.test(value), 'A valid private order link is required.', 404);
  return sha256(value);
}

function orderInput(input, config) {
  requireValue(input && typeof input === 'object' && !Array.isArray(input), 'Enter valid checkout details.');
  const { customer, items, payment, expectedTotal } = input;
  requireValue(customer && typeof customer === 'object', 'Enter your delivery details.');
  requireValue((payment === 'cod' && config.cod) || (payment === 'online' && config.online), 'Choose an available payment method.');
  requireValue(Array.isArray(items) && items.length > 0 && items.length <= 40, 'Your bag must have between 1 and 40 different items.');
  const seen = new Set();
  const lines = items.map((item) => {
    const { productId, variantId, quantity } = item || {};
    const product = cleanText(productId, 'product reference', 80);
    const variant = cleanText(variantId, 'pack reference', 80);
    requireValue(/^[a-z0-9][a-z0-9_-]{0,79}$/.test(product), 'Invalid product reference.');
    const key = `${product}/${variant}`;
    requireValue(!seen.has(key) && Number.isInteger(quantity) && quantity > 0 && quantity <= 1000, 'Check the quantity for each pack in your bag.');
    seen.add(key);
    return { productId: product, variantId: variant, quantity };
  });
  const email = cleanText(customer.email, 'email address', 254).toLowerCase();
  const phone = cleanText(customer.phone, 'phone number', 25).replace(/[\s()-]/g, '').replace(/^\+91/, '');
  const pin = cleanText(customer.pin, 'PIN code', 6);
  requireValue(/^[1-9]\d{5}$/.test(pin), 'Enter a valid Indian PIN code.');
  requireValue(/^[6-9]\d{9}$/.test(phone), 'Enter a valid Indian mobile number.');
  requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
  return {
    payment, expectedTotal: paise(expectedTotal, 'order total', 10_000_000), lines,
    customer: {
      name: cleanText(customer.name, 'recipient name', 120), phone: `+91${phone}`, email, pin,
      address: cleanText(customer.address, 'delivery address', 500), city: cleanText(customer.city, 'city', 100),
      state: cleanText(customer.state, 'state', 100), notes: cleanText(customer.notes, 'order notes', 500, false),
    },
  };
}

export function presentOrder(row, privateDetails = false) {
  const { name, city, state, pin, ...contact } = json(row.customer);
  const order = {
    id: row.id, date: row.created_at, status: row.status, paymentStatus: row.payment_status,
    paymentMethod: PAYMENT_LABELS[row.payment_method], tracking: json(row.tracking),
    items: json(row.items).map(({ price, ...item }) => ({ ...item, price: price / 100 })),
    subtotal: row.subtotal / 100, shipping: row.shipping / 100, total: (row.subtotal + row.shipping) / 100,
  };
  return privateDetails ? { ...order, ownerId: row.owner_id, sellerName: row.seller_name, customer: name, city: `${city}, ${state} ${pin}`, ...contact, paymentReference: row.gateway_payment } : order;
}

async function placeOrder(db, config, data, tokenHash) {
  const requestHash = sha256(JSON.stringify(data));
  const replay = async () => {
    const [[existing]] = await db.execute('SELECT * FROM orders WHERE token_hash = ?', [tokenHash]);
    if (existing) requireValue(existing.request_hash === requestHash, 'This checkout has already been used for another order.', 409);
    return existing;
  };
  const existing = await replay();
  if (existing) return existing;
  try {
    return await transaction(db, async (tx) => {
      const ids = data.lines.map(({ productId }) => productId);
      const products = await lockProducts(tx, ids);
      const [[repeated]] = await tx.execute('SELECT * FROM orders WHERE token_hash = ?', [tokenHash]);
      if (repeated) {
        requireValue(repeated.request_hash === requestHash, 'This checkout has already been used for another order.', 409);
        return repeated;
      }
      requireValue(ids.every((id) => products.get(id)?.status === 'active'), 'A product in your bag is no longer for sale.', 409);
      const owners = new Set([...products.values()].map(({ owner_id }) => owner_id));
      requireValue(owners.size === 1, 'Check out one producer group at a time.', 409);
      const [owner] = owners;
      if (owner) {
        const [[seller]] = await tx.execute('SELECT active FROM accounts WHERE id = ?', [owner]);
        requireValue(seller?.active, 'This producer group is currently unavailable.', 409);
      }
      const items = data.lines.map(({ productId, variantId, quantity }) => {
        const product = products.get(productId);
        const { name, category } = product.detail;
        const variant = product.variants.find(({ id }) => id === variantId);
        requireValue(variant?.active && variant.price > 0 && variant.stock >= quantity, `Only ${variant?.active ? variant.stock : 0} of the selected ${name} pack can be ordered.`, 409);
        variant.stock -= quantity;
        return { productId, variantId, name, category, unit: variant.label, sku: variant.sku, qty: quantity, price: variant.price };
      });
      const subtotal = items.reduce((sum, item) => sum + item.qty * item.price, 0);
      const shipping = subtotal >= config.freeShippingAt ? 0 : config.shipping;
      requireValue(subtotal + shipping === data.expectedTotal, 'Your order total has changed. Review your bag and try again.', 409);
      await saveStock(tx, products);
      const id = `JV-${randomBytes(8).toString('hex').toUpperCase()}`;
      const online = data.payment === 'online';
      await tx.execute(`INSERT INTO orders (id, token_hash, request_hash, owner_id, status, payment_method, payment_status,
        customer, items, subtotal, shipping, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?)`,
      [id, tokenHash, requestHash, owner, online ? 'Awaiting Payment' : 'Pending', data.payment, JSON.stringify(data.customer), JSON.stringify(items), subtotal, shipping,
        online ? new Date(Date.now() + HOLD_MINUTES * 60_000) : null]);
      const [[saved]] = await tx.execute('SELECT * FROM orders WHERE id = ?', [id]);
      return saved;
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY' || error.code === 'ER_LOCK_DEADLOCK') {
      const repeated = await replay();
      if (repeated) return repeated;
    }
    throw error;
  }
}

async function razorpay(config, path, body) {
  let response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Basic ${Buffer.from(`${config.key}:${config.secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return await response.json();
  } catch (error) {
    console.error('Razorpay transport error:', error.name);
  }
  console.error('Razorpay request failed:', response?.status);
  throw new HttpError(502, 'The payment service is temporarily unavailable. Please try again.');
}

async function startPayment(db, config, id) {
  return transaction(db, async (tx) => {
    const [[row]] = await tx.execute('SELECT * FROM orders WHERE id = ? FOR UPDATE', [id]);
    if (row.status !== 'Awaiting Payment' || row.expires_at <= new Date()) return { order: presentOrder(row) };
    requireValue(config.online, 'Online payment is currently unavailable.', 503);
    const amount = row.subtotal + row.shipping;
    let gatewayOrder = row.gateway_order;
    if (!gatewayOrder) {
      const created = await razorpay(config, 'orders', { amount, currency: 'INR', receipt: id });
      requireValue(/^order_[A-Za-z0-9]+$/.test(created.id) && created.amount === amount && created.currency === 'INR', 'The payment service returned an invalid order.', 502);
      gatewayOrder = created.id;
      await tx.execute('UPDATE orders SET gateway_order = ? WHERE id = ?', [gatewayOrder, id]);
    }
    return { order: presentOrder(row), payment: { key: config.key, order_id: gatewayOrder, amount, currency: 'INR' } };
  });
}

async function restoreStock(tx, row) {
  const items = json(row.items);
  const products = await lockProducts(tx, items.map(({ productId }) => productId));
  for (const { productId, variantId, qty } of items) {
    const variant = products.get(productId)?.variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error('Reserved pack is missing from the catalogue.');
    variant.stock += qty;
  }
  await saveStock(tx, products);
}

async function expireOrder(db, id) {
  return transaction(db, async (tx) => {
    const [[row]] = await tx.execute('SELECT * FROM orders WHERE id = ? FOR UPDATE', [id]);
    if (row?.status !== 'Awaiting Payment' || row.expires_at > new Date()) return row;
    await restoreStock(tx, row);
    await tx.execute("UPDATE orders SET status = 'Expired', payment_status = 'Not charged', expires_at = NULL WHERE id = ?", [id]);
    return { ...row, status: 'Expired', payment_status: 'Not charged' };
  });
}

export async function expireOrders(db) {
  const [orders] = await db.execute("SELECT id FROM orders WHERE status = 'Awaiting Payment' AND expires_at <= UTC_TIMESTAMP(3) LIMIT 100");
  for (const { id } of orders) await expireOrder(db, id);
}

async function capturePayment(db, entity) {
  if (entity.status !== 'captured') return;
  await transaction(db, async (tx) => {
    const [[row]] = await tx.execute('SELECT * FROM orders WHERE gateway_order = ? FOR UPDATE', [entity.order_id]);
    if (!row || row.gateway_payment) return;
    requireValue(entity.amount === row.subtotal + row.shipping && entity.currency === 'INR', 'The payment amount does not match the order.');
    const active = row.status === 'Awaiting Payment';
    await tx.execute('UPDATE orders SET gateway_payment = ?, payment_status = ?, status = ?, expires_at = NULL WHERE id = ?',
      [entity.id, active ? 'Paid' : 'Refund pending', active ? 'Pending' : row.status, row.id]);
  });
}

async function reconcileRefund(db, entity) {
  if (entity.amount_refunded !== entity.amount || entity.currency !== 'INR') return;
  await transaction(db, async (tx) => {
    const [[row]] = await tx.execute('SELECT * FROM orders WHERE gateway_order = ? FOR UPDATE', [entity.order_id]);
    if (!row || row.subtotal + row.shipping !== entity.amount || (row.gateway_payment && row.gateway_payment !== entity.id) || row.payment_status === 'Refunded') return;
    const cancel = ['Awaiting Payment', 'Pending', 'Packed'].includes(row.status);
    if (cancel) await restoreStock(tx, row);
    await tx.execute("UPDATE orders SET gateway_payment = ?, status = ?, payment_status = 'Refunded', expires_at = NULL WHERE id = ?",
      [entity.id, cancel ? 'Cancelled' : row.status, row.id]);
  });
}

export function registerWebhook(app, db, config, rawBody) {
  app.post('/api/payments/razorpay/webhook', rawBody, async (req, res) => {
    requireValue(config.online && Buffer.isBuffer(req.body), 'Webhook unavailable.', 404);
    const expected = createHmac('sha256', config.webhookSecret).update(req.body).digest('hex');
    requireValue(secureEqual(req.get('x-razorpay-signature'), expected), 'Invalid webhook signature.', 400);
    const event = JSON.parse(req.body.toString('utf8'));
    if (event.event === 'payment.captured') await capturePayment(db, event.payload.payment.entity);
    if (event.event === 'refund.processed') {
      const refund = event.payload.refund.entity;
      const payment = event.payload.payment?.entity;
      if (payment?.id === refund.payment_id && payment.captured) await reconcileRefund(db, payment);
      else if (!payment && /^pay_[A-Za-z0-9]+$/.test(refund.payment_id)) {
        const fetched = await razorpay(config, `payments/${refund.payment_id}`);
        if (fetched.captured) await reconcileRefund(db, fetched);
      }
    }
    res.sendStatus(204);
  });
}

export function registerCheckout(api, db, config, throttle) {
  api.get('/checkout', (_req, res) => res.json({ cod: config.cod, online: config.online, shipping: config.shipping / 100, freeShippingAt: config.freeShippingAt / 100 }));

  api.post('/orders', throttle, async (req, res) => {
    const token = orderToken(req);
    const row = await placeOrder(db, config, orderInput(req.body, config), token);
    res.status(201).json({ order: presentOrder(row) });
  });

  async function lookup(req) {
    const [[row]] = await db.execute('SELECT * FROM orders WHERE id = ? AND token_hash = ?', [req.params.id, orderToken(req)]);
    requireValue(row, 'Order not found. Open the private link from checkout.', 404);
    return row.status === 'Awaiting Payment' && row.expires_at <= new Date() ? expireOrder(db, row.id) : row;
  }

  api.get('/orders/:id', async (req, res) => res.json({ order: presentOrder(await lookup(req)) }));
  api.post('/orders/:id/payment', throttle, async (req, res) => res.json(await startPayment(db, config, (await lookup(req)).id)));
  api.post('/orders/:id/verify', throttle, async (req, res) => {
    requireValue(config.online, 'Online payment is currently unavailable.', 503);
    const row = await lookup(req);
    const { razorpay_payment_id: id, razorpay_signature: signature } = req.body || {};
    requireValue(row.gateway_order && /^pay_[A-Za-z0-9]+$/.test(id), 'Invalid payment details.');
    const expected = createHmac('sha256', config.secret).update(`${row.gateway_order}|${id}`).digest('hex');
    requireValue(secureEqual(signature, expected), 'Payment verification failed.');
    const entity = await razorpay(config, `payments/${id}`);
    requireValue(entity.order_id === row.gateway_order && entity.id === id, 'The payment does not match the order.');
    await capturePayment(db, entity);
    res.json({ order: presentOrder(await lookup(req)) });
  });
}

export function registerOrderAdmin(router, db) {
  router.get('/orders', async (req, res) => {
    const seller = req.account.role === 'seller';
    const [rows] = await db.execute(`SELECT o.*, a.name AS seller_name FROM orders o LEFT JOIN accounts a ON a.id = o.owner_id
      ${seller ? 'WHERE o.owner_id = ?' : ''} ORDER BY o.created_at DESC`, seller ? [req.account.id] : []);
    res.json(rows.map((row) => presentOrder(row, true)));
  });

  router.patch('/orders/:id', async (req, res) => {
    const { status, tracking } = req.body || {};
    const updated = await transaction(db, async (tx) => {
      const [[row]] = await tx.execute('SELECT * FROM orders WHERE id = ? FOR UPDATE', [req.params.id]);
      requireValue(row && (req.account.role === 'admin' || row.owner_id === req.account.id), 'Order not found.', 404);
      let paymentStatus = row.payment_status;
      let delivery = json(row.tracking);
      const next = status || row.status;
      if (next !== row.status) {
        if (next === 'Cancelled') {
          requireValue(['Awaiting Payment', 'Pending', 'Packed'].includes(row.status), 'Only orders that have not shipped can be cancelled.', 409);
          await restoreStock(tx, row);
          paymentStatus = row.payment_status === 'Paid' ? 'Refund pending' : 'Not charged';
        } else {
          requireValue(STATUS_NEXT[row.status] === next, 'This order cannot move to the selected status.', 409);
          if (row.payment_method === 'cod' && next === 'Delivered') paymentStatus = 'Paid';
        }
      }
      if (tracking) {
        requireValue(['Shipped', 'Delivered'].includes(next), 'Add tracking when marking the order as shipped.');
        delivery = { courier: cleanText(tracking.courier, 'courier', 120), number: cleanText(tracking.number, 'tracking number', 120), url: tracking.url ? httpsUrl(tracking.url, 'tracking URL') : '' };
      }
      requireValue(next !== 'Shipped' || delivery, 'Enter the courier and tracking number.');
      await tx.execute('UPDATE orders SET status = ?, payment_status = ?, tracking = ?, expires_at = IF(? = ?, expires_at, NULL) WHERE id = ?',
        [next, paymentStatus, delivery ? JSON.stringify(delivery) : null, next, 'Awaiting Payment', row.id]);
      return { ...row, status: next, payment_status: paymentStatus, tracking: delivery };
    });
    res.json(presentOrder(updated, true));
  });
}
