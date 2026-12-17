/* eslint-disable react/prop-types, react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../data/api';
import { useProducts } from '../context/ProductsContext';

const AdminContext = createContext(null);

export function AdminProvider({ children }) {
  const { refresh: refreshCatalog } = useProducts();
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [error, setError] = useState('');

  const request = useCallback(async (path, options) => {
    try {
      return await api(`/admin${path}`, options);
    } catch (error) {
      if (error.status === 401) setSession(null);
      throw error;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request('/session', { signal: controller.signal }).then(setSession).catch((error) => {
      if (!controller.signal.aborted && error.status !== 401) setError(error.message);
    }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [request]);

  const reload = useCallback(async (signal) => {
    if (!session) return;
    try {
      const [products, orders, sellers] = await Promise.all([
        request('/products', { signal }), request('/orders', { signal }),
        session.role === 'admin' ? request('/sellers', { signal }) : [],
      ]);
      setProducts(products);
      setOrders(orders);
      setSellers(sellers);
      setError('');
    } catch (error) {
      if (!signal?.aborted && error.status !== 401) setError(error.message);
    }
  }, [request, session]);

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  async function login(email, password) {
    const session = await request('/login', { method: 'POST', body: { email, password } });
    setError('');
    setSession(session);
  }

  async function logout() {
    try {
      await request('/logout', { method: 'POST' });
      setSession(null);
      setProducts([]);
      setOrders([]);
      setSellers([]);
    } catch (error) { setError(error.message); }
  }

  async function saveProduct(id, data) {
    const product = await request(id ? `/products/${id}` : '/products', { method: id ? 'PATCH' : 'POST', body: data });
    setProducts((previous) => id ? previous.map((item) => item.id === id ? product : item) : [product, ...previous]);
    void refreshCatalog();
  }

  async function deleteProduct(id) {
    await request(`/products/${id}`, { method: 'DELETE' });
    setProducts((previous) => previous.filter((item) => item.id !== id));
    void refreshCatalog();
  }

  async function setOrderStatus(id, status, tracking) {
    const order = await request(`/orders/${id}`, { method: 'PATCH', body: { status, tracking } });
    setOrders((previous) => previous.map((item) => item.id === id ? { ...item, ...order, sellerName: order.sellerName || item.sellerName } : item));
    if (status === 'Cancelled') {
      await reload();
      void refreshCatalog();
    }
  }

  async function saveSeller(id, data) {
    const seller = await request(id ? `/sellers/${id}` : '/sellers', { method: id ? 'PATCH' : 'POST', body: data });
    setSellers((previous) => id ? previous.map((item) => item.id === id ? seller : item) : [...previous, seller]);
    void refreshCatalog();
  }

  return <AdminContext.Provider value={{
    session, checking, products, orders, sellers, error, reload, login, logout, saveSeller,
    addProduct: (data) => saveProduct(null, data), updateProduct: saveProduct, deleteProduct, setOrderStatus,
    uploadImage: (image) => request('/images', { method: 'POST', body: { image } }),
  }}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  return useContext(AdminContext);
}
