# ADR 0041: We Provide brand theme and newsletter sign-up

- Status: Accepted
- Date: 2026-11-30

## Context

The owner asked for the marketplace to carry the We Provide logo, use its colours across the
whole system, and follow a supplied homepage design (announcement bar, menu, hero, "Shop by
Category", featured products, best sellers with an "About" panel, brand promises, a
newsletter box and a green footer with payment methods).

## Decision

- **One theme, in the shared tokens.** `packages/ui/src/styles/globals.css` holds the palette
  (leaf green `#215824` for actions, logo brown `#8a6238` and gold `#a68b3f` for brand
  accents, cream `#fbf7ef` surfaces, dark green `#163a1f` bands) with a matching dark mode.
  New tokens: `brand`, `gold`, `band`, `heading`. Text pairs meet WCAG AA (body 13.9:1, muted
  5.5:1, white on green 8.4:1, brown 5.1:1). Headings use Playfair Display (`font-serif`),
  body text stays Inter. All three apps pick this up, so the Seller Center and Admin Console
  share the look.
- **The logo is a vector.** The supplied artwork was traced to one SVG path
  (`BrandLogo` in `@marketplace/ui`, coloured with `currentColor`), so it stays sharp at any
  size, works on cream and on the green footer, and also serves as the favicon. `APP_NAME` is
  now "We Provide" (page titles, authenticator label, email sender name in the examples).
- **The design's pictures are the brand's own.** The hero photograph, the four category
  pictures and the "About" photograph were cut from the supplied design
  (`apps/storefront/src/assets/brand`). They are about 400 px wide, so higher-resolution
  originals would look sharper.
- **Everything shop-related stays live data.** Products, prices, ratings, best sellers,
  deals and payment methods come from the API; the design's sample products and counts are
  not used. Specifically:
  - the top bar shows running marketplace-wide campaigns' headlines, then the tagline;
  - "Shop by Category" shows the design's four cards only for categories that exist
    (Food Supplements, Essential Oils, Skin Care as "Rejuvenating Pack") plus "Wellness
    Bundles" (a new `bundles=true` search filter), then other categories;
  - "Featured Products" are the ones chosen in the Admin Console (recommendations until
    then);
  - the footer lists payment methods turned on in checkout settings (a small public
    `GET /storefront/payment-methods`, so pages do not load the whole home page for it), as
    text, not card-network logos.
- **Add to Cart on cards.** Cards get `quickAdd` (single-option, in-stock products) so the
  button adds directly; other products show "Choose options", which opens the product page.
- **Newsletter sign-up is real.** `newsletter_subscribers` (one row per lower-cased address,
  `SUBSCRIBED`/`UNSUBSCRIBED`, consent time, source, optional customer). The public endpoint
  needs explicit consent, is rate limited, and answers the same whether or not the address
  was already listed (no address discovery). Staff with `marketing.manage` see the list in
  the Admin Console (Engagement › Newsletter) and record unsubscribe requests; changes are
  audited without the address. Sending newsletters is outside the system.
- **Pages the menu and footer link to exist.** About Us, Contact Us (the brand's published
  phone numbers, email, website and Facebook page), FAQs, Shipping, and Returns & Refunds,
  written from the system's actual rules. Terms and Privacy pages are not included: they need
  legal text from the business.

## Consequences

- The brand lives in one place (tokens + `apps/storefront/src/lib/brand.ts`); a later
  rebrand changes those files, not the pages.
- "Marketplace support" and "Marketplace team" labels in order and ticket timelines are kept
  (they describe the operator's role, and tests rely on them).
- A demo seed puts We Provide's products first among featured products. No demo campaign is
  seeded: free shipping changes checkout totals, so deals in the top bar are created by
  admins (Engagement › Campaigns).
