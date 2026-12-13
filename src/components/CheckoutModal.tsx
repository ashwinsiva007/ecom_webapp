import { useState, type FormEvent } from 'react';
import { CheckCircle2, CreditCard, Lock, Truck, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatINR } from '../lib/currency';
import type { CartItem, CartSummary, Order, User } from '../types';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  items: CartItem[];
  summary: CartSummary;
  onRequireAuth: () => void;
  onOrderCreated: (order: Order) => Promise<void> | void;
  onTrackCreatedOrder: (order: Order) => void;
}

export function CheckoutModal({
  open,
  onClose,
  user,
  items,
  summary,
  onRequireAuth,
  onOrderCreated,
  onTrackCreatedOrder
}: CheckoutModalProps) {
  const [shippingName, setShippingName] = useState(user?.name || '');
  const [shippingEmail, setShippingEmail] = useState(user?.email || '');
  const [shippingPhone, setShippingPhone] = useState('+91-98765-43210');
  const [shippingAddress, setShippingAddress] = useState('42, 100 Feet Road, Indiranagar');
  const [shippingCity, setShippingCity] = useState('Bengaluru');
  const [shippingPostalCode, setShippingPostalCode] = useState('560038');
  const [shippingCountry, setShippingCountry] = useState('India');
  const [paymentMethod, setPaymentMethod] = useState<
    'UPI (GPay / PhonePe / Paytm)' | 'Credit / Debit Card' | 'Cash on Delivery'
  >('UPI (GPay / PhonePe / Paytm)');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.checkout({
        shippingName: shippingName || user.name,
        shippingEmail: shippingEmail || user.email,
        shippingPhone,
        shippingAddress,
        shippingCity,
        shippingPostalCode,
        shippingCountry,
        paymentMethod
      });
      setConfirmedOrder(res.order);
      await onOrderCreated(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <button
          onClick={handleClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        {confirmedOrder ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-2xl font-bold text-slate-900">Order Placed Successfully!</h2>
            <p className="mt-1 text-sm text-slate-600">
              Order Number:{' '}
              <span className="font-mono font-bold text-indigo-600">{confirmedOrder.order_number}</span>
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Inventory has been atomically reserved in PostgreSQL. Total charged:{' '}
              <span className="font-semibold text-slate-900">{formatINR(confirmedOrder.total)}</span>
            </p>

            <div className="mx-auto mt-6 max-w-md rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm">
              <div className="font-semibold text-slate-800">Shipping To</div>
              <p className="mt-1 text-slate-600">
                {confirmedOrder.shipping_name} &middot; {confirmedOrder.shipping_phone}
              </p>
              <p className="text-slate-600">
                {confirmedOrder.shipping_address}, {confirmedOrder.shipping_city}{' '}
                {confirmedOrder.shipping_postal_code}, {confirmedOrder.shipping_country}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => {
                  const ord = confirmedOrder;
                  handleClose();
                  onTrackCreatedOrder(ord);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Truck className="h-4 w-4" />
                <span>Track Order Live</span>
              </button>
              <button
                onClick={handleClose}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        ) : (
          <div>
            <h2 className="text-xl font-bold text-slate-900">Secure Checkout</h2>
            <p className="mt-1 text-sm text-slate-500">
              Complete shipping and payment details to place your order.
            </p>

            {!user && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-center gap-2.5 text-sm text-amber-900">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Please sign in to place an order. Your cart items will stay intact.</span>
                </div>
                <button
                  onClick={onRequireAuth}
                  className="shrink-0 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-5">
              <form onSubmit={handleSubmit} className="space-y-4 md:col-span-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Recipient Name</label>
                    <input
                      required
                      value={shippingName || user?.name || ''}
                      onChange={(e) => setShippingName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Email</label>
                    <input
                      type="email"
                      required
                      value={shippingEmail || user?.email || ''}
                      onChange={(e) => setShippingEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Phone</label>
                    <input
                      required
                      value={shippingPhone}
                      onChange={(e) => setShippingPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Country</label>
                    <input
                      required
                      value={shippingCountry}
                      onChange={(e) => setShippingCountry(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Street Address</label>
                  <input
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">City</label>
                    <input
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">PIN Code</label>
                    <input
                      required
                      value={shippingPostalCode}
                      onChange={(e) => setShippingPostalCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">Payment Method</label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(['UPI (GPay / PhonePe / Paytm)', 'Credit / Debit Card', 'Cash on Delivery'] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                          paymentMethod === method
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>{method}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || items.length === 0}
                  className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Processing Order...' : `Place Order (${formatINR(summary.total)})`}
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 md:col-span-2">
                <h3 className="text-sm font-bold text-slate-900">Order Summary</h3>
                <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div key={item.productId} className="flex items-center justify-between text-xs">
                      <div className="pr-2">
                        <span className="font-semibold text-slate-800">{item.name}</span>
                        <span className="block text-slate-500">Qty: {item.quantity}</span>
                      </div>
                      <span className="font-semibold text-slate-900">
                        {formatINR(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{formatINR(summary.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST (18%)</span>
                    <span>{formatINR(summary.tax)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Shipping</span>
                    <span>{summary.shippingFee === 0 ? 'FREE' : formatINR(summary.shippingFee)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                    <span>Total</span>
                    <span>{formatINR(summary.total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
