import { resetLocalAdminPassword } from './auth.js';
import { createDatabase } from './db.js';

const url = new URL(process.env.DATABASE_URL);
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(url.hostname)) {
  throw new Error('This command requires a local development database.');
}

const db = createDatabase();
try {
  await resetLocalAdminPassword(db);
  console.log('Local administrator password updated. Sign in again.');
} finally {
  await db.end();
}
