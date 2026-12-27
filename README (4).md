# Still Form Studio — custom storefront + backend foundation

A custom Next.js + TypeScript storefront for Still Form Studio, now extended with a PostgreSQL database, Prisma data layer, server-side catalogue/order APIs, and a lightweight private admin dashboard.

## Stack

- Next.js App Router + React + TypeScript
- PostgreSQL
- Prisma ORM
- Zod request validation
- Custom storefront UI and client-side bag persistence

## Requirements

- Node.js 20.19+, 22.12+, or 24+
- PostgreSQL 14 or newer (local or managed)
- npm

## 1. Install and configure

```bash
cp .env.example .env
```

Edit `.env` and set `DATABASE_URL` to your PostgreSQL database. For local PostgreSQL, create a database named `still_form_studio` first. Then install dependencies and generate the Prisma client:

```bash
npm install
```

Generate a strong admin token, for example:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Put the generated value into `ADMIN_API_TOKEN` in `.env`. Never commit `.env`, expose this token through a `NEXT_PUBLIC_` variable, or share it with customers.

## 2. Create the database tables and sample catalogue

For a local development database:

```bash
npm run db:push
npm run db:seed
```

The seed command imports the existing sample catalogue (4 sample products and 47 sample variants) into PostgreSQL. All prices, photos, SKUs, variant availability and products are placeholders for development. Replace them with your approved Qikink catalogue before accepting customer orders.

For a migration-based workflow, use `npm run db:migrate -- --name init` instead of `db:push` when setting up a fresh development database. Commit the generated `prisma/migrations` files, then run `npm run db:deploy` in production. Do not use `db:push` as your production schema migration process.

Optional database browser:

```bash
npm run db:studio
```

## 3. Start the website

```bash
npm run dev
```

Open:

- Storefront: http://localhost:3000
- Admin dashboard: http://localhost:3000/admin
- Product API: http://localhost:3000/api/products

The storefront reads active catalogue items from PostgreSQL after the database has been configured. If the database is not yet reachable, the homepage falls back to the original sample catalogue so the design can still be previewed. API endpoints return a database error instead of silently serving sample data.

## Database model

The Prisma 7 schema is in `prisma/schema.prisma` and contains:

- `Product`: catalogue entry, price, category, images metadata, sizes, colours, visibility and featured state.
- `ProductImage`: ordered gallery images for a product.
- `ProductVariant`: unique SKU, size, colour, optional price override, optional stock quantity and availability.
- `Customer`: customer name, normalized email and phone.
- `Order`: customer and shipping snapshots, payment method/status, order status, totals, Qikink/payment references and stock-release tracking.
- `OrderItem`: immutable product/SKU/variant/price/quantity snapshots for each order line.

Prices are stored as integer INR amounts (rupees), not floating-point values.

## API routes

Public:

- `GET /api/products` — active products with images and variants.
- `GET /api/products/:slug` — one active product with images and variants.
- `POST /api/orders` — validated pending-order creation. Recalculates price from PostgreSQL, validates variant availability and reserves finite stock quantities inside a database transaction.

Admin (requires `Authorization: Bearer <ADMIN_API_TOKEN>`):

- `GET /api/admin/products` — all products and variants.
- `POST /api/admin/products` — create product with images and variants.
- `PATCH /api/admin/products/:id` — update product copy, base price, visibility and featured status.
- `GET /api/admin/orders` — latest 100 orders and their line items.
- `PATCH /api/admin/orders/:id` — update order/payment status and record Qikink/payment references. Cancelling an order or marking payment failed releases its finite stock reservation once.

The `/admin` page is a simple internal dashboard to log in with the admin API token, view products/orders, hide or publish products, and update order status. This shared-token gate is a development foundation, not a complete production identity system. Before public launch, replace it with individual admin accounts, secure server-side sessions, CSRF protections, rate limits and an audit log.

## Order and payment safety

`STORE_ORDERS_ENABLED`, `PREPAID_ORDERS_ENABLED` and `COD_ORDERS_ENABLED` are all `false` by default. Leave them disabled until the relevant checkout and fulfilment path has been completed and tested. The matching payment-method flag must also be enabled for the order API to accept that method:

1. A payment gateway is connected and payment status is verified server-side using signed webhooks.
2. Shipping charges, serviceable PIN codes, address validation and customer notifications are configured.
3. Qikink API credentials and exact custom-order payloads are confirmed with Qikink.
4. Prepaid and COD flows, cancellations, failed payments, refunds and stock restoration are tested end-to-end.

The order API only creates an internal pending record; it does not charge a customer, create a Qikink fulfilment order, or confirm an order as paid. It should not be enabled for a live store until the payment and fulfilment workflows are in place. Configure `SHIPPING_FEE_INR` and `FREE_SHIPPING_THRESHOLD_INR` on the server.

## Prisma 7 implementation notes

This project uses Prisma ORM 7.10+ with the PostgreSQL driver adapter (`@prisma/adapter-pg`) and a generated client in `generated/prisma`. Prisma 7 requires the adapter and the database URL is configured in `prisma7.config.ts`; the generated Prisma client is imported from `@/generated/prisma/client`. Node.js 20.19 or newer is required by the selected Prisma 7 setup.

## Qikink and payment credentials

The following environment variables are reserved for later server-side integrations:

```env
QIKINK_CLIENT_ID=
QIKINK_CLIENT_SECRET=
PAYMENT_GATEWAY_KEY_ID=
PAYMENT_GATEWAY_KEY_SECRET=
```

Never expose credentials through browser JavaScript or variables prefixed with `NEXT_PUBLIC_`. The exact Qikink API authentication, endpoints, order payload, COD rules and webhook/response behaviour must be verified against your Qikink account documentation before an adapter is written.

## Useful scripts

```bash
npm run dev          # development server
npm run typecheck    # TypeScript validation
npm run build        # production build
npm start            # serve production build
npm run db:generate  # generate Prisma client
npm run db:push      # sync schema to local development database
npm run db:seed      # insert/update sample product catalogue
npm run db:studio    # open Prisma Studio
npm run db:deploy    # apply committed migrations in production
```

## Project structure

```text
app/
  admin/page.tsx
  api/
    admin/products/...
    admin/orders/...
    products/...
    orders/route.ts
  products/[slug]/page.tsx
  page.tsx
components/
  admin-dashboard.tsx
  product-detail.tsx
  storefront.tsx
lib/
  admin-auth.ts
  cart.ts
  catalog.ts
  prisma.ts
  products.ts
prisma/
  schema.prisma
  seed.ts
prisma7.config.ts
.env.example
```
