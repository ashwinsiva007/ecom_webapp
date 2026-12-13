import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Box,
  Edit3,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  Users,
  X
} from 'lucide-react';
import { api } from '../lib/api';
import { formatINR } from '../lib/currency';
import type { AdminStats, Order, OrderStatus, Product } from '../types';
import { statusBadgeClass } from './OrdersView';

const IMAGE_PRESETS = [
  { label: 'Headphones', value: '/images/headphones.svg' },
  { label: 'Speaker', value: '/images/speaker.svg' },
  { label: 'Keyboard', value: '/images/keyboard.svg' },
  { label: 'Mouse', value: '/images/mouse.svg' },
  { label: 'Light Bar', value: '/images/lightbar.svg' },
  { label: 'Smartwatch', value: '/images/watch.svg' },
  { label: 'Smart Ring', value: '/images/ring.svg' },
  { label: 'GaN Charger', value: '/images/charger.svg' },
  { label: 'Tech Sleeve', value: '/images/sleeve.svg' },
  { label: 'Thunderbolt Hub', value: '/images/hub.svg' }
];

interface AdminDashboardProps {
  onCatalogChanged: () => Promise<void> | void;
}

export function AdminDashboard({ onCatalogChanged }: AdminDashboardProps) {
  const [tab, setTab] = useState<'products' | 'orders'>('products');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Product Editor Modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);

  // Order Status Modal
  const [managingOrder, setManagingOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('confirmed');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const loadAll = async () => {
    setError('');
    try {
      const [statsRes, prodRes, ordRes] = await Promise.all([
        api.getAdminStats(),
        api.getProducts({ includeInactive: true, search: tab === 'products' ? search : undefined }),
        api.getOrders({
          scope: 'all',
          status: statusFilter,
          search: tab === 'orders' ? search : undefined
        })
      ]);
      setStats(statsRes);
      setProducts(prodRes.products);
      setOrders(ordRes.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    }
  };

  useEffect(() => {
    void loadAll();
  }, [tab, statusFilter]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadAll();
  };

  const openNewProduct = () => {
    setIsNewProduct(true);
    setEditingProduct({
      sku: `NM-NEW-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      description: '',
      category: 'Workspace',
      price: 1999,
      stock: 15,
      image_url: '/images/hub.svg',
      featured: false,
      is_active: true
    });
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setError('');
    try {
      if (isNewProduct) {
        await api.createProduct({
          sku: editingProduct.sku || '',
          name: editingProduct.name || '',
          description: editingProduct.description || '',
          category: editingProduct.category || 'Accessories',
          price: Number(editingProduct.price ?? 0),
          stock: Number(editingProduct.stock ?? 0),
          image_url: editingProduct.image_url || '/images/hub.svg',
          featured: Boolean(editingProduct.featured),
          is_active: editingProduct.is_active !== false
        });
        setNotice('Product created successfully.');
      } else if (editingProduct.id) {
        await api.updateProduct(editingProduct.id, {
          sku: editingProduct.sku,
          name: editingProduct.name,
          description: editingProduct.description,
          category: editingProduct.category,
          price: Number(editingProduct.price),
          stock: Number(editingProduct.stock),
          image_url: editingProduct.image_url,
          featured: Boolean(editingProduct.featured),
          is_active: Boolean(editingProduct.is_active)
        });
        setNotice('Product updated successfully.');
      }
      setEditingProduct(null);
      await loadAll();
      await onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product');
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    setError('');
    try {
      const res = await api.deleteProduct(prod.id);
      setNotice(res.archived ? res.message || 'Product archived.' : `Deleted "${prod.name}".`);
      await loadAll();
      await onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const openManageOrder = async (order: Order) => {
    const detail = await api.getOrder(order.id);
    setManagingOrder(detail.order);
    setNextStatus(detail.order.status);
    setTrackingNumber(detail.order.tracking_number || '');
    setStatusNote('');
  };

  const handleUpdateOrderStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!managingOrder) return;
    setError('');
    try {
      await api.updateOrderStatus(managingOrder.id, {
        status: nextStatus,
        trackingNumber: trackingNumber.trim() || undefined,
        note: statusNote.trim() || undefined
      });
      setNotice(`Order ${managingOrder.order_number} updated to "${nextStatus}".`);
      setManagingOrder(null);
      await loadAll();
      await onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Operations Console</h1>
          <p className="text-sm text-slate-500">
            Role-protected product catalog CRUD, inventory monitoring, and order fulfillment management.
          </p>
        </div>
        <button
          onClick={openNewProduct}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Product</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Total Revenue</span>
              <span className="text-sm font-bold text-emerald-600">₹</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{formatINR(stats.totalRevenue)}</div>
            <div className="mt-1 text-xs text-slate-500">{stats.totalOrders} total orders</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Active Orders</span>
              <ShoppingBag className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.activeOrders}</div>
            <div className="mt-1 text-xs text-slate-500">Pending through shipped</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Catalog Health</span>
              <Box className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.activeProducts}</div>
            <div className="mt-1 flex items-center gap-1 text-xs text-amber-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{stats.lowStockCount} low stock (&le; 10)</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Registered Customers</span>
              <Users className="h-4 w-4 text-violet-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{stats.totalCustomers}</div>
            <div className="mt-1 text-xs text-slate-500">Role: standard users</div>
          </div>
        </div>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            onClick={() => setTab('products')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === 'products' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Product Management ({products.length})
          </button>
          <button
            onClick={() => setTab('orders')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === 'orders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Order Fulfillment ({orders.length})
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
          {tab === 'orders' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="packed">Packed</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'products' ? 'Filter SKU or name...' : 'Order #, customer, tracking...'}
              className="rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Filter
          </button>
        </form>
      </div>

      {/* Table Content */}
      {tab === 'products' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((prod) => (
                <tr key={prod.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={prod.image_url}
                        alt={prod.name}
                        className="h-10 w-10 rounded-lg bg-slate-900 object-cover"
                      />
                      <div>
                        <div className="font-semibold text-slate-900">{prod.name}</div>
                        {prod.featured && (
                          <span className="text-[11px] font-semibold text-indigo-600">Featured</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{prod.sku}</td>
                  <td className="px-4 py-3 text-slate-600">{prod.category}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{formatINR(prod.price)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-semibold ${
                        prod.stock === 0
                          ? 'text-rose-600'
                          : prod.stock <= 10
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      }`}
                    >
                      {prod.stock}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        prod.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {prod.is_active ? 'Active' : 'Archived'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setIsNewProduct(false);
                          setEditingProduct({ ...prod });
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        title="Edit product"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(prod)}
                        className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete or archive product"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tracking</th>
                <th className="px-4 py-3">Placed</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">{ord.order_number}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{ord.shipping_name}</div>
                    <div className="text-xs text-slate-500">{ord.shipping_email}</div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{formatINR(ord.total)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(
                        ord.status
                      )}`}
                    >
                      {ord.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {ord.tracking_number || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(ord.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openManageOrder(ord)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600 cursor-pointer"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      <span>Update Status</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Product Create/Edit Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <button
              onClick={() => setEditingProduct(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="text-lg font-bold text-slate-900">
              {isNewProduct ? 'Add New Product' : `Edit ${editingProduct.name}`}
            </h2>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-3.5 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">SKU</label>
                  <input
                    required
                    value={editingProduct.sku || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Category</label>
                  <input
                    required
                    value={editingProduct.category || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Product Name</label>
                <input
                  required
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Description</label>
                <textarea
                  required
                  rows={3}
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Price (₹ INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editingProduct.price ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Stock Quantity</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingProduct.stock ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Product Artwork</label>
                <select
                  value={editingProduct.image_url || '/images/hub.svg'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, image_url: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                >
                  {IMAGE_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label} ({preset.value})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.featured)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, featured: e.target.checked })}
                  />
                  <span>Featured Product</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_active !== false}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_active: e.target.checked })}
                  />
                  <span>Active in Storefront</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  {isNewProduct ? 'Create Product' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Order Status Modal */}
      {managingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <button
              onClick={() => setManagingOrder(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="text-lg font-bold text-slate-900">
              Update Order <span className="font-mono text-indigo-600">{managingOrder.order_number}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Customer: {managingOrder.shipping_name} ({managingOrder.shipping_email}) &middot; Total:{' '}
              {formatINR(managingOrder.total)}
            </p>

            <form onSubmit={handleUpdateOrderStatus} className="mt-4 space-y-3.5 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Fulfillment Status</label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                >
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="packed">Packed</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled (restores stock)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tracking Number (auto-generated on Shipped if blank)
                </label>
                <input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="TRK-NV-1234567"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Timeline Audit Note</label>
                <textarea
                  rows={2}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional note shown on customer order tracking timeline..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <div className="mb-1.5 text-xs font-bold text-slate-600">Order History</div>
                <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs text-slate-600">
                  {managingOrder.history?.map((h) => (
                    <div key={h.id}>
                      <span className="font-semibold capitalize text-slate-900">{h.status}</span>:{' '}
                      {h.note}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManagingOrder(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Save Status Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
