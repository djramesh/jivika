/**
 * Products are managed in a Google Sheet (no database / backend).
 *
 * Setup: in the Google Sheet, File → Share → Publish to web → choose the
 * "Products" tab and "Comma-separated values (.csv)" → Publish, then paste the
 * link below. While this is empty, the site uses the built-in list in catalog.js.
 */
export const PRODUCTS_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTYE7POoK6PneB7Px_KnlnBhDnl9y0nZHebhLvZGeweWRccbwiZI_aaSbOl7aiIzPKWPAYs8lOf7Lll/pub?output=csv";

/* Sheet columns (header names are matched ignoring case, spaces and order):
 *   ID | Show | Name | Scientific Name | Category | Origin | Badge | In Stock |
 *   Images | Short Description | Description | Highlights | Specs | Pack Sizes
 * Multi-value cells (Images, Highlights, Specs, Pack Sizes) take one entry per
 * line (Alt+Enter inside the cell).
 */

const CATEGORY_TO_CLUSTER = {
  spices: "spice",
  spice: "spice",
  tea: "tea",
  citrus: "citrus",
  "bamboo & craft": "bamboo",
  bamboo: "bamboo",
  "agri-inputs": "bamboo",
};

/** Minimal RFC 4180 CSV parser: quoted fields, escaped quotes, newlines inside cells. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // strip byte-order mark

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const normalizeHeader = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

const lines = (value) =>
  (value || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

const isNo = (value) => /^(no|n|false|0|hide|hidden)$/i.test((value || "").trim());

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Turns a Google Drive share link, a bare file name or a full URL into an <img> src. */
export function toImageUrl(raw) {
  const value = raw.trim();
  const driveId =
    value.match(/drive\.google\.com\/file\/d\/([\w-]+)/)?.[1] ||
    value.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([\w-]+)/)?.[1];
  if (driveId) return `https://lh3.googleusercontent.com/d/${driveId}=w1600`;
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
  return `/${value}`; // a file already in the site's public/ folder
}

function rowToProduct(get, index) {
  const name = get("name").trim();
  if (!name) return null;

  const rawId = get("id").trim();
  const id = rawId === "" ? slugify(name) : /^\d+$/.test(rawId) ? Number(rawId) : rawId;
  const category = get("category").trim() || "Other";
  const images = get("images")
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(toImageUrl);
  const slug = slugify(name) || `product-${index + 1}`;

  const variants = lines(get("packsizes")).map((entry, i) => {
    const [label, sku = ""] = entry.split("|").map((s) => s.trim());
    return { id: `${slug}-${i + 1}`, label, sku, price: 0, mrp: 0 };
  });

  const specs = lines(get("specs")).map((entry) => {
    const colon = entry.indexOf(":");
    return colon === -1
      ? { label: entry, value: "" }
      : { label: entry.slice(0, colon).trim(), value: entry.slice(colon + 1).trim() };
  });

  return {
    id,
    slug,
    name,
    scientificName: get("scientificname").trim(),
    category,
    clusterId: CATEGORY_TO_CLUSTER[category.toLowerCase()] || "",
    origin: get("origin").trim(),
    badge: get("badge").trim(),
    inStock: !isNo(get("instock")),
    hidden: isNo(get("show")),
    img: images[0] || "",
    productImages: images,
    shortDescription: get("shortdescription").trim(),
    description: get("description").trim() || get("shortdescription").trim(),
    highlights: lines(get("highlights")),
    specs,
    variants: variants.length > 0 ? variants : [{ id: `${slug}-1`, label: "Standard Pack", sku: "", price: 0, mrp: 0 }],
  };
}

/** Converts the sheet's CSV text into the product objects the pages use. */
export function csvToProducts(csvText) {
  const [headerRow, ...dataRows] = parseCsv(csvText);
  if (!headerRow) throw new Error("Product sheet is empty");

  const columns = headerRow.map(normalizeHeader);
  if (!columns.includes("name")) throw new Error('Product sheet has no "Name" column');

  const seenIds = new Set();
  const products = [];
  dataRows.forEach((cells, index) => {
    const get = (key) => {
      const col = columns.indexOf(key);
      return col === -1 ? "" : cells[col] ?? "";
    };
    const product = rowToProduct(get, index);
    if (!product) return;

    let uniqueId = product.id;
    for (let n = 2; seenIds.has(String(uniqueId)); n++) uniqueId = `${product.id}-${n}`;
    seenIds.add(String(uniqueId));
    product.id = uniqueId;

    if (!product.hidden) products.push(product);
  });
  return products;
}

/** Accepts a "Publish to web" link in web-page form (/pubhtml) and turns it into the CSV form. */
export function toCsvUrl(url) {
  if (!/\/pubhtml(\?|#|$)/.test(url)) return url;
  const parsed = new URL(url.replace(/\/pubhtml/, "/pub"));
  parsed.searchParams.set("output", "csv");
  return parsed.toString();
}

export async function fetchSheetProducts(url = PRODUCTS_SHEET_CSV_URL) {
  const response = await fetch(toCsvUrl(url), { cache: "no-store" });
  if (!response.ok) throw new Error(`Product sheet request failed (${response.status})`);
  return csvToProducts(await response.text());
}
