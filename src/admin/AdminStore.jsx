/* eslint-disable react/prop-types, react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEMO_SELLER, generateOrders, paymentStatusFor, seedProducts } from "./demoData";

const KEYS = {
  session: "jv_admin_session_v1",
  products: "jv_admin_products_v1",
  orderChanges: "jv_admin_order_changes_v1",
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage full (large photos) or blocked
  }
}

const AdminContext = createContext(null);

/**
 * Demo-only state for the Seller Hub. Products and order updates are kept in
 * this browser's localStorage. Swap these actions for API calls later.
 */
export function AdminProvider({ children }) {
  const [session, setSession] = useState(() => load(KEYS.session, null));
  const [products, setProducts] = useState(() => load(KEYS.products, null) || seedProducts());
  const [orderChanges, setOrderChanges] = useState(() => load(KEYS.orderChanges, {}));
  const [baseOrders, setBaseOrders] = useState(() => generateOrders());
  const [storageWarning, setStorageWarning] = useState("");

  useEffect(() => {
    const ok = save(KEYS.products, products);
    setStorageWarning(ok ? "" : "This browser's storage is full, so the latest change may not be kept after a refresh. Try smaller photos.");
  }, [products]);
  useEffect(() => void save(KEYS.orderChanges, orderChanges), [orderChanges]);

  const orders = useMemo(
    () =>
      baseOrders.map((o) => {
        const change = orderChanges[o.id];
        if (!change) return o;
        const merged = { ...o, ...change };
        return { ...merged, paymentStatus: paymentStatusFor(merged) };
      }),
    [baseOrders, orderChanges]
  );

  const login = useCallback((phone) => {
    const s = { phone, ...DEMO_SELLER, loggedInAt: new Date().toISOString() };
    save(KEYS.session, s);
    setSession(s);
  }, []);

  const logout = useCallback(() => {
    save(KEYS.session, null);
    setSession(null);
  }, []);

  const addProduct = useCallback((data) => {
    setProducts((prev) => [
      { ...data, id: `p-${Date.now()}`, createdAt: new Date().toISOString() },
      ...prev,
    ]);
  }, []);

  const updateProduct = useCallback((id, data) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...data } : p)));
  }, []);

  const deleteProduct = useCallback((id) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const setOrderStatus = useCallback((id, status) => {
    setOrderChanges((prev) => ({
      ...prev,
      [id]: { ...prev[id], status, updatedAt: new Date().toISOString() },
    }));
  }, []);

  const resetDemo = useCallback(() => {
    setProducts(seedProducts());
    setOrderChanges({});
    setBaseOrders(generateOrders());
  }, []);

  const value = useMemo(
    () => ({
      session,
      products,
      orders,
      storageWarning,
      login,
      logout,
      addProduct,
      updateProduct,
      deleteProduct,
      setOrderStatus,
      resetDemo,
    }),
    [session, products, orders, storageWarning, login, logout, addProduct, updateProduct, deleteProduct, setOrderStatus, resetDemo]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used within an AdminProvider");
  return ctx;
}
