export type UserRole = 'user' | 'admin';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  image_url: string;
  featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CategorySummary {
  name: string;
  count: number;
}

export interface CartItem {
  id?: number;
  productId: number;
  quantity: number;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  imageUrl: string;
  isActive?: boolean;
}

export interface CartSummary {
  itemCount: number;
  subtotal: number;
  tax: number;
  shippingFee: number;
  total: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  image_url?: string | null;
}

export interface OrderStatusHistory {
  id: number;
  order_id: number;
  status: OrderStatus;
  note: string;
  changed_by: number | null;
  changed_by_name: string | null;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number;
  status: OrderStatus;
  subtotal: number;
  tax: number;
  shipping_fee: number;
  total: number;
  shipping_name: string;
  shipping_email: string;
  shipping_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_postal_code: string;
  shipping_country: string;
  payment_method: string;
  tracking_number: string | null;
  created_at: string;
  updated_at: string;
  customer_name?: string;
  customer_email?: string;
  item_count?: number;
  items?: OrderItem[];
  history?: OrderStatusHistory[];
}

export interface AdminStats {
  totalRevenue: number;
  totalOrders: number;
  activeOrders: number;
  activeProducts: number;
  lowStockCount: number;
  totalCustomers: number;
  ordersByStatus: Array<{ status: string; count: number }>;
  lowStockProducts: Array<{
    id: number;
    sku: string;
    name: string;
    stock: number;
    category: string;
  }>;
}
