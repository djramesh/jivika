import { createHash, timingSafeEqual } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function requireValue(condition, message, status = 400) {
  if (!condition) throw new HttpError(status, message);
}

export function cleanText(value, label, max, required = true) {
  const text = typeof value === 'string' ? value.trim() : '';
  requireValue((!required || text.length) && text.length <= max, `Enter a valid ${label} (up to ${max} characters).`);
  return text;
}

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function secureEqual(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string') return false;
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function httpsUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new HttpError(400, `Enter a valid HTTPS ${label}.`); }
  requireValue(url.protocol === 'https:' && !url.username && !url.password, `Enter a valid HTTPS ${label}.`);
  return url.toString();
}
