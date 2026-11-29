# Report: We Provide brand theme

- Branch: `we-provide-theme` (based on `main`)
- Date: 2026-11-30
- Status: **Complete, awaiting review.** Requested after Phase 8, not a roadmap phase.

## What was asked

"Use this logo for the marketplace, then use the colors as themes of the whole system and make
use of this theme I attached for the whole e-commerce website" (the We Provide logo and a
homepage design).

Design: [ADR 0041](../architecture/adr/0041-we-provide-theme.md).

## What changed

- **Whole system:** We Provide colours (leaf green, logo brown and gold, cream, dark green
  bands) in light and dark mode; Playfair Display headings; the traced vector logo in the
  storefront, Seller Center and Admin Console sidebars, sign-in screens and favicons; app name
  "We Provide" in titles and the authenticator label.
- **Storefront, following the design:**
  - green announcement bar (running marketplace deals + "Wellness for a Better You");
  - header with the large logo, menu (Home, Shop ▾, Best Sellers, Wellness ▾, About Us,
    Contact Us), rounded search, Account and Cart;
  - hero ("Wellness Begins with What You Choose.", Shop Now) with the design's product
    photograph and wave, followed by any admin hero banners;
  - Shop by Category (Food Supplements, Essential Oils, Rejuvenating Pack, Wellness Bundles)
    then other categories;
  - Featured Products carousel; Best Sellers beside "About We Provide";
  - brand promises strip, "Join Our Wellness Community" newsletter box, green footer
    (Quick Links, Customer Care, Connect With Us, Payment Methods);
  - product cards: Sale/Bundle badges, wishlist heart, stars, price, **Add to Cart**;
  - new pages: About Us, Contact Us, FAQs, Shipping, Returns & Refunds.
- **Admin Console:** _Engagement › Newsletter_ (search, status filter, unsubscribe).
- **Search:** _Bundles only_ filter.
- **Demo data:** We Provide's products lead the featured products; the We Provide store logo
  is now the real logo.

## Database

Migration `20261230090000_newsletter_subscribers`: enum `newsletter_status`, table
`newsletter_subscribers` (unique lower-cased email, status, source, optional customer,
consent and unsubscribe times).

## API

- `POST /storefront/newsletter` (public, 5/min), `GET /newsletter/subscribers`,
  `PATCH /newsletter/subscribers/{id}` (`marketing.manage`).
- `GET /storefront/payment-methods` (public): the footer's payment methods.
- Product cards: `quickAdd`; search: `bundles=true`.

No new environment variables. `MAIL_FROM` examples now read "We Provide".

## Tests

- API e2e: new `newsletter.e2e-spec.ts` (sign-up idempotent and case-insensitive, consent
  and address validation, customer link, unsubscribe audited without the address, re-subscribe,
  access limited to `marketing.manage`); bundles suite checks `quickAdd` and `bundles=true`;
  route inventory lists the new public route; MFA test expects the new issuer.
- Storefront unit: home page (hero, category cards, footer payment methods) and newsletter
  consent.
- Playwright: home page heading updated.

## Remaining issues

- **Terms & Conditions and Privacy Policy** pages are not included: they need the business's
  legal text (Data Privacy Act notice in particular). The footer links only to pages that exist.
- The design's pictures are about 400 px wide (cut from the 1024 px mock-up); original
  high-resolution files would look sharper on large screens.
- Deal text in the top bar is the campaign headline ("Free shipping over ₱2000.00"); to show
  the design's "Free Shipping for Orders ₱2,000 and above", an admin creates that campaign.
- Social links: only Facebook is known; Instagram, YouTube and TikTok can be added in
  `apps/storefront/src/lib/brand.ts` once the accounts are confirmed.
