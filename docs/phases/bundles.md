# Report: Product bundles (packages)

- Branch: `phase-9-bundles` (PR #9, based on `phase-8-production`)
- Date: 2026-11-29
- Verified on: GitHub Actions run 46233130501, commit `a00f593` (all five jobs green)
- Status: **Complete, merged into `main` on 2026-11-29.** A feature requested after Phase 8, not a roadmap phase.

## What was asked

"There should be a section where sellers or admins can create packages and set the price,
selecting items from inventory", and "I want the bundle part of the product, that I can add to
cart. Right now it's just part of the campaign."

## Decisions (assumed; the questions were not answered, change on request)

- **A bundle is its own product** with its own listing, page, photo, SKU and price, added to
  the cart as one item. The Phase 7 bundle-discount campaign stays as it is.
- **One seller's items per bundle**, including bundles staff create on a seller's behalf (one
  parcel, paid to that seller as usual).
- **Seller bundles go through approval** like any product; staff-created ones are approved on
  creation.
- **Any price is allowed.** Screens show the saving against buying the items separately, and
  warn when the bundle costs more.

Design: [ADR 0040](../architecture/adr/0040-product-bundles.md).

## What it does

- **Seller Center:**
  - _Products › Create bundle_: name, category, description, SKU, bundle price.
  - **Bundle items** tab:
    - search your active products and add them;
    - set how many go in one bundle;
    - see the price bought separately, the saving or a warning, and how many bundles the
      stock allows;
    - save the items, then submit with a photo.
  - Changing the items of an approved bundle sends it back to review; prices do not.
  - The product list marks bundles. Order pages show what to pack for each bundle.
- **Admin Console:**
  - **Catalog › Bundles** lists every seller's bundles.
  - _Create bundle_ builds one from a seller's items: find the seller, choose the store and
    category, add the items. It is approved and audited.
  - The pencil edits a bundle's name, prices or items.
  - The product review page shows a bundle's items.
- **Storefront:**
  - Product cards carry a _Bundle_ badge.
  - The product page has a **What's in this bundle** box with each item, quantity and price,
    "Bought separately" and "You save".
  - The bundle goes in the cart as one item; customer orders list its contents.
- **Stock:**
  - A bundle has no stock of its own. It can be sold as many times as its scarcest item allows,
    everywhere: product page, cards, the search "In stock" filter, cart and checkout.
  - Orders hold, ship, cancel and restock the items inside.
  - The same item bought on its own competes for the same stock, so overselling stays
    impossible.
  - An item off sale makes the bundle unavailable.
  - Stock movements on a bundle itself are refused.
- **Demo data:** the seed adds "Keytap Desk Set (Keyboard + Mouse)" to Click & Type: ₱2,499,
  which would be ₱2,798 bought separately.

## Database

Migration `20261229090000_product_bundles`:

- **New columns and tables:**
  - `products.type` (`STANDARD`/`BUNDLE`, fixed after creation by a trigger);
  - `bundle_items`: 1–999 units per item. A trigger enforces the same seller and no bundles
    inside bundles.
  - `order_item_components`: an immutable snapshot of what one ordered bundle contained.
- **SQL function** `bundle_available_units`, used by search.
- **Index** `products(type, status)`.

Additive only. Existing products become `STANDARD`.

## API

See the "Bundles" section of [API_REFERENCE.md](../api/API_REFERENCE.md).

- `PUT /products/{id}/bundle-items`
- `GET /products/bundle-candidates`
- `POST /products/admin-bundles`
- `PATCH /products/{id}/admin-bundle`
- New fields:
  - `type` on product create and list (also a filter);
  - `bundle` on product detail and the storefront page;
  - `isBundle` on cards;
  - `bundleItems` on order items.

## Files

- **API:**
  - `products/bundle-stock.ts`, `products/bundles.service.ts`;
  - changes to products (service, controller, mapping), reservations, checkout, cart, search,
    product cards, product page, order stock, returns and inventory.
- **Validation:** bundle schemas in `catalog.ts`; `isBundle` and `bundle` in `storefront.ts`;
  `bundleItems` in `checkout.ts`.
- **API client:** bundle calls and hooks.
- **UI:**
  - `auth-ui/bundles.tsx` (`BundleItemsEditor`), used by the Seller Center and Admin Console;
  - `ui` `BundleContents`;
  - Seller Center: `bundle-tab.tsx`, new product and list pages;
  - Admin Console: `bundles-page.tsx`, review page, routes and navigation;
  - Storefront: product page, product card, order page.
- **Database:** migration, `schema.prisma`, `seed-bundles.ts`.
- **Tests:**
  - `apps/api/test/bundles.e2e-spec.ts`;
  - `bundle-stock.spec.ts`;
  - validation and `auth-ui` `bundles.test.tsx`;
  - Playwright `e2e/bundles.spec.ts`.
- **Docs:** ADR 0040, API reference, seller/admin/customer guides, testing guide, local
  database tables.

## Updating your copy (Windows PowerShell)

```powershell
git fetch origin
git checkout phase-9-bundles
git pull
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1   # applies the migration, adds the demo bundle
.\scripts\start.ps1
```

## Test results

CI run 46233130501, commit `a00f593`, all five jobs green:

| Suite                         | Result                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| Typecheck, lint, format       | Pass                                                                                             |
| Unit tests                    | 529 passed (+8: bundle availability, bundle item rules, the bundle editor)                       |
| API e2e                       | 318 passed in 27 suites (+8 in `bundles.e2e-spec.ts`)                                            |
| Worker integration            | 15 passed                                                                                        |
| Playwright (desktop + mobile) | 41 passed, 1 skipped (mobile-only check on desktop), no flaky tests; includes the bundle journey |
| Migration drift               | No difference detected                                                                           |
| PowerShell scripts            | Pass                                                                                             |
| Production stack              | Smoke test and backup → restore passed                                                           |
| Load test                     | All thresholds and integrity checks passed                                                       |

The bundle e2e tests prove the following:

- items held per order line (rice 2 × 2, coffee 1 × 2), and no stock rows on the bundle;
- the bundle refused when the items run out, including after the same item was bought alone;
- items leave stock on shipping and come back item by item when the parcel returns;
- cancellation releases the items;
- an item off sale blocks the bundle;
- changed items send the bundle back to review;
- staff creation and editing, with another seller's items refused;
- the database triggers.

## Limitations

- A bundle is returned or replaced as a whole, not item by item.
- Commission uses the bundle's category, not each item's.
- The waybill lists the bundle by name; the seller's order page lists what to pack.
