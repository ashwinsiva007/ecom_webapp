import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Package,
  PackageCheck,
  PackageSearch,
  Truck,
  XCircle
} from 'lucide-react';
import { api } from '../lib/api';
import { formatINR } from '../lib/currency';
import type { Order, OrderStatus, User } from '../types';

const STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'pending', label: 'Pending' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'packed', label: 'Packed' },
  { status: 'shipped', label: 'Shipped' },
  { status: 'delivered', label: 'Delivered' }
];

export function statusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'confirmed':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'packed':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'shipped':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    case 'delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
}

export function OrderTimelineCard({
  order,
  onCancel
}: {
  order: Order;
  onCancel?: (orderId: number) => Promise<void>;
}) {
  const [cancelling, setCancelling] = useState(false);
  const currentStepIndex = STEPS.findIndex((s) => s.status === order.status);
  const canCancel =
    onCancel && (order.status === 'pending' || order.status === 'confirmed');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-lg font-bold text-slate-900">{order.order_number}</span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(
                order.status
              )}`}
            >
              {order.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Placed on {new Date(order.created_at).toLocaleString()} &middot; Payment: {order.payment_method}
          </p>
          {order.tracking_number && (
            <p className="mt-1 text-xs font-medium text-indigo-700">
              Tracking Number: <span className="font-mono font-bold">{order.tracking_number}</span>
            </p>
          )}
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-500">Order Total</div>
          <div className="text-xl font-bold text-slate-900">{formatINR(order.total)}</div>
          {canCancel && (
            <button
              disabled={cancelling}
              onClick={async () => {
                setCancelling(true);
                try {
                  await onCancel(order.id);
                } finally {
                  setCancelling(false);
                }
              }}
              className="mt-2 rounded-lg border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
            >
              {cancelling ? 'Cancelling...' : 'Cancel Order'}
            </button>
          )}
        </div>
      </div>

      {/* Progress Stepper */}
      {order.status === 'cancelled' ? (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>This order was cancelled and reserved product inventory was restored.</span>
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-2">
          {STEPS.map((step, idx) => {
            const completed = currentStepIndex >= idx;
            const isCurrent = currentStepIndex === idx;
            const Icon =
              idx === 0
                ? Clock
                : idx === 1
                  ? CheckCircle2
                  : idx === 2
                    ? Package
                    : idx === 3
                      ? Truck
                      : PackageCheck;

            return (
              <div key={step.status} className="flex flex-col items-center text-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                    completed
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-400'
                  } ${isCurrent ? 'ring-4 ring-indigo-100' : ''}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span
                  className={`mt-2 text-xs font-semibold ${
                    completed ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Line Items + Shipping */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">Items Ordered</h4>
          <div className="space-y-2.5">
            {order.items?.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  {item.image_url && (
                    <img
                      src={item.image_url}
                      alt={item.product_name}
                      className="h-10 w-10 rounded-lg bg-slate-900 object-cover"
                    />
                  )}
                  <div>
                    <div className="font-semibold text-slate-900">{item.product_name}</div>
                    <div className="text-xs text-slate-500">
                      {item.quantity} &times; {formatINR(item.unit_price)} ({item.product_sku})
                    </div>
                  </div>
                </div>
                <span className="font-semibold text-slate-900">{formatINR(item.line_total)}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            Shipping &amp; Tracking History
          </h4>
          <div className="mb-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
            <div className="font-semibold text-slate-900">{order.shipping_name}</div>
            <div>
              {order.shipping_address}, {order.shipping_city} {order.shipping_postal_code},{' '}
              {order.shipping_country}
            </div>
            <div>
              {order.shipping_email} &middot; {order.shipping_phone}
            </div>
          </div>

          <div className="space-y-2.5 border-l-2 border-slate-200 pl-3.5">
            {order.history?.map((event) => (
              <div key={event.id} className="relative text-xs">
                <span className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full bg-indigo-600 ring-2 ring-white" />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold capitalize text-slate-900">{event.status}</span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(event.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-600">{event.note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface OrdersViewProps {
  mode: 'orders' | 'track';
  user: User | null;
  initialTrackOrderNumber?: string;
  onRequireAuth: () => void;
}

export function OrdersView({ mode, user, initialTrackOrderNumber, onRequireAuth }: OrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Public / Quick tracker form
  const [trackNumber, setTrackNumber] = useState(initialTrackOrderNumber || 'ORD-2026-1001');
  const [trackEmail, setTrackEmail] = useState(user?.email || 'alex@novamart.local');

  const loadMyOrders = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getOrders();
      setOrders(res.orders);
      if (res.orders.length > 0) {
        const firstId = selectedOrder?.id ?? res.orders[0].id;
        const detail = await api.getOrder(firstId);
        setSelectedOrder(detail.order);
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'orders' && user) {
      loadMyOrders();
    }
  }, [mode, user?.id]);

  useEffect(() => {
    if (initialTrackOrderNumber && mode === 'track') {
      setTrackNumber(initialTrackOrderNumber);
      void lookupOrder(initialTrackOrderNumber, user?.email);
    }
  }, [initialTrackOrderNumber, mode]);

  const lookupOrder = async (num: string, email?: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.trackOrder(num.trim(), email?.trim());
      setSelectedOrder(res.order);
    } catch (err) {
      setSelectedOrder(null);
      setError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setLoading(false);
    }
  };

  const handleTrackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await lookupOrder(trackNumber, trackEmail);
  };

  const handleCancelOrder = async (orderId: number) => {
    const res = await api.cancelOrder(orderId);
    setSelectedOrder(res.order);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: res.order.status } : o)));
  };

  if (mode === 'track') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <PackageSearch className="h-6 w-6 text-indigo-600" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">Live Order Tracking</h1>
              <p className="text-sm text-slate-500">
                Enter an order number and checkout email (try seeded{' '}
                <span className="font-mono font-semibold text-slate-700">ORD-2026-1001</span> with{' '}
                <span className="font-mono text-slate-700">alex@novamart.local</span>).
              </p>
            </div>
          </div>

          <form onSubmit={handleTrackSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={trackNumber}
              onChange={(e) => setTrackNumber(e.target.value)}
              placeholder="Order Number (e.g. ORD-2026-1001)"
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono outline-none focus:border-indigo-500"
            />
            <input
              type="email"
              value={trackEmail}
              onChange={(e) => setTrackEmail(e.target.value)}
              placeholder="Checkout Email Address"
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Searching...' : 'Track Order'}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}
        </div>

        {selectedOrder && (
          <OrderTimelineCard
            order={selectedOrder}
            onCancel={user ? handleCancelOrder : undefined}
          />
        )}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-lg font-bold text-slate-900">Sign in to view your order history</h2>
        <p className="mt-1 text-sm text-slate-500">
          Access past purchases, invoices, and live fulfillment timelines.
        </p>
        <button
          onClick={onRequireAuth}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
          <p className="text-sm text-slate-500">Select an order below to inspect its real-time status timeline.</p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 font-semibold text-slate-900">You have no orders yet</p>
          <p className="mt-1 text-sm text-slate-500">Explore the catalog and complete checkout to track an order.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-1">
            {orders.map((ord) => {
              const active = selectedOrder?.id === ord.id;
              return (
                <button
                  key={ord.id}
                  onClick={async () => {
                    const detail = await api.getOrder(ord.id);
                    setSelectedOrder(detail.order);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">{ord.order_number}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(
                        ord.status
                      )}`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span>{new Date(ord.created_at).toLocaleDateString()}</span>
                    <span className="font-semibold text-slate-900">{formatINR(ord.total)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-2">
            {selectedOrder && <OrderTimelineCard order={selectedOrder} onCancel={handleCancelOrder} />}
          </div>
        </div>
      )}
    </div>
  );
}
