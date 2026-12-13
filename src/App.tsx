import { useCallback, useEffect, useMemo, useState } from 'react';
import { Database } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { Navbar, type ActiveTab } from './components/Navbar';
import { OrdersView } from './components/OrdersView';
import { Storefront } from './components/Storefront';
import { api } from './lib/api';
import type { CartItem, CartSummary, CategorySummary, Order, Product, User } from './types';

const GUEST_CART_KEY = 'novamart_guest_cart';

function computeSummary(items: CartItem[]): CartSummary {
  const subtotal = Number(items.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2));
  const tax = Number((subtotal * 0.08).toFixed(2));
  const shippingFee = subtotal === 0 || subtotal >= 150 ? 0 : 9.99;
  const total = Number((subtotal + tax + shippingFee).toFixed(2));
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  return { itemCount, subtotal, tax, shippingFee, total };
}

function readGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('store');
  const [user, setUser] = useState<User | null>(null);
  const [dbEngine, setDbEngine] = useState<string>('postgresql');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState('featured');

  const [cartItems, setCartItems] = useState<CartItem[]>(() => readGuestCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackOrderNumber, setTrackOrderNumber] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  };

  const cartSummary = useMemo(() => computeSummary(cartItems), [cartItems]);

  const loadCatalog = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.getProducts({ search, category: selectedCategory, sort: sortBy }),
        api.getCategories()
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
    } finally {
      setLoadingProducts(false);
    }
  }, [search, selectedCategory, sortBy]);

  const loadUserCart = useCallback(async () => {
    const cartRes = await api.getCart();
    setCartItems(cartRes.items);
  }, []);

  useEffect(() => {
    api.health().then((h) => setDbEngine(h.database)).catch(() => {});
    api
      .me()
      .then(async (res) => {
        setUser(res.user);
        if (res.user) {
          await loadUserCart();
        }
      })
      .catch(() => {});
  }, [loadUserCart]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCatalog();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  const syncGuestCart = (next: CartItem[]) => {
    setCartItems(next);
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
  };

  const handleAuthSuccess = async (loggedInUser: User) => {
    setUser(loggedInUser);
    const guestItems = readGuestCart();
    if (guestItems.length > 0) {
      const merged = await api.mergeCart(
        guestItems.map((i) => ({ productId: i.productId, quantity: i.quantity }))
      );
      localStorage.removeItem(GUEST_CART_KEY);
      setCartItems(merged.items);
    } else {
      await loadUserCart();
    }
    showToast(`Signed in as ${loggedInUser.name} (${loggedInUser.role})`);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setCartItems([]);
    if (activeTab === 'admin' || activeTab === 'orders') {
      setActiveTab('store');
    }
    showToast('Signed out.');
  };

  const handleAddToCart = async (product: Product, qty = 1) => {
    if (user) {
      try {
        const res = await api.addCartItem(product.id, qty);
        setCartItems(res.items);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not add item');
      }
      return;
    }

    const existing = cartItems.find((i) => i.productId === product.id);
    const nextQty = Math.min(product.stock, (existing?.quantity ?? 0) + qty);
    if (existing) {
      syncGuestCart(
        cartItems.map((i) => (i.productId === product.id ? { ...i, quantity: nextQty } : i))
      );
    } else {
      syncGuestCart([
        ...cartItems,
        {
          productId: product.id,
          quantity: nextQty,
          name: product.name,
          sku: product.sku,
          category: product.category,
          price: product.price,
          stock: product.stock,
          imageUrl: product.image_url
        }
      ]);
    }
  };

  const handleUpdateQty = async (productId: number, quantity: number) => {
    if (user) {
      try {
        const res = await api.updateCartItem(productId, Math.max(0, quantity));
        setCartItems(res.items);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update quantity');
      }
      return;
    }

    if (quantity <= 0) {
      syncGuestCart(cartItems.filter((i) => i.productId !== productId));
    } else {
      syncGuestCart(
        cartItems.map((i) =>
          i.productId === productId ? { ...i, quantity: Math.min(i.stock, quantity) } : i
        )
      );
    }
  };

  const handleRemoveItem = async (productId: number) => {
    if (user) {
      const res = await api.removeCartItem(productId);
      setCartItems(res.items);
      return;
    }
    syncGuestCart(cartItems.filter((i) => i.productId !== productId));
  };

  const handleOrderCreated = async (_order: Order) => {
    setCartItems([]);
    localStorage.removeItem(GUEST_CART_KEY);
    await loadCatalog();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        cartCount={cartSummary.itemCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {activeTab === 'store' && (
          <Storefront
            products={products}
            categories={categories}
            loading={loadingProducts}
            search={search}
            onSearchChange={setSearch}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onAddToCart={handleAddToCart}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView mode="orders" user={user} onRequireAuth={() => setAuthOpen(true)} />
        )}

        {activeTab === 'track' && (
          <OrdersView
            mode="track"
            user={user}
            initialTrackOrderNumber={trackOrderNumber}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {activeTab === 'admin' && user?.role === 'admin' && (
          <AdminDashboard onCatalogChanged={loadCatalog} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6">
          <span>NovaMart Full-Stack E-Commerce Platform &middot; Product Catalog, RBAC &amp; Order Tracking</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">
            <Database className="h-3.5 w-3.5" />
            <span>DB Connected: {dbEngine}</span>
          </span>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        summary={cartSummary}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onProceedCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        user={user}
        items={cartItems}
        summary={cartSummary}
        onRequireAuth={() => setAuthOpen(true)}
        onOrderCreated={handleOrderCreated}
        onTrackCreatedOrder={(order) => {
          setTrackOrderNumber(order.order_number);
          setActiveTab('track');
        }}
      />

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={handleAuthSuccess} />
    </div>
  );
}

export default App;
