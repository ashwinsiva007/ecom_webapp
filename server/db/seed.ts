import bcrypt from 'bcryptjs';
import type { DatabaseClient } from './client.js';

interface SeedProduct {
  sku: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  image_url: string;
  featured: boolean;
}

export const SEED_PRODUCTS: SeedProduct[] = [
  {
    sku: 'NM-AUD-101',
    name: 'Aether Studio ANC Headphones',
    slug: 'aether-studio-anc-headphones',
    description:
      'Reference-grade wireless over-ear headphones featuring adaptive active noise cancellation, 40mm planar drivers, and 45-hour battery life.',
    category: 'Audio',
    price: 14999.0,
    stock: 24,
    image_url: '/images/headphones.svg',
    featured: true
  },
  {
    sku: 'NM-AUD-102',
    name: 'Pulse Acoustic Portable Speaker',
    slug: 'pulse-acoustic-portable-speaker',
    description:
      '360-degree spatial Bluetooth speaker with anodized aluminum grille, IP67 waterproofing, and USB-C fast charging.',
    category: 'Audio',
    price: 7499.0,
    stock: 18,
    image_url: '/images/speaker.svg',
    featured: false
  },
  {
    sku: 'NM-WRK-201',
    name: 'Keycraft Pro 75% Mechanical Keyboard',
    slug: 'keycraft-pro-75-mechanical-keyboard',
    description:
      'Gasket-mounted aluminum mechanical keyboard with hot-swappable tactile switches, PBT keycaps, and tri-mode wireless connectivity.',
    category: 'Workspace',
    price: 9999.0,
    stock: 15,
    image_url: '/images/keyboard.svg',
    featured: true
  },
  {
    sku: 'NM-WRK-202',
    name: 'Lumina Precision Wireless Mouse',
    slug: 'lumina-precision-wireless-mouse',
    description:
      'Ergonomic magnesium-alloy mouse with 26,000 DPI optical sensor, magnetic charging dock, and silent micro-switches.',
    category: 'Workspace',
    price: 4999.0,
    stock: 32,
    image_url: '/images/mouse.svg',
    featured: false
  },
  {
    sku: 'NM-WRK-203',
    name: 'Halo Linear Desk Monitor Light Bar',
    slug: 'halo-linear-desk-monitor-light-bar',
    description:
      'Asymmetric optical LED bar that illuminates your workspace without screen glare, paired with a wireless rotary dimmer puck.',
    category: 'Workspace',
    price: 3499.0,
    stock: 21,
    image_url: '/images/lightbar.svg',
    featured: false
  },
  {
    sku: 'NM-WRB-301',
    name: 'Chrono S2 Sapphire Smartwatch',
    slug: 'chrono-s2-sapphire-smartwatch',
    description:
      'AMOLED titanium smartwatch with dual-band GPS, continuous heart-rate variability tracking, and 10-day battery endurance.',
    category: 'Wearables',
    price: 18999.0,
    stock: 11,
    image_url: '/images/watch.svg',
    featured: true
  },
  {
    sku: 'NM-WRB-302',
    name: 'Stride Titanium Smart Ring',
    slug: 'stride-titanium-smart-ring',
    description:
      'Ultra-lightweight sleep and recovery tracker crafted from Grade-5 titanium with 7-day charge and 100m water resistance.',
    category: 'Wearables',
    price: 12999.0,
    stock: 7,
    image_url: '/images/ring.svg',
    featured: false
  },
  {
    sku: 'NM-ACC-401',
    name: 'VoltDock 140W GaN Charging Station',
    slug: 'voltdock-140w-gan-charging-station',
    description:
      'Compact 4-port USB-C GaN desktop power hub capable of simultaneously fast-charging a laptop, tablet, and phone.',
    category: 'Accessories',
    price: 4499.0,
    stock: 40,
    image_url: '/images/charger.svg',
    featured: true
  },
  {
    sku: 'NM-ACC-402',
    name: 'Nomad Wool & Leather Tech Sleeve',
    slug: 'nomad-wool-leather-tech-sleeve',
    description:
      'Padded 14-inch laptop sleeve crafted from full-grain vegetable-tanned leather and merino felt with magnetic accessory pocket.',
    category: 'Accessories',
    price: 2999.0,
    stock: 27,
    image_url: '/images/sleeve.svg',
    featured: false
  },
  {
    sku: 'NM-ACC-403',
    name: 'Orbit 11-in-1 Thunderbolt Hub',
    slug: 'orbit-11-in-1-thunderbolt-hub',
    description:
      'CNC-machined dock delivering dual 4K60 HDMI, 2.5Gb Ethernet, SD UHS-II reader, and 100W power delivery over one cable.',
    category: 'Accessories',
    price: 8499.0,
    stock: 4,
    image_url: '/images/hub.svg',
    featured: false
  }
];

export async function seedDatabase(db: DatabaseClient): Promise<void> {
  const existingUsers = await db.query<{ count: string | number }>('SELECT COUNT(*) AS count FROM users');
  const userCount = Number(existingUsers.rows[0]?.count ?? 0);

  let adminId: number;
  let customerId: number;

  if (userCount === 0) {
    const adminHash = await bcrypt.hash('Admin@123', 10);
    const userHash = await bcrypt.hash('User@123', 10);

    const adminRes = await db.query<{ id: number }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id`,
      ['NovaMart Admin', 'admin@novamart.local', adminHash]
    );
    adminId = adminRes.rows[0].id;

    const userRes = await db.query<{ id: number }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'user')
       RETURNING id`,
      ['Alex Rivera', 'alex@novamart.local', userHash]
    );
    customerId = userRes.rows[0].id;
  } else {
    const adminRow = await db.query<{ id: number }>("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
    const userRow = await db.query<{ id: number }>("SELECT id FROM users WHERE role = 'user' ORDER BY id LIMIT 1");
    adminId = adminRow.rows[0]?.id ?? 1;
    customerId = userRow.rows[0]?.id ?? adminId;
  }

  const existingProducts = await db.query<{ count: string | number }>('SELECT COUNT(*) AS count FROM products');
  const productCount = Number(existingProducts.rows[0]?.count ?? 0);

  if (productCount === 0) {
    for (const p of SEED_PRODUCTS) {
      await db.query(
        `INSERT INTO products (sku, name, slug, description, category, price, stock, image_url, featured, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)`,
        [p.sku, p.name, p.slug, p.description, p.category, p.price, p.stock, p.image_url, p.featured]
      );
    }
  }

  const existingOrders = await db.query<{ count: string | number }>('SELECT COUNT(*) AS count FROM orders');
  const orderCount = Number(existingOrders.rows[0]?.count ?? 0);

  if (orderCount === 0) {
    const p1 = await db.query<{ id: number; name: string; sku: string; price: string }>(
      'SELECT id, name, sku, price FROM products WHERE sku = $1',
      ['NM-AUD-101']
    );
    const p2 = await db.query<{ id: number; name: string; sku: string; price: string }>(
      'SELECT id, name, sku, price FROM products WHERE sku = $1',
      ['NM-ACC-401']
    );
    const p3 = await db.query<{ id: number; name: string; sku: string; price: string }>(
      'SELECT id, name, sku, price FROM products WHERE sku = $1',
      ['NM-WRK-201']
    );

    if (p1.rows[0] && p2.rows[0]) {
      const item1 = p1.rows[0];
      const item2 = p2.rows[0];
      const subtotal = Number(item1.price) + Number(item2.price);
      const tax = Number((subtotal * 0.18).toFixed(2));
      const shippingFee = 0;
      const total = Number((subtotal + tax + shippingFee).toFixed(2));

      const ord1 = await db.query<{ id: number }>(
        `INSERT INTO orders (
           order_number, user_id, status, subtotal, tax, shipping_fee, total,
           shipping_name, shipping_email, shipping_phone, shipping_address,
           shipping_city, shipping_postal_code, shipping_country, payment_method, tracking_number
         ) VALUES (
           'ORD-2026-1001', $1, 'shipped', $2, $3, $4, $5,
           'Alex Rivera', 'alex@novamart.local', '+91-98765-43210', '42, 100 Feet Road, Indiranagar',
           'Bengaluru', '560038', 'India', 'Credit / Debit Card', 'TRK-NV-8849201'
         ) RETURNING id`,
        [customerId, subtotal, tax, shippingFee, total]
      );
      const ord1Id = ord1.rows[0].id;

      await db.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_sku, unit_price, quantity, line_total)
         VALUES ($1, $2, $3, $4, $5, 1, $5), ($1, $6, $7, $8, $9, 1, $9)`,
        [ord1Id, item1.id, item1.name, item1.sku, item1.price, item2.id, item2.name, item2.sku, item2.price]
      );

      await db.query(
        `INSERT INTO order_status_history (order_id, status, note, changed_by)
         VALUES
           ($1, 'pending', 'Order placed via online checkout.', $2),
           ($1, 'confirmed', 'Payment verified and inventory reserved.', $3),
           ($1, 'packed', 'Items inspected and sealed at Bengaluru fulfillment center.', $3),
           ($1, 'shipped', 'Handed off to BlueDart NovaExpress courier (Tracking: TRK-NV-8849201).', $3)`,
        [ord1Id, customerId, adminId]
      );
    }

    if (p3.rows[0]) {
      const item3 = p3.rows[0];
      const subtotal = Number(item3.price);
      const tax = Number((subtotal * 0.18).toFixed(2));
      const shippingFee = 0;
      const total = Number((subtotal + tax + shippingFee).toFixed(2));

      const ord2 = await db.query<{ id: number }>(
        `INSERT INTO orders (
           order_number, user_id, status, subtotal, tax, shipping_fee, total,
           shipping_name, shipping_email, shipping_phone, shipping_address,
           shipping_city, shipping_postal_code, shipping_country, payment_method, tracking_number
         ) VALUES (
           'ORD-2026-1000', $1, 'delivered', $2, $3, $4, $5,
           'Alex Rivera', 'alex@novamart.local', '+91-98765-43210', '42, 100 Feet Road, Indiranagar',
           'Bengaluru', '560038', 'India', 'UPI (GPay / PhonePe / Paytm)', 'TRK-NV-7710452'
         ) RETURNING id`,
        [customerId, subtotal, tax, shippingFee, total]
      );
      const ord2Id = ord2.rows[0].id;

      await db.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_sku, unit_price, quantity, line_total)
         VALUES ($1, $2, $3, $4, $5, 1, $5)`,
        [ord2Id, item3.id, item3.name, item3.sku, item3.price]
      );

      await db.query(
        `INSERT INTO order_status_history (order_id, status, note, changed_by)
         VALUES
           ($1, 'pending', 'Order placed via online checkout.', $2),
           ($1, 'confirmed', 'Payment verified and inventory reserved.', $3),
           ($1, 'packed', 'Package prepared for dispatch.', $3),
           ($1, 'shipped', 'Dispatched via NovaExpress courier (Tracking: TRK-NV-7710452).', $3),
           ($1, 'delivered', 'Delivered and signed at front desk.', $3)`,
        [ord2Id, customerId, adminId]
      );
    }
  }
}
