import { readFile } from 'node:fs/promises';
import { PRODUCTS_SHEET_CSV_URL, csvToProducts, toCsvUrl } from '../src/data/productSheet.js';
import { lockProducts, normalizeProduct, slugify } from './products.js';
import { transaction } from './db.js';
import { requireValue, sha256 } from './validation.js';

export async function readCatalog(source) {
  let csv;
  if (source === '--sheet' || source?.startsWith('https://')) {
    const response = await fetch(toCsvUrl(source === '--sheet' ? PRODUCTS_SHEET_CSV_URL : source), { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Catalog sheet returned HTTP ${response.status}.`);
    csv = await response.text();
  } else {
    csv = await readFile(source || new URL('../docs/products-sheet.csv', import.meta.url), 'utf8');
  }
  const ids = new Set();
  return csvToProducts(csv, { includeHidden: true }).map((product) => {
    const id = String(product.id).toLowerCase();
    requireValue(/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id), `Invalid catalog ID for ${product.name}.`);
    requireValue(!ids.has(id), `Duplicate catalog ID for ${product.name}.`);
    ids.add(id);
    const seen = new Set();
    const variants = product.variants.map((variant) => {
      const variantId = `s-${sha256((variant.sku || variant.label).toLowerCase()).slice(0, 20)}`;
      requireValue(!seen.has(variantId), `Duplicate pack SKU or label for ${product.name}.`);
      seen.add(variantId);
      return { ...variant, id: variantId, stock: product.inStock ? (variant.stock ?? 0) : 0 };
    });
    const { detail, variants: checked } = normalizeProduct({ ...product, variants, images: product.productImages }, variants);
    const slug = slugify(product.slug) || 'product';
    return { id, slug: `${slug}-${id}`.slice(0, 100), status: product.hidden ? 'hidden' : 'active', detail, variants: checked };
  });
}

export async function importCatalog(db, rows, { refresh = false, onlyEmpty = false } = {}) {
  return transaction(db, async (tx) => {
    const [[{ count }]] = await tx.query('SELECT COUNT(*) AS count FROM products');
    if (onlyEmpty && Number(count) > 0) return { added: 0, refreshed: 0 };
    const existing = await lockProducts(tx, rows.map(({ id }) => id));
    let added = 0;
    let refreshed = 0;
    for (const row of rows) {
      const current = existing.get(row.id);
      if (!current) {
        await tx.execute('INSERT INTO products (id, slug, status, detail, variants) VALUES (?, ?, ?, ?, ?)',
          [row.id, row.slug, row.status, JSON.stringify(row.detail), JSON.stringify(row.variants)]);
        added++;
      } else if (refresh && current.status !== 'archived') {
        const map = new Map(current.variants.map((variant) => [variant.id, variant]));
        for (const variant of row.variants) {
          const previous = map.get(variant.id);
          map.set(variant.id, previous ? { ...previous, label: variant.label } : variant);
        }
        await tx.execute('UPDATE products SET detail = ?, variants = ?, version = version + 1 WHERE id = ?',
          [JSON.stringify(row.detail), JSON.stringify([...map.values()]), row.id]);
        refreshed++;
      }
    }
    return { added, refreshed };
  }, 'jeevika-catalog');
}
