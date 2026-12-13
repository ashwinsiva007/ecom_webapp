import { useState } from 'react';
import { Check, Eye, Package, Search, ShoppingCart, Sparkles, X } from 'lucide-react';
import { formatINR } from '../lib/currency';
import type { CategorySummary, Product } from '../types';

interface StorefrontProps {
  products: Product[];
  categories: CategorySummary[];
  loading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  onAddToCart: (product: Product, qty?: number) => Promise<void> | void;
}

export function Storefront({
  products,
  categories,
  loading,
  search,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  sortBy,
  onSortChange,
  onAddToCart
}: StorefrontProps) {
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [addedId, setAddedId] = useState<number | null>(null);

  const handleAdd = async (product: Product, qty = 1) => {
    await onAddToCart(product, qty);
    setAddedId(product.id);
    setTimeout(() => setAddedId((prev) => (prev === product.id ? null : prev)), 1200);
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 px-6 py-10 text-white shadow-xl sm:px-10">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sky-300 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Curated Tech &amp; Workspace Gear</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Elevate your everyday setup with precision hardware.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
            Browse real-time inventory backed by PostgreSQL, enjoy instant cart syncing, and track every step of your delivery from checkout to doorstep. Free shipping on orders over ₹2,999.
          </p>
        </div>
        <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 right-24 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
      </section>

      {/* Filters & Search Bar */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onSelectCategory('All')}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Products
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              onClick={() => onSelectCategory(cat.name)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                selectedCategory === cat.name
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products or SKU..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="featured">Featured First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest Arrivals</option>
            <option value="name_asc">Name: A–Z</option>
          </select>
        </div>
      </section>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white p-4" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Package className="h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No matching products</h3>
          <p className="mt-1 text-sm text-slate-500">Try clearing your search or switching category filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const outOfStock = product.stock <= 0;
            const lowStock = product.stock > 0 && product.stock <= 8;
            const justAdded = addedId === product.id;

            return (
              <article
                key={product.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute left-3 top-3 flex items-center gap-1.5">
                    <span className="rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                      {product.category}
                    </span>
                    {product.featured && (
                      <span className="rounded-lg bg-indigo-600/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                        Featured
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setInspectProduct(product)}
                    className="absolute right-3 top-3 rounded-lg bg-white/90 p-2 text-slate-700 shadow-sm backdrop-blur transition hover:bg-white cursor-pointer"
                    title="Quick view"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 line-clamp-1">{product.name}</h3>
                    <span className="shrink-0 text-base font-bold text-indigo-600">
                      {formatINR(product.price)}
                    </span>
                  </div>
                  <p className="mt-1.5 flex-1 text-sm text-slate-600 line-clamp-2">{product.description}</p>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div>
                      <span className="block text-[11px] font-medium text-slate-400">SKU: {product.sku}</span>
                      {outOfStock ? (
                        <span className="text-xs font-semibold text-rose-600">Out of stock</span>
                      ) : lowStock ? (
                        <span className="text-xs font-semibold text-amber-600">
                          Only {product.stock} left
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-600">
                          In stock ({product.stock})
                        </span>
                      )}
                    </div>

                    <button
                      disabled={outOfStock}
                      onClick={() => handleAdd(product, 1)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                        outOfStock
                          ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                          : justAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 text-white hover:bg-indigo-600'
                      }`}
                    >
                      {justAdded ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-4 w-4" />
                          <span>Add to Cart</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Product Detail Modal */}
      {inspectProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <button
              onClick={() => setInspectProduct(null)}
              className="absolute right-4 top-4 z-10 rounded-lg bg-white/90 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2">
              <div className="bg-slate-900">
                <img
                  src={inspectProduct.image_url}
                  alt={inspectProduct.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-between p-6">
                <div>
                  <span className="inline-block rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                    {inspectProduct.category}
                  </span>
                  <h2 className="mt-2.5 text-xl font-bold text-slate-900">{inspectProduct.name}</h2>
                  <p className="mt-1 text-xs font-medium text-slate-400">SKU: {inspectProduct.sku}</p>
                  <p className="mt-3 text-2xl font-bold text-indigo-600">
                    {formatINR(inspectProduct.price)}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{inspectProduct.description}</p>
                </div>

                <div className="mt-6 space-y-3 border-t border-slate-100 pt-4">
                  <div className="text-sm font-medium text-slate-700">
                    Availability:{' '}
                    <span className={inspectProduct.stock > 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {inspectProduct.stock > 0
                        ? `${inspectProduct.stock} units ready to ship`
                        : 'Out of stock'}
                    </span>
                  </div>
                  <button
                    disabled={inspectProduct.stock <= 0}
                    onClick={async () => {
                      await handleAdd(inspectProduct, 1);
                      setInspectProduct(null);
                    }}
                    className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
                  >
                    Add to Shopping Cart
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
