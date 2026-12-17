import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useProducts } from '../context/ProductsContext';
import { api, currency } from '../data/api';
import SmartImage from './SmartImage';
import '../styles/cartDrawer.css';

const CHECKOUT_KEY = 'jeevika_checkout_attempt';
const FIELDS = [
  ['name', 'Recipient name', 'text', 'name', 120],
  ['phone', 'Mobile number', 'tel', 'tel', 25],
  ['email', 'Email', 'email', 'email', 254],
  ['address', 'Delivery address', 'text', 'street-address', 500],
  ['city', 'City', 'text', 'address-level2', 100],
  ['state', 'State', 'text', 'address-level1', 100],
  ['pin', 'PIN code', 'text', 'postal-code', 6],
  ['notes', 'Delivery notes (optional)', 'text', 'off', 500],
];

const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

async function checkoutToken(payload) {
  const fingerprint = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)))));
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  try {
    const previous = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY));
    if (previous?.fingerprint === fingerprint) return previous.token;
    sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify({ fingerprint, token }));
  } catch {
    // Checkout still works in browsers that block session storage.
  }
  return token;
}

export default function CartDrawer() {
  const { cartItems, isCartOpen, closeCart, updateQuantity, removeFromCart, removeOrderedItems, cartCount } = useCart();
  const { refresh, loading } = useProducts();
  const navigate = useNavigate();
  const [checkout, setCheckout] = useState(false);
  const [settings, setSettings] = useState(null);
  const [configError, setConfigError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [seller, setSeller] = useState('');

  useEffect(() => {
    if (!isCartOpen) return;
    const controller = new AbortController();
    setConfigError('');
    api('/checkout', { signal: controller.signal }).then(setSettings).catch((error) => {
      if (!controller.signal.aborted) setConfigError(error.message);
    });
    void refresh();
    return () => controller.abort();
  }, [isCartOpen, refresh]);

  if (!isCartOpen) return null;

  const sellers = new Map(cartItems.filter((item) => item.available).map((item) => [item.ownerId || 'central', item.sellerName]));
  const selectedSeller = sellers.has(seller) ? seller : sellers.keys().next().value;
  const items = cartItems.filter((item) => item.available && (item.ownerId || 'central') === selectedSeller);
  const subtotal = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
  const shipping = !items.length || !settings || subtotal >= settings.freeShippingAt ? 0 : settings.shipping;
  const total = Math.round((subtotal + shipping) * 100) / 100;
  const canPay = Boolean(settings?.cod || settings?.online);

  function handleClose() {
    if (busy) return;
    setCheckout(false);
    setError('');
    closeCart();
  }

  async function submit(event) {
    event.preventDefault();
    if (!items.length || busy) return;
    const form = new FormData(event.currentTarget);
    const body = {
      customer: Object.fromEntries(FIELDS.map(([key]) => [key, form.get(key)])),
      payment: form.get('payment'), expectedTotal: total,
      items: items.map(({ liveProductId, liveVariantId, quantity }) => ({ productId: liveProductId, variantId: liveVariantId, quantity })),
    };
    setBusy(true);
    setError('');
    try {
      const token = await checkoutToken(body);
      const { order } = await api('/orders', { method: 'POST', body, token });
      removeOrderedItems(items);
      setCheckout(false);
      closeCart();
      navigate(`/order/${order.id}#${token}`);
    } catch (error) {
      setError(error.message);
      if (error.status === 409) void refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="jv-drawer-backdrop" onClick={handleClose} role="dialog" aria-modal="true" aria-label="Shopping bag">
      <aside className="jv-drawer" onClick={(event) => event.stopPropagation()}>
        <div className="jv-drawer__header">
          <h2 className="jv-drawer__title">{checkout ? 'Delivery and payment' : `Your harvest bag (${cartCount})`}</h2>
          <button type="button" className="jv-drawer__close" onClick={handleClose} disabled={busy} aria-label="Close shopping bag"><i className="bi bi-x-lg" /></button>
        </div>
        <div className="jv-drawer__body">
          {!checkout && !cartItems.length && (
            <div className="text-center py-5">
              <h3 className="h5">Your bag is empty</h3>
              <Link to="/product" className="jv-btn jv-btn-primary mt-3" onClick={handleClose}>Browse Marketplace</Link>
            </div>
          )}
          {!checkout && cartItems.map((item) => (
            <div key={`${item.productId}-${item.variantId}`} className="jv-cart-item">
              <SmartImage src={item.image} alt={item.name} className="jv-cart-item__img" />
              <div className="jv-cart-item__info">
                <div className="d-flex justify-content-between gap-2">
                  <strong>{item.name}</strong>
                  <button type="button" className="btn btn-link p-0 text-muted" aria-label={`Remove ${item.name}`} onClick={() => removeFromCart(item.productId, item.variantId)}><i className="bi bi-trash3" /></button>
                </div>
                <div className="jv-cart-item__variant">{item.variantLabel}{item.sellerName && ` · ${item.sellerName}`}</div>
                {!item.available && !loading && <p className="small text-danger mb-1">{item.stock ? `Only ${item.stock} available` : 'Currently unavailable'}</p>}
                <div className="d-flex justify-content-between align-items-center">
                  <div className="jv-qty-stepper">
                    <button type="button" onClick={() => updateQuantity(item.productId, item.variantId, -1)} aria-label={`Decrease ${item.name} quantity`}>−</button>
                    <span>{item.quantity}</span>
                    <button type="button" disabled={item.quantity >= (item.stock || 0) || item.quantity >= 1000} onClick={() => updateQuantity(item.productId, item.variantId, 1)} aria-label={`Increase ${item.name} quantity`}>+</button>
                  </div>
                  {item.available && <strong>{currency.format(item.price * item.quantity)}</strong>}
                </div>
              </div>
            </div>
          ))}
          {!checkout && sellers.size > 1 && (
            <div className="jv-checkout-field mt-3">
              <label htmlFor="checkout-seller">Producer group for this order</label>
              <select id="checkout-seller" value={selectedSeller} onChange={(event) => setSeller(event.target.value)}>
                {[...sellers].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <p className="small text-muted mt-2">Each producer group ships separately. Items from other groups stay in your bag.</p>
            </div>
          )}
          {checkout && (
            <form id="jv-checkout-form" onSubmit={submit}>
              {FIELDS.map(([key, label, type, autoComplete, maxLength]) => (
                <div key={key} className="jv-checkout-field">
                  <label htmlFor={`checkout-${key}`}>{label}</label>
                  <input id={`checkout-${key}`} name={key} type={type} autoComplete={autoComplete} maxLength={maxLength} required={key !== 'notes'} inputMode={key === 'pin' ? 'numeric' : undefined} />
                </div>
              ))}
              <div className="jv-checkout-field">
                <label htmlFor="checkout-payment">Payment method</label>
                <select id="checkout-payment" name="payment" required>
                  {settings?.online && <option value="online">Online via Razorpay</option>}
                  {settings?.cod && <option value="cod">Cash on delivery</option>}
                </select>
              </div>
              {error && <p role="alert" className="text-danger small">{error}</p>}
            </form>
          )}
          {!checkout && cartItems.length > 0 && configError && <p className="text-danger small" role="alert">{configError}</p>}
        </div>
        {cartItems.length > 0 && (
          <div className="jv-drawer__footer">
            <div className="d-flex justify-content-between small"><span>Items from {sellers.get(selectedSeller) || 'your bag'}</span><strong>{currency.format(subtotal)}</strong></div>
            {settings && items.length > 0 && <div className="d-flex justify-content-between small"><span>Delivery</span><strong>{shipping ? currency.format(shipping) : 'Free'}</strong></div>}
            <div className="d-flex justify-content-between mb-3"><strong>Total</strong><strong>{currency.format(total)}</strong></div>
            {checkout ? (
              <div className="d-flex gap-2">
                <button type="button" className="jv-btn jv-btn-outline" disabled={busy} onClick={() => { setCheckout(false); setError(''); }}>Back</button>
                <button type="submit" form="jv-checkout-form" className="jv-btn jv-btn-gold flex-grow-1" disabled={busy || !items.length || !canPay}>{busy ? 'Placing order…' : 'Place order'}</button>
              </div>
            ) : <button type="button" className="jv-btn jv-btn-primary w-100" disabled={!items.length || !canPay} onClick={() => setCheckout(true)}>Proceed to checkout</button>}
            {settings && !canPay && <p className="small text-muted mt-2 mb-0">Checkout is temporarily unavailable.</p>}
          </div>
        )}
      </aside>
    </div>
  );
}
