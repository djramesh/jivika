/**
 * Sample data for the Seller Hub demo. Everything here is generated in the
 * browser; nothing is sent anywhere. Replace with API calls when the real
 * e-commerce backend exists.
 */
import { PRODUCTS as CATALOG } from "../data/catalog";

export const PLATFORM_FEE_RATE = 0.05;
export const LOW_STOCK_LIMIT = 10;

export const ORDER_STATUSES = ["Pending", "Packed", "Shipped", "Delivered", "Cancelled"];
export const NEXT_STATUS = { Pending: "Packed", Packed: "Shipped", Shipped: "Delivered" };

export const PRODUCT_CATEGORIES = ["Spices", "Tea", "Citrus", "Bamboo & Craft", "Agri-Inputs", "Other"];

export const DEMO_SELLER = {
  name: "Rina Gogoi",
  group: "Guijan Spice Producer Group",
  village: "Guijan, Tinsukia",
};

// ---------- formatting ----------
const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export const inr = (n) => inrFormatter.format(Math.round(n || 0));

/** Short rupee label for chart axes: ₹950, ₹12K, ₹1.2L */
export function inrShort(n) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1).replace(/\.0$/, "")}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}K`;
  return `₹${Math.round(n)}`;
}

export const formatDate = (d) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const monthKey = (d) => {
  const date = new Date(d);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

export const monthLabel = (key, withYear = false) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
};

/** The last `count` month keys, oldest first, ending with the current month. */
export function lastMonths(count, today = new Date()) {
  const keys = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(monthKey(new Date(today.getFullYear(), today.getMonth() - i, 1)));
  }
  return keys;
}

// ---------- seeded random (same sample data on every visit) ----------
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pickWeighted = (rand, items, weights) => {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
};

// ---------- seed products ----------
const SEED_STOCK = [46, 32, 8, 120, 5, 64, 88, 210, 0, 36];

export function seedProducts() {
  return CATALOG.map((p, i) => {
    const v = p.variants[0];
    return {
      id: `p-${p.id}`,
      name: p.name,
      category: p.category,
      unit: v.label,
      price: v.price,
      mrp: v.mrp,
      stock: SEED_STOCK[i % SEED_STOCK.length],
      status: "active",
      description: p.shortDescription,
      images: (p.productImages?.length ? p.productImages : [p.img]).slice(0, 4),
      createdAt: new Date(2026, 0, 10 + i).toISOString(),
    };
  });
}

// ---------- seed orders ----------
const CUSTOMERS = [
  ["Ananya Sharma", "Guwahati, Assam"],
  ["Rahul Bora", "Dibrugarh, Assam"],
  ["Priya Nair", "Bengaluru, Karnataka"],
  ["Amit Kalita", "Jorhat, Assam"],
  ["Sneha Das", "Kolkata, West Bengal"],
  ["Vikram Singh", "New Delhi, Delhi"],
  ["Meera Iyer", "Chennai, Tamil Nadu"],
  ["Bikash Saikia", "Tinsukia, Assam"],
  ["Farhan Ahmed", "Mumbai, Maharashtra"],
  ["Kavita Rao", "Hyderabad, Telangana"],
  ["Pranjal Gogoi", "Sivasagar, Assam"],
  ["Neha Agarwal", "Pune, Maharashtra"],
  ["Rohit Baruah", "Tezpur, Assam"],
  ["Ishita Sen", "Shillong, Meghalaya"],
  ["Arjun Mehta", "Ahmedabad, Gujarat"],
  ["Dipika Hazarika", "Nagaon, Assam"],
  ["Sanjay Verma", "Lucknow, Uttar Pradesh"],
  ["Ritu Phukan", "Golaghat, Assam"],
  ["Green Leaf Organics", "Guwahati, Assam"],
  ["Spice Route Traders", "Kochi, Kerala"],
];

const PAYMENT_METHODS = ["UPI", "Cash on Delivery", "Card"];

function statusForAge(ageDays, rand) {
  if (rand() < 0.05 && ageDays > 1) return "Cancelled";
  if (ageDays <= 1) return rand() < 0.75 ? "Pending" : "Packed";
  if (ageDays <= 3) return pickWeighted(rand, ["Pending", "Packed", "Shipped"], [1, 3, 4]);
  if (ageDays <= 8) return pickWeighted(rand, ["Shipped", "Delivered"], [3, 2]);
  return "Delivered";
}

export function paymentStatusFor(order) {
  if (order.status === "Cancelled") return order.paymentMethod === "Cash on Delivery" ? "Not charged" : "Refunded";
  if (order.paymentMethod === "Cash on Delivery") return order.status === "Delivered" ? "Paid" : "Pending";
  return "Paid";
}

/** About a year of sample orders, ending today. */
export function generateOrders(today = new Date()) {
  const rand = mulberry32(20261209);
  const orders = [];
  let seq = 10230;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  for (let age = 364; age >= 0; age--) {
    const day = new Date(start);
    day.setDate(start.getDate() - age);
    const month = day.getMonth();
    // Gentle growth over the year plus a festive-season bump (Oct–Dec) and harvest bump (Feb–Mar).
    const growth = 0.7 + (0.6 * (364 - age)) / 364;
    const season = [9, 10, 11].includes(month) ? 1.35 : [1, 2].includes(month) ? 1.15 : 1;
    const expected = 1.6 * growth * season;
    const count = Math.floor(expected + rand() * 1.6 - 0.4);

    for (let n = 0; n < count; n++) {
      const customer = CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)];
      const isWholesale = customer[0].includes("Organics") || customer[0].includes("Traders");
      const lineCount = isWholesale ? 1 : pickWeighted(rand, [1, 2, 3], [5, 3, 1]);
      const items = [];
      for (let l = 0; l < lineCount; l++) {
        const p = CATALOG[Math.floor(rand() * CATALOG.length)];
        if (items.some((it) => it.productId === `p-${p.id}`)) continue;
        const v = isWholesale ? p.variants[2] : p.variants[rand() < 0.7 ? 0 : 1];
        const qty = isWholesale ? 1 : pickWeighted(rand, [1, 2, 3], [6, 3, 1]);
        items.push({ productId: `p-${p.id}`, name: p.name, category: p.category, unit: v.label, price: v.price, qty });
      }
      const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
      const shipping = subtotal >= 999 ? 0 : 60;
      const date = new Date(day);
      date.setHours(8 + Math.floor(rand() * 13), Math.floor(rand() * 60));
      if (date > today) date.setTime(today.getTime() - Math.floor(rand() * 3600000)); // no orders from the future

      const order = {
        id: `JV-${seq++}`,
        date: date.toISOString(),
        customer: customer[0],
        city: customer[1],
        phone: `+91 9${String(Math.floor(rand() * 1e9)).padStart(9, "0").slice(0, 4)}X XXXXX`,
        items,
        subtotal,
        shipping,
        total: subtotal + shipping,
        paymentMethod: pickWeighted(rand, PAYMENT_METHODS, [55, 30, 15]),
        status: statusForAge(age, rand),
      };
      order.paymentStatus = paymentStatusFor(order);
      orders.push(order);
    }
  }
  return orders.reverse(); // newest first
}

// ---------- derived numbers ----------
export const countsAsSale = (o) => o.status !== "Cancelled";

export function monthlyTotals(orders, keys) {
  const map = Object.fromEntries(keys.map((k) => [k, { gross: 0, collected: 0, pending: 0, orders: 0 }]));
  for (const o of orders) {
    if (!countsAsSale(o)) continue;
    const bucket = map[monthKey(o.date)];
    if (!bucket) continue;
    bucket.gross += o.total;
    bucket.orders += 1;
    if (o.paymentStatus === "Paid") bucket.collected += o.total;
    else bucket.pending += o.total;
  }
  return keys.map((key) => ({ key, ...map[key] }));
}
