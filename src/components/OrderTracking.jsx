import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, currency } from '../data/api';

let scriptLoad;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!scriptLoad) {
    scriptLoad = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        scriptLoad = undefined;
        reject(new Error('Could not open Razorpay. Please try again.'));
      };
      document.head.append(script);
    });
  }
  return scriptLoad;
}

export default function OrderTracking() {
  const { id } = useParams();
  const { hash } = useLocation();
  const token = hash.slice(1);
  const path = `/orders/${encodeURIComponent(id)}`;
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api(path, { token, signal: controller.signal }).then(({ order }) => setOrder(order)).catch((error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [path, token]);

  async function refresh() {
    setError('');
    try { setOrder((await api(path, { token })).order); }
    catch (error) { setError(error.message); }
  }

  async function pay() {
    setBusy(true);
    setError('');
    try {
      const { order: current, payment } = await api(`${path}/payment`, { method: 'POST', token });
      setOrder(current);
      if (!payment) { setBusy(false); return; }
      await loadRazorpay();
      const checkout = new window.Razorpay({
        ...payment, name: 'Jeevika', description: `Order ${id}`, theme: { color: '#315b36' },
        modal: { ondismiss: () => { setBusy(false); void refresh(); } },
        handler: async (response) => {
          try {
            const { order } = await api(`${path}/verify`, { method: 'POST', token, body: response });
            setOrder(order);
            if (order.status === 'Awaiting Payment') setError('Payment confirmation is pending. Check the order status before trying again.');
          } catch (error) {
            setError(error.message);
          } finally { setBusy(false); }
        },
      });
      checkout.open();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <section className="jv-section">
      <div className="jv-container" style={{ maxWidth: 720 }}>
        <h1 className="font-display">{order ? `Order ${order.id}` : 'Track your order'}</h1>
        {error && <p className="text-danger" role="alert">{error}</p>}
        {!order && !error && <p role="status">Loading order…</p>}
        {order && (
          <>
            <p><strong>{order.status}</strong> · {order.paymentMethod} · {order.paymentStatus}</p>
            {order.status === 'Awaiting Payment' && <p>Complete payment to confirm your order. Unpaid orders expire after 20 minutes.</p>}
            {order.paymentStatus === 'Refund pending' && <p>Jeevika will process the refund to your original payment method.</p>}
            {order.tracking && (
              <p>Delivery by {order.tracking.courier} · {order.tracking.url ? <a href={order.tracking.url} target="_blank" rel="noreferrer">{order.tracking.number}</a> : order.tracking.number}</p>
            )}
            <ul className="list-group my-4">
              {order.items.map((item) => <li key={`${item.productId}-${item.variantId}`} className="list-group-item d-flex justify-content-between gap-2"><span>{item.name} · {item.unit} × {item.qty}</span><strong>{currency.format(item.price * item.qty)}</strong></li>)}
              <li className="list-group-item d-flex justify-content-between"><span>Delivery</span><span>{order.shipping ? currency.format(order.shipping) : 'Free'}</span></li>
              <li className="list-group-item d-flex justify-content-between"><strong>Total</strong><strong>{currency.format(order.total)}</strong></li>
            </ul>
            <div className="d-flex flex-wrap gap-2 mb-3">
              {order.status === 'Awaiting Payment' && <button type="button" className="jv-btn jv-btn-primary" onClick={pay} disabled={busy}>{busy ? 'Opening payment…' : `Pay ${currency.format(order.total)}`}</button>}
              <button type="button" className="jv-btn jv-btn-outline" onClick={refresh} disabled={busy}>Refresh status</button>
              <button type="button" className="jv-btn jv-btn-outline" onClick={async () => {
                try { await navigator.clipboard.writeText(window.location.href); setCopied(true); }
                catch { setError('Copy the private order link from the address bar.'); }
              }}>{copied ? 'Link copied' : 'Copy private order link'}</button>
            </div>
            <p className="small text-muted">Save your private link to check payment and delivery status later.</p>
          </>
        )}
        <Link to="/product" className="text-success">Back to the marketplace</Link>
      </div>
    </section>
  );
}
