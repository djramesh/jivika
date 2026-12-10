/* eslint-disable react/prop-types */
import { useState } from "react";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AdminProvider, useAdmin } from "./AdminStore";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ProductsAdmin from "./pages/ProductsAdmin";
import OrdersAdmin from "./pages/OrdersAdmin";
import Revenue from "./pages/Revenue";
import logo from "../assets/jeevika-logo.png";
import "./admin.css";

const NAV = [
  { to: "/admin", label: "Dashboard", icon: "bi-grid-1x2", end: true },
  { to: "/admin/products", label: "Products", icon: "bi-basket" },
  { to: "/admin/orders", label: "Orders", icon: "bi-receipt" },
  { to: "/admin/revenue", label: "Revenue", icon: "bi-graph-up-arrow" },
];

function RequireAuth({ children }) {
  const { session } = useAdmin();
  const location = useLocation();
  if (!session) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  return children;
}

function DemoBanner() {
  const { resetDemo, storageWarning } = useAdmin();
  return (
    <div className="adm-demo-banner" role="note">
      <span>
        <i className="bi bi-info-circle me-1" aria-hidden="true" />
        <strong>Demo preview</strong> with sample data. Changes stay in this browser only.
      </span>
      <button
        type="button"
        className="adm-linkbtn"
        onClick={() => window.confirm("Reset all demo products and orders to the sample data?") && resetDemo()}
      >
        Reset demo data
      </button>
      {storageWarning && <span className="adm-demo-banner__warn">{storageWarning}</span>}
    </div>
  );
}

function Layout() {
  const { session, logout, orders } = useAdmin();
  const [menuOpen, setMenuOpen] = useState(false);
  const pendingCount = orders.filter((o) => o.status === "Pending").length;
  const initials = session.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);

  return (
    <div className="adm-shell">
      <aside className="adm-sidebar" aria-label="Seller Hub navigation">
        <Link to="/admin" className="adm-brand">
          <img src={logo} alt="" />
          <span>
            <strong>Jeevika</strong>
            <small>Seller Hub</small>
          </span>
        </Link>
        <nav className="adm-nav">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="adm-nav__link">
              <i className={`bi ${item.icon}`} aria-hidden="true" />
              {item.label}
              {item.label === "Orders" && pendingCount > 0 && <span className="adm-nav__count">{pendingCount}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="adm-sidebar__foot">
          <a href="/" className="adm-nav__link" target="_blank" rel="noreferrer">
            <i className="bi bi-shop" aria-hidden="true" /> View store
          </a>
          <button type="button" className="adm-nav__link" onClick={logout}>
            <i className="bi bi-box-arrow-left" aria-hidden="true" /> Log out
          </button>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <Link to="/admin" className="adm-brand adm-brand--compact">
            <img src={logo} alt="" />
            <span>
              <strong>Seller Hub</strong>
            </span>
          </Link>
          <div className="adm-topbar__spacer" />
          <div className="adm-user">
            <button
              type="button"
              className="adm-user__btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <span className="adm-avatar">{initials}</span>
              <span className="adm-user__text">
                <strong>{session.name}</strong>
                <small>{session.group}</small>
              </span>
              <i className="bi bi-chevron-down" aria-hidden="true" />
            </button>
            {menuOpen && (
              <div className="adm-user__menu" role="menu" onMouseLeave={() => setMenuOpen(false)}>
                <div className="adm-user__menu-head">
                  <strong>{session.name}</strong>
                  <small>{session.group}</small>
                  <small>{session.village} · {session.phone}</small>
                </div>
                <a href="/" role="menuitem" target="_blank" rel="noreferrer">
                  <i className="bi bi-shop" /> View store
                </a>
                <button type="button" role="menuitem" onClick={logout}>
                  <i className="bi bi-box-arrow-left" /> Log out
                </button>
              </div>
            )}
          </div>
        </header>
        <DemoBanner />
        <main className="adm-content">
          <Outlet />
        </main>
      </div>

      <nav className="adm-bottomnav" aria-label="Seller Hub navigation">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="adm-bottomnav__link">
            <i className={`bi ${item.icon}`} aria-hidden="true" />
            <span>{item.label}</span>
            {item.label === "Orders" && pendingCount > 0 && <span className="adm-nav__count">{pendingCount}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default function AdminApp() {
  return (
    <AdminProvider>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="products" element={<ProductsAdmin />} />
          <Route path="orders" element={<OrdersAdmin />} />
          <Route path="revenue" element={<Revenue />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminProvider>
  );
}
