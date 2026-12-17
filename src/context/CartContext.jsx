/* eslint-disable react/prop-types, react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useProducts } from './ProductsContext';

const CartContext = createContext(null);
const CART_KEY = 'jeevika_cart_v1';
const WISHLIST_KEY = 'jeevika_wishlist_v1';

function storedList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function persist(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ }
}

const samePack = (item, product, variant) => String(item.productId) === String(product.id) &&
  (item.variantId === variant.id || (item.sku && item.sku === variant.sku));

export function CartProvider({ children }) {
  const { getProductById } = useProducts();
  const [savedItems, setItems] = useState(() => storedList(CART_KEY).filter((item) => item?.productId && Number.isInteger(item.quantity) && item.quantity > 0));
  const [wishlist, setWishlist] = useState(() => storedList(WISHLIST_KEY).map(String));
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toast, setToast] = useState(null);
  useEffect(() => { persist(CART_KEY, savedItems); }, [savedItems]);
  useEffect(() => { persist(WISHLIST_KEY, wishlist); }, [wishlist]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const addToCart = useCallback((product, variant = product.variants[0], quantity = 1) => {
    if (!variant?.price || !variant.stock) return;
    setItems((items) => {
      const existing = items.findIndex((item) => samePack(item, product, variant));
      const count = Math.min((items[existing]?.quantity || 0) + quantity, variant.stock, 1000);
      const pack = {
        productId: product.id, name: product.name, image: product.img, variantId: variant.id,
        variantLabel: variant.label, sku: variant.sku, price: variant.price, quantity: count,
      };
      return existing < 0 ? [...items, pack] : items.map((item, index) => index === existing ? pack : item);
    });
    setToast({ message: `Added ${product.name}`, subtext: variant.label });
  }, []);

  const removeFromCart = useCallback((productId, variantId) => {
    setItems((items) => items.filter((item) => item.productId !== productId || item.variantId !== variantId));
  }, []);

  const updateQuantity = useCallback((productId, variantId, delta) => {
    setItems((items) => items.map((item) => item.productId === productId && item.variantId === variantId
      ? { ...item, quantity: item.quantity + delta } : item).filter((item) => item.quantity > 0));
  }, []);

  const removeOrderedItems = useCallback((ordered) => {
    setItems((items) => items.filter((item) => !ordered.some((pack) => pack.productId === item.productId && pack.variantId === item.variantId)));
  }, []);

  const toggleWishlist = (product) => {
    const id = String(product.id);
    const exists = wishlist.includes(id);
    setWishlist((items) => exists ? items.filter((item) => item !== id) : [...items, id]);
    setToast({ message: exists ? 'Removed from saved items' : 'Saved to wishlist', subtext: product.name });
  };

  const cartItems = savedItems.map((item) => {
    const product = getProductById(item.productId);
    const variant = product?.variants.find((pack) => samePack(item, product, pack));
    if (!variant?.price || !variant.stock) return { ...item, available: false };
    return {
      ...item, available: item.quantity <= Math.min(variant.stock, 1000), stock: variant.stock,
      liveProductId: product.id, liveVariantId: variant.id, ownerId: product.ownerId, sellerName: product.sellerName,
      name: product.name, image: product.img, price: variant.price, variantLabel: variant.label,
    };
  });
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider value={{ cartItems, wishlist, isCartOpen, cartCount, toast, addToCart, updateQuantity,
      removeFromCart, removeOrderedItems, toggleWishlist, openCart: () => setIsCartOpen(true),
      closeCart: () => setIsCartOpen(false), dismissToast: () => setToast(null) }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() { return useContext(CartContext); }
