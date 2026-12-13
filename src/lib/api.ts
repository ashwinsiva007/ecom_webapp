import type { AdminStats, CartItem, CartSummary, CategorySummary, Order, OrderStatus, Product, User } from '../types';

const TOKEN_KEY = 'novamart_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include'
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () => apiFetch<{ status: string; database: string }>('/api/health'),

  // Auth
  me: () => apiFetch<{ user: User | null }>('/api/auth/me'),
  login: async (email: string, password: string) => {
    const res = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setStoredToken(res.token);
    return res;
  },
  register: async (name: string, email: string, password: string) => {
    const res = await apiFetch<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password })
    });
    setStoredToken(res.token);
    return res;
  },
  logout: async () => {
    await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setStoredToken(null);
  },

  // Products
  getCategories: () => apiFetch<{ categories: CategorySummary[] }>('/api/products/categories'),
  getProducts: (params?: {
    search?: string;
    category?: string;
    sort?: string;
    includeInactive?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.includeInactive) qs.set('includeInactive', 'true');
    const query = qs.toString();
    return apiFetch<{ products: Product[] }>(`/api/products${query ? `?${query}` : ''}`);
  },
  createProduct: (payload: {
    sku: string;
    name: string;
    description: string;
    category: string;
    price: number;
    stock: number;
    image_url: string;
    featured: boolean;
    is_active: boolean;
  }) =>
    apiFetch<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateProduct: (id: number, payload: Partial<Product>) =>
    apiFetch<{ product: Product }>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteProduct: (id: number) =>
    apiFetch<{ deleted: boolean; archived: boolean; message?: string }>(`/api/products/${id}`, {
      method: 'DELETE'
    }),

  // Cart
  getCart: () => apiFetch<{ items: CartItem[]; summary: CartSummary }>('/api/cart'),
  addCartItem: (productId: number, quantity = 1) =>
    apiFetch<{ items: CartItem[]; summary: CartSummary }>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity })
    }),
  updateCartItem: (productId: number, quantity: number) =>
    apiFetch<{ items: CartItem[]; summary: CartSummary }>(`/api/cart/items/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity })
    }),
  removeCartItem: (productId: number) =>
    apiFetch<{ items: CartItem[]; summary: CartSummary }>(`/api/cart/items/${productId}`, {
      method: 'DELETE'
    }),
  mergeCart: (items: Array<{ productId: number; quantity: number }>) =>
    apiFetch<{ items: CartItem[]; summary: CartSummary }>('/api/cart/merge', {
      method: 'POST',
      body: JSON.stringify({ items })
    }),

  // Orders
  checkout: (payload: {
    shippingName: string;
    shippingEmail: string;
    shippingPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingPostalCode: string;
    shippingCountry: string;
    paymentMethod: 'UPI (GPay / PhonePe / Paytm)' | 'Credit / Debit Card' | 'Cash on Delivery';
  }) =>
    apiFetch<{ order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getOrders: (params?: { scope?: 'all'; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const query = qs.toString();
    return apiFetch<{ orders: Order[] }>(`/api/orders${query ? `?${query}` : ''}`);
  },
  getOrder: (id: number) => apiFetch<{ order: Order }>(`/api/orders/${id}`),
  trackOrder: (orderNumber: string, email?: string) => {
    const qs = email ? `?email=${encodeURIComponent(email)}` : '';
    return apiFetch<{ order: Order }>(`/api/orders/track/${encodeURIComponent(orderNumber)}${qs}`);
  },
  updateOrderStatus: (id: number, payload: { status: OrderStatus; note?: string; trackingNumber?: string }) =>
    apiFetch<{ order: Order }>(`/api/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),
  cancelOrder: (id: number) =>
    apiFetch<{ order: Order }>(`/api/orders/${id}/cancel`, {
      method: 'POST'
    }),

  // Admin
  getAdminStats: () => apiFetch<AdminStats>('/api/admin/stats')
};
