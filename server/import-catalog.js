import { createDatabase, migrate } from './db.js';
import { importCatalog, readCatalog } from './catalog-import.js';

const args = process.argv.slice(2);
const source = args.find((arg) => !arg.startsWith('--') || arg === '--sheet');
const rows = await readCatalog(source);
console.log(`${rows.length} products, ${rows.reduce((sum, row) => sum + row.variants.length, 0)} pack sizes, ${rows.flatMap((row) => row.variants).filter(({ stock, price }) => stock > 0 && price > 0).length} purchasable packs in the source.`);
if (!args.includes('--check')) {
  const db = createDatabase();
  try {
    await migrate(db);
    const result = await importCatalog(db, rows, { refresh: args.includes('--refresh-content') });
    console.log(`${result.added} added, ${result.refreshed} refreshed.`);
  } finally {
    await db.end();
  }
}
