export type UserRole = 'user' | 'admin';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'delivered'
];

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface ProductRow {
  id: number;
  sku: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: string | number;
  stock: number;
  image_url: string;
  featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderRow {
  id: number;
  order_number: string;
  user_id: number;
  status: OrderStatus;
  subtotal: string | number;
  tax: string | number;
  shipping_fee: string | number;
  total: string | number;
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
}
