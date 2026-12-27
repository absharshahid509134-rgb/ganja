# Still Form Studio — custom storefront starter

A custom Next.js + TypeScript storefront foundation for Still Form Studio.

## Stack

- Next.js 16 App Router
- React 19 + TypeScript
- Custom CSS (no commerce theme or page-builder dependency)
- Client-side cart state with `localStorage` persistence

## Run locally

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

For a production build:

```bash
npm run typecheck
npm run build
npm start
```

## What is included

- Responsive editorial-style homepage
- Brand header and responsive mobile navigation
- Brand story / manifesto sections
- Product collection with Clothing and Accessories filters
- Quick-add buttons and a working cart drawer
- Quantity controls and subtotal calculation
- Cart persistence in browser `localStorage`
- Basic metadata and Open Graph defaults

## Important: this is a storefront foundation, not a live shop yet

The four catalogue items, descriptions, photos and INR prices are sample content for the first design pass. The `metadataBase` URL in `app/layout.tsx` also uses a placeholder domain and must be changed to your actual domain before launch. Replace them with approved Qikink products, mockups, variants and your final retail prices before publishing. The photos are remotely hosted Unsplash images and should be replaced with your own product mockups for a real launch.

Checkout is deliberately disabled. No payment gateway, order database, customer account, shipping/tax calculation, email service or Qikink order submission is connected yet. Do not accept live orders until those pieces are implemented and tested.

## Suggested next milestones

1. Finalise the Qikink product catalogue, mockups, sizes, colours, selling prices and shipping policy.
2. Build the server-side order API and connect Qikink's supported custom API flow. Keep credentials server-only; never add them to `NEXT_PUBLIC_*` variables or browser code.
3. Integrate an India-ready payment gateway and verify payment status server-side before creating a fulfilment order.
4. Add persistent orders, inventory/availability checks, customer notifications, legal pages and analytics.
5. Test end-to-end prepaid and COD orders with sample fulfilment before going live.

## Qikink integration note

Qikink's public getting-started guidance says custom websites can use its Open API options. It also says product mockups can be generated and added manually to custom websites. Confirm the exact API credentials, endpoint contract, fulfilment fields and COD workflow with Qikink before implementing the production adapter.

## Environment variables

Copy `.env.example` to `.env.local` when the server integration is implemented. Keep all secrets on the server. Do not commit `.env.local`.

## Project structure

```text
app/
  globals.css
  layout.tsx
  page.tsx
components/
  storefront.tsx
lib/
  products.ts
.env.example
next.config.ts
package.json
```

## Product detail pages (milestone 2 — implemented)

- Dynamic product routes at `/products/[slug]` with static params for the sample catalogue
- Per-product image gallery with selectable thumbnails
- Size and colour selectors with validation
- Quantity selector (1–10)
- Sample product code, product information accordions and editorial cross-links
- Add-to-bag action that persists the selected product, size, colour and quantity in `localStorage`
- Cart lines are variant-aware, so the same product in different sizes/colours remains separate
- Product-page links into the home-page cart drawer (`/?bag=1`)

The size, colour, image gallery and other catalogue details are sample content for development. Confirm every available variant and all supplier specifications against the actual Qikink catalogue before publishing. Checkout remains disabled until a server-side order flow, payment gateway, shipping rules and Qikink API integration have been implemented and tested.
