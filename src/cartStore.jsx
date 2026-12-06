import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { getCart, addCartItem, getFavorites, addFavorite, removeFavorite, getMyMessages, markMessageRead } from './api';
import { isLoggedIn } from './auth';

const StoreContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export function useCartStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useCartStore باید داخل StoreProvider استفاده شود');
  return ctx;
}

function toItemsMap(data) {
  const map = {};
  (data && Array.isArray(data.items) ? data.items : []).forEach((i) => {
    map[Number(i.product_id)] = Number(i.quantity) || 0;
  });
  return map;
}

export function StoreProvider({ children }) {
  const [cartCount, setCartCount] = useState(0);
  const [cartItems, setCartItems] = useState({});
  const [favorites, setFavorites] = useState(new Set());
  const [unreadCount, setUnreadCount] = useState(0);
  const favRef = useRef(favorites);
  const booted = useRef(false);

  useEffect(() => {
    favRef.current = favorites;
  }, [favorites]);

  const refreshCart = useCallback(async () => {
    try {
      const data = await getCart();
      const map = toItemsMap(data);
      setCartItems(map);
      setCartCount(Object.keys(map).length);
    } catch {
      /* آفلاین/خطای سرور — عدد قبلی می‌ماند */
    }
  }, []);

  const refreshFavorites = useCallback(async () => {
    if (!isLoggedIn()) {
      setFavorites(new Set());
      return;
    }
    try {
      const favs = await getFavorites();
      setFavorites(new Set((favs || []).map((f) => Number(f.id))));
    } catch {
      /* نادیده گرفته می‌شود */
    }
  }, []);

  const refreshMessages = useCallback(async () => {
    if (!isLoggedIn()) {
      setUnreadCount(0);
      return;
    }
    try {
      const msgs = await getMyMessages();
      // بک‌اند جدید فیلد «read» و بک‌اند قدیمی «is_read» را برمی‌گرداند.
      setUnreadCount(
        (msgs || []).filter((m) => !(m.is_read ?? m.read)).length
      );
    } catch {
      /* نادیده گرفته می‌شود */
    }
  }, []);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    refreshCart();
    refreshFavorites();
    refreshMessages();
  }, [refreshCart, refreshFavorites, refreshMessages]);

  // با ورود یا خروج کاربر، سبد، علاقه‌مندی‌ها و پیام‌ها دوباره همگام می‌شوند
  useEffect(() => {
    const sync = () => {
      refreshCart();
      refreshFavorites();
      refreshMessages();
    };
    window.addEventListener('avay:auth', sync);
    return () => window.removeEventListener('avay:auth', sync);
  }, [refreshCart, refreshFavorites, refreshMessages]);

  const addToCart = useCallback(async (product, qty = 1) => {
    const applyMap = (map) => {
      setCartItems(map);
      setCartCount(Object.keys(map).length);
    };
    const bumpLocal = (prev) => {
      const next = { ...prev, [Number(product.id)]: (prev[Number(product.id)] || 0) + qty };
      setCartCount(Object.keys(next).length);
      return next;
    };
    try {
      const data = await addCartItem(product.id, qty, product.price, product.title, product.image);
      if (data && data.items) applyMap(toItemsMap(data));
      else setCartItems(bumpLocal);
    } catch {
      setCartItems(bumpLocal);
    }
  }, []);

  const inCart = useCallback((id) => (cartItems[Number(id)] || 0) > 0, [cartItems]);

  const markOneMessageRead = useCallback(
    async (id) => {
      // شمارنده بلافاصله کم می‌شود تا کاربر منتظر پاسخ سرور نماند.
      setUnreadCount((count) => Math.max(0, count - 1));
      try {
        await markMessageRead(id);
      } catch {
        /* بی توجه */
      }
      refreshMessages();
    },
    [refreshMessages]
  );

  const toggleFavorite = useCallback(
    async (id) => {
      const num = Number(id);
      const wasFav = favRef.current.has(num);
      // وضعیت جدید را هم در state و هم در ref به‌صورت هم‌زمان ذخیره می‌کنیم
      // تا آیکون قلب بلافاصله تغییر کند و کلیک دوباره هم درست عمل کند.
      const next = new Set(favRef.current);
      if (wasFav) next.delete(num);
      else next.add(num);
      favRef.current = next;
      setFavorites(next);

      try {
        if (wasFav) await removeFavorite(num);
        else await addFavorite(num);
      } catch {
        refreshFavorites();
      }
    },
    [refreshFavorites]
  );

  // از state خوانده می‌شود تا هر تغییر علاقه‌مندی‌ها باعث رندر دوباره آیکون شود.
  const isFavorite = useCallback((id) => favorites.has(Number(id)), [favorites]);

  return (
    <StoreContext.Provider
      value={{
        cartCount,
        cartItems,
        addToCart,
        refreshCart,
        inCart,
        favorites,
        isFavorite,
        toggleFavorite,
        refreshFavorites,
        unreadCount,
        refreshMessages,
        markOneMessageRead,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}