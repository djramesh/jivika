/* eslint-disable react/prop-types */
import { useEffect, useRef } from "react";

const ORDER_STATUS_META = {
  Pending: { tone: "warning", icon: "bi-hourglass-split" },
  Packed: { tone: "info", icon: "bi-box-seam" },
  Shipped: { tone: "info", icon: "bi-truck" },
  Delivered: { tone: "good", icon: "bi-check-circle-fill" },
  Cancelled: { tone: "critical", icon: "bi-x-circle-fill" },
  Expired: { tone: "neutral", icon: "bi-clock-history" },
  "Awaiting Payment": { tone: "warning", icon: "bi-hourglass-split" },
  "Refund pending": { tone: "warning", icon: "bi-arrow-counterclockwise" },
  Paid: { tone: "good", icon: "bi-check-circle-fill" },
  Refunded: { tone: "neutral", icon: "bi-arrow-counterclockwise" },
  "Not charged": { tone: "neutral", icon: "bi-dash-circle" },
  Active: { tone: "good", icon: "bi-eye" },
  Hidden: { tone: "neutral", icon: "bi-eye-slash" },
  "Low stock": { tone: "warning", icon: "bi-exclamation-triangle-fill" },
  "Out of stock": { tone: "critical", icon: "bi-x-octagon-fill" },
};

/** Status always shows icon + text, never color alone. */
export function StatusPill({ status, label }) {
  const meta = ORDER_STATUS_META[status] || { tone: "warning", icon: "bi-hourglass-split" };
  return (
    <span className={`adm-pill adm-pill--${meta.tone}`}>
      <i className={`bi ${meta.icon}`} aria-hidden="true" />
      {label || status}
    </span>
  );
}

export function StatTile({ icon, label, value, delta, hint }) {
  return (
    <div className="adm-stat">
      <div className="adm-stat__top">
        <span className="adm-stat__icon">
          <i className={`bi ${icon}`} aria-hidden="true" />
        </span>
        <span className="adm-stat__label">{label}</span>
      </div>
      <div className="adm-stat__value">{value}</div>
      {delta !== undefined && delta !== null && (
        <div className={`adm-stat__delta ${delta >= 0 ? "is-up" : "is-down"}`}>
          <i className={`bi ${delta >= 0 ? "bi-arrow-up-right" : "bi-arrow-down-right"}`} aria-hidden="true" />
          {delta >= 0 ? "Up" : "Down"} {Math.abs(delta).toFixed(0)}%
          <span className="adm-stat__hint"> {hint}</span>
        </div>
      )}
      {(delta === undefined || delta === null) && hint && <div className="adm-stat__hint">{hint}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="adm-pagehead">
      <div>
        <h1 className="adm-pagehead__title">{title}</h1>
        {subtitle && <p className="adm-pagehead__sub">{subtitle}</p>}
      </div>
      {actions && <div className="adm-pagehead__actions">{actions}</div>}
    </div>
  );
}

/** Accessible dialog: Esc and backdrop close it, focus moves into it. */
export function Modal({ title, onClose, children, footer, size = "md", side = false }) {
  const panelRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div className={`adm-modal ${side ? "adm-modal--side" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        className={`adm-modal__panel adm-modal__panel--${size}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="adm-modal__head">
          <h2 className="adm-modal__title">{title}</h2>
          <button type="button" className="adm-iconbtn" onClick={onClose} aria-label="Close">
            <i className="bi bi-x-lg" />
          </button>
        </div>
        <div className="adm-modal__body">{children}</div>
        {footer && <div className="adm-modal__foot">{footer}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon = "bi-inbox", title, children }) {
  return (
    <div className="adm-empty">
      <i className={`bi ${icon}`} aria-hidden="true" />
      <div className="adm-empty__title">{title}</div>
      {children && <div className="adm-empty__text">{children}</div>}
    </div>
  );
}
