import { currency } from '../data/api';

export const LOW_STOCK_LIMIT = 10;
export const ORDER_STATUSES = ['Awaiting Payment', 'Pending', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Expired'];
export const NEXT_STATUS = { Pending: 'Packed', Packed: 'Shipped', Shipped: 'Delivered' };
export const PRODUCT_CATEGORIES = ['Spices', 'Tea', 'Citrus', 'Bamboo & Craft', 'Agri-Inputs', 'Other'];
export const inr = (value) => currency.format(value || 0);

export function inrShort(value) {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return `₹${Math.round(value)}`;
}

export const formatDate = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const monthKey = (date) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(date));

export function monthLabel(key, withYear = false) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short', ...(withYear && { year: 'numeric' }) });
}

export function lastMonths(count, today = new Date()) {
  const [year, month] = monthKey(today).split('-').map(Number);
  return Array.from({ length: count }, (_, index) => monthKey(new Date(Date.UTC(year, month - count + index, 15))));
}

export const countsAsSale = ({ status, paymentStatus }) => ['Pending', 'Packed', 'Shipped', 'Delivered'].includes(status) && ['Pending', 'Paid'].includes(paymentStatus);

export function monthlyTotals(orders, keys) {
  const totals = Object.fromEntries(keys.map((key) => [key, { gross: 0, collected: 0, pending: 0, orders: 0 }]));
  for (const order of orders) {
    const bucket = totals[monthKey(order.date)];
    if (!bucket || !countsAsSale(order)) continue;
    bucket.orders++;
    bucket.gross += order.total;
    bucket[order.paymentStatus === 'Paid' ? 'collected' : 'pending'] += order.total;
  }
  return keys.map((key) => ({ key, ...totals[key] }));
}
