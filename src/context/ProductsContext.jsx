/* eslint-disable react/prop-types, react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../data/api';
import { CATEGORIES } from '../data/catalog';

const ProductsContext = createContext(null);

export function ProductsProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef();

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      setProducts(await api('/products', { signal: controller.signal }));
      setError('');
    } catch {
      if (!controller.signal.aborted) setError('The catalog could not be refreshed. Please try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    window.addEventListener('focus', refresh);
    return () => {
      request.current?.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  const value = useMemo(() => {
    const present = new Set(products.map((product) => product.category));
    const categories = CATEGORIES.filter((category) => present.has(category));
    return {
      products, categories: ['All', ...categories, ...[...present].filter((category) => !CATEGORIES.includes(category))],
      loading, error, refresh,
      getProductById: (id) => products.find((product) => String(product.id) === String(id) || product.slug === String(id)),
    };
  }, [products, loading, error, refresh]);

  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>;
}

export function useProducts() { return useContext(ProductsContext); }
