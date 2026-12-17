import { randomBytes, randomUUID, scrypt as deriveKey } from 'node:crypto';
import { promisify } from 'node:util';
import { transaction } from './db.js';
import { cleanText, requireValue, secureEqual, sha256 } from './validation.js';

const scrypt = promisify(deriveKey);
const SESSION_COOKIE = 'jeevika_session';
const SESSION_MILLISECONDS = 8 * 60 * 60 * 1000;
const DUMMY_PASSWORD = 'deadbeefdeadbeefdeadbeefdeadbeef:' + '0'.repeat(128);

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

function emailAddress(value) {
  const email = cleanText(value, 'email address', 254).toLowerCase();
  requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
  return email;
}

function passwordValue(value) {
  requireValue(typeof value === 'string' && value.length >= 12 && value.length <= 128, 'Use a password between 12 and 128 characters.');
  return value;
}

function sessionToken(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)jeevika_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

const publicAccount = ({ id, name, role, email, active }) => ({ id, name, role, email, active: Boolean(active) });

export async function resetLocalAdminPassword(db) {
  const email = emailAddress(process.env.ADMIN_EMAIL);
  const password = passwordValue(process.env.ADMIN_PASSWORD);
  const digest = await hashPassword(password);
  await transaction(db, async (tx) => {
    const [result] = await tx.execute(
      "UPDATE accounts SET password = ? WHERE id = 'admin' AND role = 'admin' AND active AND email = ?",
      [digest, email]
    );
    requireValue(result.affectedRows === 1, 'ADMIN_EMAIL must match the active local administrator.');
    await tx.execute("DELETE FROM sessions WHERE account_id = 'admin'");
  });
}

export async function bootstrapAdmin(db) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_EMAIL && !ADMIN_PASSWORD) return;
  const email = emailAddress(ADMIN_EMAIL);
  const password = passwordValue(ADMIN_PASSWORD);
  const [existing] = await db.execute('SELECT id FROM accounts WHERE id = ?', ['admin']);
  if (existing.length) return;
  await db.execute('INSERT INTO accounts (id, email, password, name, role) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id',
    ['admin', email, await hashPassword(password), cleanText(ADMIN_NAME || 'Jeevika', 'name', 120), 'admin']);
  const [[admin]] = await db.execute('SELECT id FROM accounts WHERE id = ?', ['admin']);
  if (!admin) throw new Error('ADMIN_EMAIL is already assigned to a seller account.');
}

export function registerAuth(router, db, loginLimiter, production) {
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: production, path: '/api/admin' };

  router.post('/login', loginLimiter, async (req, res) => {
    const email = emailAddress(req.body?.email);
    const password = passwordValue(req.body?.password);
    const [[account]] = await db.execute('SELECT * FROM accounts WHERE email = ?', [email]);
    const digest = account?.password || DUMMY_PASSWORD;
    const valid = secureEqual(await hashPassword(password, digest.split(':')[0]), digest);
    requireValue(valid && account?.active, 'Email or password is incorrect.', 401);
    const token = randomBytes(32).toString('hex');
    const previous = sessionToken(req);
    if (previous) await db.execute('DELETE FROM sessions WHERE token = ?', [sha256(previous)]);
    await db.execute('INSERT INTO sessions (token, account_id, expires_at) VALUES (?, ?, ?)',
      [sha256(token), account.id, new Date(Date.now() + SESSION_MILLISECONDS)]);
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_MILLISECONDS }).json(publicAccount(account));
  });

  router.post('/logout', async (req, res) => {
    const token = sessionToken(req);
    if (token) await db.execute('DELETE FROM sessions WHERE token = ?', [sha256(token)]);
    res.clearCookie(SESSION_COOKIE, cookieOptions).sendStatus(204);
  });

  router.use(async (req, _res, next) => {
    const token = sessionToken(req);
    requireValue(token, 'Please sign in.', 401);
    const [[account]] = await db.execute(`SELECT a.id, a.email, a.name, a.role, a.active FROM sessions s
      JOIN accounts a ON a.id = s.account_id WHERE s.token = ? AND s.expires_at > UTC_TIMESTAMP() AND a.active`, [sha256(token)]);
    requireValue(account, 'Please sign in.', 401);
    req.account = publicAccount(account);
    next();
  });

  router.get('/session', (req, res) => res.json(req.account));

  router.get('/sellers', async (req, res) => {
    requireValue(req.account.role === 'admin', 'Access denied.', 403);
    const [rows] = await db.execute("SELECT id, email, name, role, active FROM accounts WHERE role = 'seller' ORDER BY name");
    res.json(rows.map(publicAccount));
  });

  router.post('/sellers', async (req, res) => {
    requireValue(req.account.role === 'admin', 'Access denied.', 403);
    const account = { id: randomUUID(), email: emailAddress(req.body.email), name: cleanText(req.body.name, 'producer group name', 120), role: 'seller', active: true };
    await db.execute('INSERT INTO accounts (id, email, password, name, role) VALUES (?, ?, ?, ?, ?)',
      [account.id, account.email, await hashPassword(passwordValue(req.body.password)), account.name, account.role]);
    res.status(201).json(account);
  });

  router.patch('/sellers/:id', async (req, res) => {
    requireValue(req.account.role === 'admin', 'Access denied.', 403);
    const pwd = req.body.password ? await hashPassword(passwordValue(req.body.password)) : null;
    const account = await transaction(db, async (tx) => {
      const [[seller]] = await tx.execute("SELECT * FROM accounts WHERE id = ? AND role = 'seller' FOR UPDATE", [req.params.id]);
      requireValue(seller, 'Seller not found.', 404);
      const active = typeof req.body.active === 'boolean' ? req.body.active : Boolean(seller.active);
      await tx.execute('UPDATE accounts SET active = ?, password = ? WHERE id = ?', [active, pwd || seller.password, seller.id]);
      if (!active || pwd) await tx.execute('DELETE FROM sessions WHERE account_id = ?', [seller.id]);
      return publicAccount({ ...seller, active });
    });
    res.json(account);
  });
}
