# Still Form Studio — custom storefront + backend foundation

A custom Next.js + TypeScript storefront for Still Form Studio, with PostgreSQL, Prisma, server-side catalogue/order APIs, a lightweight private admin dashboard, and a Razorpay Standard Checkout integration.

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

The seed command imports all **151 products** from `data/master-catalogue.ts` into PostgreSQL as hidden draft listings. It preserves the supplied main category, subcategory, product name and Qikink supplier code. The source catalogue contains 79 supplier codes and 72 blank codes. The importer gives each item an internal Still Form product code and stable slug; it does not invent retail prices, photos, sizes, colours or variant SKUs. Those fields remain unconfigured and each imported item stays hidden until you complete its merchandising data. The four earlier demo products are removed by the seed script. Rerun `npm run db:push` after installing this update so the new catalogue columns are created, then run `npm run db:seed` to import the master list.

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
- Checkout: http://localhost:3000/checkout
- Order confirmation: http://localhost:3000/order-confirmation
- Admin dashboard: http://localhost:3000/admin
- Order detail API: http://localhost:3000/api/admin/orders/:id
- Product API: http://localhost:3000/api/products

The storefront reads active catalogue items from PostgreSQL after the database has been configured. The 151 imported items are draft/hidden by default, so the live storefront will not show unpriced items or blank product mockups. If the database is not yet reachable, the homepage falls back to the original sample catalogue so the design can still be previewed. API endpoints return a database error instead of silently serving sample data.

## Master product catalogue import

The user-provided catalogue is stored as:

- `data/master-catalogue.ts` — typed master data used by the Prisma seed.
- `data/master-catalogue.csv` — spreadsheet-friendly copy for review and completion.

The importer preserves all 151 rows, the 10 main-category labels, 24 subcategory labels, product names and any supplied Qikink codes. Where a source code is shown as a dash, `supplierSku` is left blank. Imported products use `price = 0`, a local placeholder image, no sizes/colours/variants, and `active = false`. Complete the missing pricing, imagery and variant matrix before publishing. `Product.productCode` is an internal Still Form code (`SFS-CAT-001` etc.); `Product.supplierSku` holds the supplied Qikink code.

## Database model

The Prisma 7 schema is in `prisma/schema.prisma` and contains:

- `Product`: catalogue entry, retail price, broad store category, original main/subcategory labels, catalogue row number, supplier SKU, images metadata, sizes, colours, visibility and featured state.
- `ProductImage`: ordered gallery images for a product.
- `ProductVariant`: unique variant-level SKU, size, colour, optional price override, optional stock quantity and availability. The source-list Qikink product code is stored separately as `Product.supplierSku`; it is not assumed to be a size/colour variant SKU.
- `Customer`: customer name, normalized email and phone.
- `Order`: customer and shipping snapshots, payment method/status, order status, totals, Qikink/Razorpay references, carrier/tracking details, internal admin note, lifecycle timestamps and stock-release tracking.
- `RazorpayWebhookEvent`: unique event key/type for idempotent Razorpay webhook processing.
- `OrderItem`: immutable product/SKU/variant/price/quantity snapshots for each order line.
- `OrderActivity`: append-only admin activity entries for status, fulfilment, COD collection and internal-note changes.

Prices are stored as integer INR amounts (rupees), not floating-point values.

## API routes

Public:

- `GET /api/products` — active products with images and variants; falls back to sample content only for design preview when the database is unavailable.
- `GET /api/products/:slug` — one active product with images and variants.
- `POST /api/orders` — validated order creation for enabled payment methods. Recalculates price from PostgreSQL, validates variant availability and reserves finite stock quantities inside a database transaction.
- `POST /api/payments/razorpay/create-order` — creates the internal prepaid order, reserves stock, then creates the matching Razorpay order server-side. If gateway order creation fails, the internal order is cancelled and its finite stock reservation is released.
- `POST /api/payments/razorpay/verify` — validates the Checkout HMAC signature, fetches payment details from Razorpay, checks order ID, amount and currency, captures an authorised payment if needed, then marks the order paid only after capture.
- `POST /api/payments/razorpay/cancel` — cancels a pending checkout after the customer closes the payment window and releases reserved finite stock. Requires both the internal order ID and matching Razorpay order ID.
- `POST /api/payments/razorpay/webhook` — verifies the webhook HMAC against the raw request body, deduplicates using Razorpay's event ID, and marks captured/paid orders as paid.

Admin (requires `Authorization: Bearer <ADMIN_API_TOKEN>`):

- `GET /api/admin/products` — all products and variants.
- `POST /api/admin/products` — create product with images and variants.
- `PATCH /api/admin/products/:id` — update product copy, base price, visibility and featured status.
- `GET /api/admin/orders` — searchable, filterable, paginated orders (20 per page by default), status counts, open/unpaid counts and paid revenue. Search covers order number, customer name/email/phone, Qikink ID, product name and SKU.
- `GET /api/admin/orders/:id` — full order detail, line items and latest 50 activity records.
- `PATCH /api/admin/orders/:id` — transition order status, update carrier/tracking details, Qikink reference and internal note. Cancelling an unpaid order restores finite stock only once. A paid order cannot be cancelled until its refund has been processed separately. Payment status is not freely editable; COD orders have an explicit `codPaymentReceived` action, while prepaid status is controlled by verified Razorpay events.

The `/admin` page is an internal dashboard to log in with the admin API token, view the imported catalogue with source categories and supplier codes, hide/publish configured products, search/filter/paginate orders, inspect customer and delivery information, update fulfilment status, add carrier and tracking references, add Qikink IDs, record internal notes, mark COD collection, and review order activity. Publishing is blocked until a product has a non-zero retail price, a real product image and at least one available variant. Razorpay captured-payment webhooks update prepaid payment status. This shared-token gate is a development foundation, not a complete production identity system. Before public launch, replace it with individual admin accounts, secure server-side sessions, CSRF protections, rate limits and an audit log.

## Order and payment safety

`STORE_ORDERS_ENABLED`, `PREPAID_ORDERS_ENABLED` and `COD_ORDERS_ENABLED` are all `false` by default. Keep them disabled until you have configured the database, Razorpay, shipping and fulfilment, then tested the full flow in Razorpay Test Mode.

### Razorpay setup (India)

1. Create or log in to your [Razorpay account](https://razorpay.com/). Complete the account activation/KYC requirements and open the Dashboard in **Test Mode**.
2. In the Razorpay Dashboard, generate Test API keys. Put the key ID in `RAZORPAY_KEY_ID` and the key secret in `RAZORPAY_KEY_SECRET` in `.env`. Never put the secret in a `NEXT_PUBLIC_` variable or client-side code.
3. In the Razorpay Dashboard, configure payment capture to **Automatic**. The server also attempts to capture an authorised payment when Checkout returns one.
4. Add a webhook pointing to `https://YOUR_STAGING_DOMAIN/api/payments/razorpay/webhook`. Configure the webhook secret in `RAZORPAY_WEBHOOK_SECRET`. Subscribe at least to `payment.captured` and `order.paid`. Use the Test Mode webhook configuration while testing. The webhook endpoint must be reachable over public HTTPS; a localhost-only URL will not receive Razorpay events.
5. In an isolated local/staging environment with test credentials only, set `STORE_ORDERS_ENABLED=true` and `PREPAID_ORDERS_ENABLED=true` so you can run the test checkout. Keep `COD_ORDERS_ENABLED=false`. Test successful and declined payments, checkout dismissal, duplicate webhook delivery, mismatched amount, server restart and payment callback timeout. Verify that the order remains unpaid unless the server confirms a captured payment.
6. Do not enable live order creation until Qikink fulfilment, serviceable PIN codes, shipping, taxes, customer notifications, refund procedures and support are ready. The current milestone records a paid order but does not automatically submit it to Qikink.
7. For launch, switch to Live Mode in Razorpay, generate separate Live API keys, replace the environment values, configure a separate Live webhook URL/secret, and only then enable `STORE_ORDERS_ENABLED=true` and `PREPAID_ORDERS_ENABLED=true` in production. Keep `COD_ORDERS_ENABLED=false` until COD is implemented and tested.

The website includes a checkout form and Razorpay Standard Checkout. The server creates the Razorpay order, validates the Checkout signature, fetches the payment and checks the amount/order/currency before marking the internal order paid. The webhook independently verifies the raw request signature and deduplicates events. Do not treat the browser callback alone as proof of payment.

The gateway integration does **not** yet submit paid orders to Qikink, process refunds, send customer email/SMS notifications, or provide a customer-facing Cash on Delivery checkout. The admin panel can record COD collection for COD orders created by a future/manual workflow. A customer payment can be captured while the store's Qikink fulfilment workflow is still manual, so do not enable live order flags until that fulfilment workflow is ready. Configure `SHIPPING_FEE_INR` and `FREE_SHIPPING_THRESHOLD_INR` on the server. Also configure delivery serviceability, taxes, refund policy and customer support before going live.

## Prisma 7 implementation notes

This project uses Prisma ORM 7.10+ with the PostgreSQL driver adapter (`@prisma/adapter-pg`) and a generated client in `generated/prisma`. Prisma 7 requires the adapter and the database URL is configured in `prisma7.config.ts`; the generated Prisma client is imported from `@/generated/prisma/client`. Node.js 20.19 or newer is required by the selected Prisma 7 setup.

## Qikink and payment credentials

Qikink credentials remain server-side. Razorpay credentials used by the completed integration are also server-side (except that the public Key ID is returned by the create-order API to open Checkout):

```env
QIKINK_CLIENT_ID=
QIKINK_CLIENT_SECRET=
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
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
  checkout/page.tsx
  order-confirmation/page.tsx
  api/
    admin/products/...
    admin/orders/...
    products/...
    orders/route.ts
    payments/razorpay/
      create-order/route.ts
      verify/route.ts
      cancel/route.ts
      webhook/route.ts
  products/[slug]/page.tsx
  page.tsx
components/
  admin-dashboard.tsx
  checkout-page.tsx
  product-detail.tsx
  storefront.tsx
lib/
  admin-auth.ts
  cart.ts
  catalog.ts
  checkout-schema.ts
  order-service.ts
  prisma.ts
  products.ts
  razorpay.ts
prisma/
  schema.prisma
  seed.ts
prisma7.config.ts
.env.example
```
