import mysql from 'mysql2/promise';

export function createDatabase() {
  const url = new URL(process.env.DATABASE_URL || process.env.MYSQL_URL || 'mysql://root@localhost:3306/jeevika');
  // Railway encrypts service-to-service traffic on its private network.
  const railwayPrivate = Boolean(process.env.RAILWAY_ENVIRONMENT_ID) &&
    url.hostname.endsWith('.railway.internal');
  const db = mysql.createPool({
    host: url.hostname,
    allowPublicKeyRetrieval: railwayPrivate,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    charset: 'utf8mb4',
    timezone: 'Z',
    connectionLimit: 10,
  });
  db.on('connection', (connection) => connection.query("SET time_zone = '+00:00'", (error) => {
    if (error) connection.destroy();
  }));
  return db;
}

export async function migrate(db) {
  const tables = [
    `CREATE TABLE IF NOT EXISTS accounts (
      id VARCHAR(40) PRIMARY KEY, email VARCHAR(254) UNIQUE NOT NULL, password VARCHAR(200) NOT NULL,
      name VARCHAR(120) NOT NULL, role VARCHAR(10) NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token CHAR(64) PRIMARY KEY, account_id VARCHAR(40) NOT NULL, expires_at DATETIME NOT NULL,
      INDEX (expires_at), FOREIGN KEY (account_id) REFERENCES accounts(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS products (
      id VARCHAR(80) PRIMARY KEY, slug VARCHAR(100) UNIQUE NOT NULL, owner_id VARCHAR(40),
      status VARCHAR(10) NOT NULL, detail JSON NOT NULL, variants JSON NOT NULL,
      version INT UNSIGNED NOT NULL DEFAULT 1, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      INDEX (owner_id, status), FOREIGN KEY (owner_id) REFERENCES accounts(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS product_images (
      id CHAR(64) PRIMARY KEY, bytes MEDIUMBLOB NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS orders (
      id VARCHAR(24) PRIMARY KEY, token_hash CHAR(64) UNIQUE NOT NULL, request_hash CHAR(64) NOT NULL,
      owner_id VARCHAR(40), status VARCHAR(20) NOT NULL, payment_method VARCHAR(12) NOT NULL,
      payment_status VARCHAR(20) NOT NULL, gateway_order VARCHAR(64) UNIQUE, gateway_payment VARCHAR(64) UNIQUE,
      customer JSON NOT NULL, items JSON NOT NULL, subtotal INT UNSIGNED NOT NULL, shipping INT UNSIGNED NOT NULL,
      tracking JSON, expires_at DATETIME(3), created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      INDEX (owner_id, created_at), INDEX (status, expires_at), FOREIGN KEY (owner_id) REFERENCES accounts(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ];
  for (const statement of tables) await db.query(statement);
}

export async function transaction(db, run, lockName) {
  const connection = await db.getConnection();
  let acquired = false;
  try {
    if (lockName) {
      const [[lock]] = await connection.execute("SELECT GET_LOCK(CONCAT(DATABASE(), ':' , ?), 15) AS acquired", [lockName]);
      if (!lock.acquired) throw new Error('Could not acquire the database lock.');
      acquired = true;
    }
    await connection.beginTransaction();
    const result = await run(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    try {
      if (acquired) await connection.execute("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':', ?))", [lockName]);
      connection.release();
    } catch (error) {
      connection.destroy();
      console.error('Could not release database connection:', error.code || error.name);
    }
  }
}

export const json = (value) => typeof value === 'string' ? JSON.parse(value) : value;
