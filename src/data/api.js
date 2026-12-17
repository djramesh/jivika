export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, token, signal } = {}) {
  const headers = { 'X-Jeevika-Request': '1' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['X-Order-Token'] = token;
  const response = await fetch(`/api${path}`, { method, headers, body: JSON.stringify(body), signal, cache: 'no-store' });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new ApiError(data?.error || 'Jeevika could not complete the request. Try again shortly.', response.status);
  return data;
}

export const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
