import { LogOut, PackageSearch, ShieldCheck, ShoppingBag, Store, User as UserIcon } from 'lucide-react';
import type { User } from '../types';

export type ActiveTab = 'store' | 'orders' | 'track' | 'admin';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: User | null;
  cartCount: number;
  onOpenCart: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeTab,
  onSelectTab,
  user,
  cartCount,
  onOpenCart,
  onOpenAuth,
  onLogout
}: NavbarProps) {
  const navBtnClass = (tab: ActiveTab) =>
    `inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
      activeTab === tab
        ? 'bg-slate-900 text-white shadow-sm'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <button
          onClick={() => onSelectTab('store')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-sm">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900">NovaMart</span>
            <span className="block text-[11px] font-medium text-slate-500">PostgreSQL Full-Stack Store</span>
          </div>
        </button>

        <nav className="flex flex-wrap items-center gap-1.5">
          <button onClick={() => onSelectTab('store')} className={navBtnClass('store')}>
            <Store className="h-4 w-4" />
            <span>Catalog</span>
          </button>

          <button onClick={() => onSelectTab('track')} className={navBtnClass('track')}>
            <PackageSearch className="h-4 w-4" />
            <span>Track Order</span>
          </button>

          {user && (
            <button onClick={() => onSelectTab('orders')} className={navBtnClass('orders')}>
              <ShoppingBag className="h-4 w-4" />
              <span>My Orders</span>
            </button>
          )}

          {user?.role === 'admin' && (
            <button onClick={() => onSelectTab('admin')} className={navBtnClass('admin')}>
              <ShieldCheck className="h-4 w-4" />
              <span>Admin Console</span>
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenCart}
            className="relative inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
            aria-label="Open shopping cart"
          >
            <ShoppingBag className="h-4 w-4 text-indigo-600" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-xs font-semibold text-white">
              {cartCount}
            </span>
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden md:flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5">
                <UserIcon className="h-4 w-4 text-slate-500" />
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-slate-800">{user.name}</div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600">
                    {user.role}
                  </div>
                </div>
              </div>
              <button
                onClick={onLogout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 cursor-pointer"
            >
              <UserIcon className="h-4 w-4" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
