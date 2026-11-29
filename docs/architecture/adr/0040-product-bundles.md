# ADR 0040: Product bundles (packages)

- Status: Accepted
- Date: 2026-11-29

## Context

Sellers and administrators want to sell a fixed set of items as one product at one price
(a "package": e.g. 2 sacks of rice and a coffee for ₱650), which customers add to the cart as
one thing. The Phase 7 _bundle discount_ campaign is different: a percentage off when enough
chosen items are in the cart, with no listing of its own.

## Decision

- **A bundle is a product** (`products.type = BUNDLE`, fixed at creation, trigger) with one
  variant that carries its SKU and price (regular, sale, flash sales, campaigns and coupons
  work as for any product). It goes through the same approval, search, product page, cart,
  checkout, commission, tax, reviews and reports.
- **Its items** are in `bundle_items` (variant, units per bundle 1–999, at most 20 lines, at
  least 2 units in total). Items must be the same seller's variants of approved, active,
  standard products — no bundles inside bundles, no mixing sellers (trigger), so a bundle ships
  as one parcel and settles to one seller.
- **No stock of its own.** Availability is the scarcest item: ⌊available ÷ units per bundle⌋
  over active warehouses; 0 if any item is off sale; unlimited if no item tracks stock. The
  same rule exists in TypeScript (`bundleAvailability`) and SQL (`bundle_available_units`,
  used by search). Stock operations on a bundle's variant are refused; its shipping weight is
  the items' weights added up.
- **Orders hold, ship and restock the items.** Reserving a bundle line reserves each item
  (units × quantity) against that order line, in variant order (no deadlocks) and in the same
  transaction as the order; a variant ordered on its own and inside a bundle competes for the
  same stock, so overselling stays impossible. Cancellation, shipping (SALE movements) and
  expiry already work per reservation. Each bundle line keeps an immutable snapshot of its
  contents (`order_item_components`) for packing lists and to restock or replace a returned
  bundle item by item.
- **Who makes them.** Sellers create a product of type Bundle, choose the items, add a photo
  and submit; changing the items of an approved bundle sends it back to review (prices do
  not). Staff with `catalog.products.review` can build one from a seller's items on the
  seller's behalf (`POST /products/admin-bundles`): approved on creation, audited, visible and
  editable by the seller; staff edits (`PATCH /products/{id}/admin-bundle`) need no review.
- **Price.** Any price is accepted. Seller and staff screens show what the items cost
  separately, the saving, and a warning when the bundle costs more; shoppers see the contents
  and "You save ₱X".

## Consequences

- A whole bundle is returned or replaced, not part of it (a return line is the bundle).
- An item going off sale makes the bundle unavailable until it is back or removed.
- The commission rate is the bundle's category's (or its own product rule), not each item's.
