# NovaMart — Full-Stack E-Commerce Web Application

A full-stack E-Commerce Web Application with a product catalog, persistent shopping cart, atomic checkout, role-based access control (`admin` / `user`), live order tracking timeline, backend REST APIs, and PostgreSQL integration.

## Features

- **Product Catalog & Storefront**: Category filtering, live search, sorting (`featured`, `price_asc`, `price_desc`, `newest`, `name_asc`), real-time stock indicators, and quick-view product details.
- **Shopping Cart & Atomic Checkout**: Guest cart (persisted in `localStorage` and merged automatically upon login) + PostgreSQL-backed user cart, Indian Rupee (`₹ INR`) pricing, free shipping threshold (`₹2,999+`), 18% GST calculation, UPI / Card / Cash on Delivery checkout, and transactional stock reservation (`FOR UPDATE` + atomic decrement).
- **Authentication & Role-Based Access Control (RBAC)**: JWT-based authentication (`httpOnly` cookie + Bearer token) with `bcryptjs` password hashing and `user` / `admin` roles enforced by Express middleware.
- **Order Tracking**: Customer "My Orders" history, public/authenticated order tracker (`/api/orders/track/:orderNumber`), visual 5-stage fulfillment stepper (`pending` → `confirmed` → `packed` → `shipped` → `delivered`), tracking numbers, and timestamped audit history (`order_status_history`).
- **Admin Console**: KPI metrics, full Product Management CRUD (with automatic archiving if referenced by past orders), and Order Management (status transitions, tracking number assignment, and stock restoration on cancellation).
- **PostgreSQL Integration**: Uses standard PostgreSQL SQL (`server/db/schema.sql`) via `pg` when `DATABASE_URL` is configured, or automatically runs local embedded PostgreSQL (`@electric-sql/pglite` persisted at `./data/pgdata`) with zero external setup.

## Demo Credentials

- **Admin**: `admin@novamart.local` / `Admin@123`
- **Customer**: `alex@novamart.local` / `User@123`

## Quick Start

```bash
npm install
npm run build
npm start
```

Then open `http://localhost:3000`.

### Scripts

- `npm run dev` — Run backend API (`tsx watch`) and Vite dev server concurrently
- `npm run build` — Build frontend (`dist/client`) and backend (`dist/server`)
- `npm start` — Start the production Express server serving API + frontend on `http://localhost:3000`
- `npm test` — Run backend API & PostgreSQL integration tests

## Key API Endpoints

- `GET /api/health` — Database & server health check
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/products`, `GET /api/products/categories`, `GET /api/products/:id`
- `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` *(Admin)*
- `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:productId`, `DELETE /api/cart/items/:productId`, `POST /api/cart/merge`
- `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `GET /api/orders/track/:orderNumber`, `POST /api/orders/:id/cancel`
- `PATCH /api/orders/:id/status`, `GET /api/admin/stats` *(Admin)*
