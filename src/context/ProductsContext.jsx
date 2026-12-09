/* eslint-disable react/prop-types, react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { PRODUCTS as BUILT_IN_PRODUCTS, CATEGORIES as BASE_CATEGORIES } from "../data/catalog";
import { PRODUCTS_SHEET_CSV_URL, fetchSheetProducts } from "../data/productSheet";

const CACHE_KEY = "jeevika_products_cache_v1";
const ProductsContext = createContext(null);

function readCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
    return Array.isArray(cached) && cached.length > 0 ? cached : null;
  } catch {
    return null;
  }
}

/**
 * Supplies the product list to every page.
 * Shows the last loaded sheet data (or the built-in catalog) right away, then
 * refreshes from the Google Sheet. If the sheet can't be loaded, the site keeps
 * working with what it already has.
 */
export function ProductsProvider({ children }) {
  const sheetEnabled = Boolean(PRODUCTS_SHEET_CSV_URL);
  const [products, setProducts] = useState(
    () => (sheetEnabled && readCache()) || BUILT_IN_PRODUCTS
  );
  const [loading, setLoading] = useState(sheetEnabled);

  useEffect(() => {
    if (!sheetEnabled) return;
    let cancelled = false;

    fetchSheetProducts()
      .then((sheetProducts) => {
        if (cancelled) return;
        setProducts(sheetProducts);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(sheetProducts));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch((err) => {
        console.warn("Could not load products from Google Sheet; using saved list.", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sheetEnabled]);

  const value = useMemo(() => {
    // Known categories keep their usual order; new ones from the sheet are appended.
    const present = new Set(products.map((p) => p.category));
    const known = BASE_CATEGORIES.filter((c) => c !== "All" && present.has(c));
    const extra = [...present].filter((c) => !BASE_CATEGORIES.includes(c));

    return {
      products,
      categories: ["All", ...known, ...extra],
      loading,
      getProductById: (id) =>
        products.find((p) => String(p.id) === String(id) || p.slug === String(id)),
    };
  }, [products, loading]);

  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>;
}

export function useProducts() {
  const ctx = useContext(ProductsContext);
  if (!ctx) throw new Error("useProducts must be used within a ProductsProvider");
  return ctx;
}
