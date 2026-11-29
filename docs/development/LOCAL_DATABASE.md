# Local database

PostgreSQL 17 runs in Docker (`docker/docker-compose.yml`, service `postgres`). The schema,
migrations, seed and generated Prisma client live in the **`prisma/`** workspace package
(`@marketplace/database`). Conventions are in
[../database/DATABASE_CONVENTIONS.md](../database/DATABASE_CONVENTIONS.md).

```
prisma/
├── schema.prisma        the data model (single source of truth)
├── migrations/          SQL migrations, committed to Git, applied in order
├── seed.ts              idempotent reference data (currencies)
├── prisma.config.ts     reads DATABASE_URL from the repository-root .env
└── src/                 package entry: PrismaClient, enums, createPgAdapter (generated/ is not committed)
```

## Connection details

| Setting  | Value (defaults from `.env.example`)                                                         |
| -------- | -------------------------------------------------------------------------------------------- |
| Host     | `localhost` (bound to 127.0.0.1)                                                             |
| Port     | `5432` (`POSTGRES_PORT`)                                                                     |
| Database | `marketplace`                                                                                |
| User     | `marketplace`                                                                                |
| Password | `marketplace_dev_password`                                                                   |
| URL      | `postgresql://marketplace:marketplace_dev_password@localhost:5432/marketplace?schema=public` |

Any SQL client (pgAdmin, DBeaver, DataGrip, the VS Code PostgreSQL extension) can connect with these.

## Commands (PowerShell, from the repository root)

| Task                                      | Command                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Start PostgreSQL (and the other services) | `.\scripts\start.ps1 -InfraOnly`                                                                |
| Apply all pending migrations (no prompts) | `pnpm db:deploy`                                                                                |
| Seed reference data (safe to repeat)      | `pnpm db:seed`                                                                                  |
| Re-import Philippine locations (PSGC)     | `pnpm db:import-locations` (bundled file) or `pnpm db:import-locations -- --file <path>`        |
| Show which migrations are applied         | `pnpm db:status`                                                                                |
| Regenerate the Prisma client              | `pnpm db:generate`                                                                              |
| Open Prisma Studio (browse and edit data) | `pnpm db:studio`                                                                                |
| Drop, recreate, migrate and seed          | `.\scripts\reset-db.ps1`                                                                        |
| Back up to `.\backups`                    | `.\scripts\backup-db.ps1`                                                                       |
| Restore a backup                          | `.\scripts\restore-db.ps1 -File .\backups\<file>.dump`                                          |
| Open `psql` inside the container          | `docker compose --env-file .env -f docker/docker-compose.yml exec postgres psql -U marketplace` |

## Changing the schema

1. Edit `prisma/schema.prisma`, following the [conventions](../database/DATABASE_CONVENTIONS.md).
2. Create and apply a migration (you are asked for a name, e.g. `add_sellers`):

   ```powershell
   pnpm db:migrate
   ```

3. If the change needs a `CHECK` constraint, a partial index or a trigger, which Prisma cannot
   express, append the SQL to the new `migration.sql` **before** committing. Then run
   `.\scripts\reset-db.ps1` to prove the full migration history applies cleanly.
4. Update `prisma/seed.ts` if reference data changed. Seeds must use `upsert` so they stay
   idempotent.
5. Commit `schema.prisma` and the new `migrations/<timestamp>_<name>/` folder together.

Rules:

- **Never edit a migration that has been applied anywhere else** (CI, a teammate, production).
  Create a new migration instead.
- CI fails when `schema.prisma` and the migrations disagree (`pnpm db:check`). To run that check
  locally, create the shadow database once, then set `SHADOW_DATABASE_URL` in `.env`:

  ```powershell
  docker compose --env-file .env -f docker/docker-compose.yml exec postgres createdb -U marketplace marketplace_shadow
  pnpm db:check
  ```

## Current tables

| Table                                                  | Purpose                                                                                                              | Since      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| `currencies`                                           | ISO 4217 currencies the platform transacts in (seeded: `PHP`)                                                        | Phase 1    |
| `stored_files`                                         | Metadata for every object in file storage (key, verified type, size, SHA-256, status)                                | Phase 1    |
| `users`                                                | Every account: unique lowercase email, unique E.164 mobile, Argon2id hash, status, lock-out                          | Phase 2    |
| `roles`, `permissions`, `role_permissions`             | The 14 roles, the permission catalog and which role holds what (synchronised by the seed)                            | Phase 2    |
| `user_roles`                                           | Roles held by each user                                                                                              | Phase 2    |
| `sessions`                                             | Signed-in devices: hashed refresh token, app, expiry, revocation, rotation chain                                     | Phase 2    |
| `otp_challenges`                                       | SMS codes (HMAC only), attempts, sends, pending sign-up details until confirmed                                      | Phase 2    |
| `verification_tokens`                                  | Hashed single-use email-confirmation, password-reset and invitation links                                            | Phase 2    |
| `wholesale_applications`                               | Business name, TIN, address and review decision per customer                                                         | Phase 2    |
| `audit_logs`                                           | Append-only record of sign-ins and administrative actions (a trigger rejects changes)                                | Phase 2    |
| `user_mfa`, `mfa_recovery_codes`                       | Two-step verification: encrypted authenticator secret, last used step, hashed recovery codes                         | Phase 2    |
| `sellers`                                              | Seller businesses: status, business type, contact, address, registration number, TIN                                 | Phase 2    |
| `seller_documents`                                     | Verification documents (private `stored_files`), type and uploader                                                   | Phase 2    |
| `seller_events`                                        | Verification history: every status change with its note and who made it                                              | Phase 2    |
| `seller_members`                                       | Who works for which seller (one seller per person), owner flag and status                                            | Phase 2    |
| `seller_member_permissions`                            | Extra seller permissions granted to an employee on top of their roles                                                | Phase 2    |
| `seller_invitations`                                   | Hashed employee invitation links with roles, permissions and expiry                                                  | Phase 2    |
| `stores`, `store_settings`                             | Stores (unique permanent slug, contact, images, status) and their branding and policies                              | Phase 2    |
| `categories`, `category_attributes`                    | Category tree (three levels), images, sort order and the attributes products fill in                                 | Phase 3    |
| `brands`                                               | Brands, including seller requests waiting for review                                                                 | Phase 3    |
| `products`, `product_events`                           | Seller products (status, content, SEO, pricing settings) and their approval history                                  | Phase 3    |
| `product_options`, `product_option_values`             | Up to three options per product (e.g. Size, Color) and their values                                                  | Phase 3    |
| `product_variants`, `variant_option_values`            | Sellable variants: SKU (unique per seller), barcode, prices, sale window, measures, status                           | Phase 3    |
| `product_images`                                       | Product photos in order (large and thumbnail `stored_files`), alt text, optional variant                             | Phase 3    |
| `price_tiers`, `customer_prices`                       | Wholesale quantity breaks and prices agreed with individual customers, with effective dates                          | Phase 3    |
| `warehouses`                                           | Seller warehouses with addresses; one default per seller (partial unique index)                                      | Phase 3    |
| `stock_levels`                                         | On hand, reserved and damaged quantity per variant and warehouse; low-stock threshold                                | Phase 3    |
| `inventory_movements`                                  | Append-only stock ledger with balances after each change (a trigger rejects changes)                                 | Phase 3    |
| `stock_transfers`, `stock_transfer_items`              | Moves of stock between a seller's warehouses                                                                         | Phase 3    |
| `stock_reservations`                                   | Stock held for orders (linked to the order item; COD holds have no expiry); active, released, expired or converted   | Phase 3, 4 |
| `ph_locations`                                         | Philippine regions, provinces, cities, municipalities and barangays (PSGC), imported                                 | Phase 4    |
| `customer_addresses`                                   | Delivery addresses with PSGC codes; one default per customer (partial unique index)                                  | Phase 4    |
| `cart_items`, `wishlist_items`                         | Signed-in customers' carts (with "saved for later") and saved products                                               | Phase 4    |
| `product_reviews`                                      | One review per bought order item; published or hidden by staff                                                       | Phase 4    |
| `home_banners`, `featured_products`, `featured_stores` | Home page content edited in the Admin Console                                                                        | Phase 4    |
| `flash_sales`, `flash_sale_items`                      | Timed marketplace sales; sellers' variants with a flash price, unit cap and per-order limit                          | Phase 4    |
| `coupons`, `coupon_redemptions`                        | Marketplace- and seller-funded coupons; one row per use (released when an order is cancelled)                        | Phase 4    |
| `platform_settings`                                    | Checkout settings and the shipping rate table (validated JSON)                                                       | Phase 4    |
| `commission_rules`                                     | Commission rate per category, plus one default rate                                                                  | Phase 4    |
| `orders`                                               | Parent orders: customer, address copy, payment method and status, totals, idempotency key                            | Phase 4    |
| `seller_orders`, `order_shipping_groups`               | One suborder per seller with its totals and commission; its shipping method, origin and fee                          | Phase 4    |
| `order_items`                                          | Product snapshot, price snapshot, discounts, VAT and commission (rate, rule, amount) per line                        | Phase 4    |
| `order_coupons`, `order_events`                        | Coupons applied to an order (amount per seller) and the order's history                                              | Phase 4    |
| `bundle_items`                                         | A bundle's items (products of type `BUNDLE`): variant and units per bundle; same seller, no nested bundles (trigger) | Bundles    |
| `order_item_components`                                | What one unit of an ordered bundle contained (immutable snapshot), for packing and restocking returns                | Bundles    |

### The first super admin in a new environment

Demo accounts are seeded only in development. Anywhere else, create the first super admin once:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = 'you@yourcompany.ph'
$env:BOOTSTRAP_ADMIN_FIRST_NAME = 'Your'
$env:BOOTSTRAP_ADMIN_LAST_NAME = 'Name'
$env:BOOTSTRAP_ADMIN_PASSWORD = Read-Host 'Password (12+ characters)' -MaskInput
pnpm db:bootstrap-admin
Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
```

It refuses to run when a super admin already exists. Everyone else is invited from the Admin
Console.

## Backups

`.\scripts\backup-db.ps1` writes a compressed `pg_dump` (custom format) to `.\backups` and
deletes backups older than 14 days (`-RetentionDays` changes this; `0` keeps everything). To
schedule a daily backup at 13:00 with Windows Task Scheduler:

```powershell
$repo = (Get-Location).Path
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$repo\scripts\backup-db.ps1`"" `
  -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -Daily -At 1pm
Register-ScheduledTask -TaskName 'Marketplace DB backup' -Action $action -Trigger $trigger
```

Restoring replaces the local database: `.\scripts\restore-db.ps1 -File .\backups\<file>.dump`.

## Starting over

```powershell
.\scripts\reset-db.ps1            # only the database: drop, migrate, seed
.\scripts\stop.ps1 -RemoveData    # everything: database, files, emails, Redis
.\scripts\setup.ps1
```

`reset-db.ps1` refuses to run unless `DATABASE_URL` points at `localhost`.
