/* eslint-disable react/prop-types */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAdmin } from "../AdminStore";
import { EmptyState, Modal, PageHeader, StatusPill } from "../ui";
import { NEXT_STATUS, ORDER_STATUSES, formatDate, inr } from "../storeData";

const PAGE_SIZE = 20;
const STEPS = ["Pending", "Packed", "Shipped", "Delivered"];
const NEXT_ACTION_LABEL = {
  Pending: { label: "Mark as packed", icon: "bi-box-seam" },
  Packed: { label: "Mark as shipped", icon: "bi-truck" },
  Shipped: { label: "Mark as delivered", icon: "bi-check2-circle" },
};

function OrderDetail({ order, onClose, onStatus }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [tracking, setTracking] = useState(order.tracking || { courier: '', number: '', url: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = NEXT_STATUS[order.status];
  const stepIndex = STEPS.indexOf(order.status);
  const isCod = order.paymentMethod === "Cash on Delivery";
  const canCancel = ['Awaiting Payment', 'Pending', 'Packed'].includes(order.status);

  async function changeStatus(status) {
    setBusy(true);
    setError('');
    try {
      await onStatus(status, status === 'Shipped' ? tracking : undefined);
      setConfirmCancel(false);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal
      side
      title={`Order ${order.id}`}
      onClose={onClose}
      footer={
        !next && !canCancel ? null : (
          <>
            {confirmCancel ? (
              <>
                <span className="adm-muted me-auto small">{order.paymentStatus === 'Paid' ? 'Cancel this order and mark it for a Razorpay refund?' : 'Cancel this order?'}</span>
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setConfirmCancel(false)}>No</button>
                <button type="button" className="adm-btn adm-btn--danger" disabled={busy} onClick={() => changeStatus("Cancelled")}>Yes, cancel</button>
              </>
            ) : (
              <>
                {canCancel && <button type="button" className="adm-btn adm-btn--ghost me-auto" disabled={busy} onClick={() => setConfirmCancel(true)}>
                  Cancel order
                </button>}
                {next && (
                  <button type="button" className="adm-btn adm-btn--primary" disabled={busy || (next === 'Shipped' && (!tracking.courier.trim() || !tracking.number.trim()))} onClick={() => changeStatus(next)}>
                    <i className={`bi ${NEXT_ACTION_LABEL[order.status].icon}`} /> {isCod && next === 'Delivered' ? 'Mark delivered and cash received' : NEXT_ACTION_LABEL[order.status].label}
                  </button>
                )}
              </>
            )}
          </>
        )
      }
    >
      <div className="adm-detail">
        <div className="adm-detail__meta">
          <StatusPill status={order.status} />
          <span className="adm-muted small">{new Date(order.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
        </div>

        {stepIndex >= 0 && (
          <ol className="adm-steps" aria-label="Order progress">
            {STEPS.map((s, i) => (
              <li key={s} className={i <= stepIndex ? "is-done" : ""} aria-current={i === stepIndex ? "step" : undefined}>
                <span className="adm-steps__dot">{i < stepIndex || (s === "Delivered" && i === stepIndex) ?<i className="bi bi-check" /> : i + 1}</span>
                <span className="adm-steps__label">{s}</span>
              </li>
            ))}
          </ol>
        )}

        <h3 className="adm-detail__h">Buyer</h3>
        <p className="mb-0"><strong>{order.customer}</strong></p>
        {order.sellerName && <p className="adm-muted mb-0 small">Producer group: {order.sellerName}</p>}
        <p className="adm-muted mb-0 small">{order.address}</p>
        <p className="adm-muted mb-0 small">{order.city}</p>
        <p className="adm-muted small">{order.phone} · {order.email}</p>
        {order.notes && <p className="adm-muted small">Delivery notes: {order.notes}</p>}

        <h3 className="adm-detail__h">Items</h3>
        <ul className="adm-lineitems">
          {order.items.map((it) => (
            <li key={`${it.productId}-${it.variantId}`}>
              <div>
                <strong>{it.name}</strong>
                <small>{it.unit} × {it.qty}</small>
              </div>
              <span>{inr(it.price * it.qty)}</span>
            </li>
          ))}
          <li className="adm-lineitems__sub">
            <span>Delivery</span>
            <span>{order.shipping ? inr(order.shipping) : "Free"}</span>
          </li>
          <li className="adm-lineitems__total">
            <span>Total</span>
            <span>{inr(order.total)}</span>
          </li>
        </ul>

        <h3 className="adm-detail__h">Payment</h3>
        <div className="d-flex align-items-center justify-content-between gap-2">
          <span>{order.paymentMethod}</span>
          <StatusPill status={order.paymentStatus} />
        </div>
        {isCod && order.paymentStatus === "Pending" && (
          <p className="adm-hint mt-2 mb-0">The courier collects {inr(order.total)} in cash when this order is delivered.</p>
        )}
        {order.paymentReference && <p className="adm-hint">Razorpay reference: {order.paymentReference}</p>}
        {order.paymentStatus === 'Refund pending' && <p className="adm-hint">Issue the full refund in Razorpay using the payment reference. The order updates when Razorpay confirms it.</p>}
        {next === 'Shipped' && <div className="adm-form mt-3">
          <h3 className="adm-detail__h">Courier tracking</h3>
          {Object.entries({ courier: 'Courier', number: 'Tracking number', url: 'Tracking URL (optional)' }).map(([key, label]) => (
            <label className="adm-label" key={key}>{label}<input className="adm-input" value={tracking[key]} onChange={(event) => setTracking({ ...tracking, [key]: event.target.value })} /></label>
          ))}
        </div>}
        {order.tracking && <p className="adm-hint mt-3">{order.tracking.courier} · {order.tracking.url ? <a href={order.tracking.url} target="_blank" rel="noreferrer">{order.tracking.number}</a> : order.tracking.number}</p>}
        {error && <p className="adm-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export default function OrdersAdmin() {
  const { orders, setOrderStatus } = useAdmin();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const status = params.get("status") || "All";
  const openId = params.get("open");
  const open = openId ? orders.find((o) => o.id === openId) : null;

  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, orders.filter((o) => o.status === s).length]));
  const q = query.trim().toLowerCase();
  const list = orders.filter(
    (o) =>
      (status === "All" || o.status === status) &&
      (!q || o.id.toLowerCase().includes(q) || o.customer.toLowerCase().includes(q) || o.city.toLowerCase().includes(q))
  );

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key === "open" ? false : true });
  };

  return (
    <>
      <PageHeader title="Orders" subtitle="Pack, ship and track every order from one place." />

      <div className="adm-tabs" role="tablist" aria-label="Filter orders by status">
        {["All", ...ORDER_STATUSES].map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            className={`adm-tab ${status === s ? "is-on" : ""}`}
            onClick={() => {
              setParam("status", s === "All" ? "" : s);
              setLimit(PAGE_SIZE);
            }}
          >
            {s}
            <span className="adm-tab__count">{s === "All" ? orders.length : counts[s]}</span>
          </button>
        ))}
      </div>

      <section className="adm-card adm-card--flush">
        <div className="adm-toolbar">
          <div className="adm-search">
            <i className="bi bi-search" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by order number, buyer or city"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              aria-label="Search orders"
            />
          </div>
        </div>

        {list.length === 0 ? (
          <EmptyState icon="bi-receipt" title="No orders here">
            {q ? "Try a different search." : "Orders with this status will show up here."}
          </EmptyState>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table adm-table--click">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th className="d-none d-md-table-cell">Date</th>
                    <th>Buyer</th>
                    <th className="d-none d-lg-table-cell">Payment</th>
                    <th className="text-end">Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {list.slice(0, limit).map((o) => (
                    <tr
                      key={o.id}
                      tabIndex={0}
                      onClick={() => setParam("open", o.id)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setParam("open", o.id))}
                      aria-label={`Open order ${o.id}`}
                    >
                      <td>
                        <strong>{o.id}</strong>
                        <small className="d-block d-md-none adm-muted">{formatDate(o.date)}</small>
                      </td>
                      <td className="d-none d-md-table-cell">{formatDate(o.date)}</td>
                      <td>
                        {o.customer}
                        <small className="d-block adm-muted">{o.city}</small>
                      </td>
                      <td className="d-none d-lg-table-cell">
                        {o.paymentMethod}
                        <small className="d-block">
                          <StatusPill status={o.paymentStatus} />
                        </small>
                      </td>
                      <td className="text-end"><strong>{inr(o.total)}</strong></td>
                      <td><StatusPill status={o.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="adm-listfoot">
              <span className="adm-muted small">Showing {Math.min(limit, list.length)} of {list.length}</span>
              {limit < list.length && (
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  Show more
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {open && (
        <OrderDetail
          key={open.id}
          order={open}
          onClose={() => setParam("open", "")}
          onStatus={(status, tracking) => setOrderStatus(open.id, status, tracking)}
        />
      )}
    </>
  );
}
