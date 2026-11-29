/**
 * Seed data. Idempotent: safe to run any number of times.
 * Run with: pnpm db:seed (from the repository root)
 *
 * Always: reference data (currencies) and the role/permission catalog.
 * Development only (SEED_DEMO_USERS=true and NODE_ENV is not production): one demo
 * account per frontend, all with the password in SEED_DEMO_PASSWORD; a demo seller with a
 * store; demo categories, brands, warehouses and an approved product with stock; two more
 * sellers with products, a wholesale customer, addresses, coupons, a flash sale and
 * featured products and stores.
 *
 * Always: currencies, roles and permissions, Philippine locations (PSGC) and the default
 * commission rate.
 */
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { backfillLedger, createPgAdapter, PrismaClient } from './src';
import {
  DEMO_USERS,
  ensureDemoSeller,
  ensureUser,
  syncRolesAndPermissions,
} from './src/seed-identity';
import {
  ensureDemoBundles,
  ensureWeProvideBundles,
  ensureWeProvideHighlights,
} from './src/seed-bundles';
import { ensureCatalogReference, ensureDemoCatalog } from './src/seed-catalog';
import { importLocations, readPsgcFile } from './src/locations';
import { ensureDefaultCommission, ensureDemoStorefront } from './src/seed-storefront';

loadDotenv({ path: path.resolve(__dirname, '../.env'), quiet: true });

const CURRENCIES = [
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', minorUnits: 2, isActive: true },
] as const;

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');

  const prisma = new PrismaClient({ adapter: createPgAdapter(databaseUrl) });
  try {
    for (const currency of CURRENCIES) {
      await prisma.currency.upsert({
        where: { code: currency.code },
        create: currency,
        update: { name: currency.name, symbol: currency.symbol, minorUnits: currency.minorUnits },
      });
    }
    console.log(`Seeded ${CURRENCIES.length} currency record(s).`);

    await syncRolesAndPermissions(prisma);
    console.log('Synchronised roles and permissions.');

    // Philippine locations: imported once; re-import a newer PSGC publication with
    // "pnpm db:import-locations".
    if ((await prisma.phLocation.count()) === 0) {
      const result = await importLocations(prisma, readPsgcFile());
      console.log(`Imported ${result.total} Philippine locations (PSGC).`);
    }
    if (await ensureDefaultCommission(prisma)) console.log('Default commission rate set (5%).');
    // Money events recorded before the double-entry ledger existed (Phase 6); idempotent.
    const backfilled = await backfillLedger(prisma);
    if (backfilled > 0) console.log(`Posted ${backfilled} earlier money event(s) to the ledger.`);

    const demoEnabled =
      process.env.NODE_ENV !== 'production' && (process.env.SEED_DEMO_USERS ?? 'false') === 'true';
    if (demoEnabled) {
      const password = process.env.SEED_DEMO_PASSWORD;
      if (!password || password.length < 12) {
        throw new Error(
          'SEED_DEMO_PASSWORD must be set (12+ characters) when SEED_DEMO_USERS=true.',
        );
      }
      let created = 0;
      for (const user of DEMO_USERS) {
        if (await ensureUser(prisma, user, password)) created += 1;
      }
      console.log(
        `Demo accounts: ${created} created, ${DEMO_USERS.length - created} already present.`,
      );
      if (await ensureDemoSeller(prisma)) console.log('Demo seller and store created.');
      await ensureCatalogReference(prisma);
      console.log('Demo categories and brands synchronised.');
      if (await ensureDemoCatalog(prisma)) console.log('Demo warehouses and product created.');
      const shops = await ensureDemoStorefront(prisma);
      console.log(`Storefront demo data synchronised (${shops} new demo seller(s)).`);
      if (await ensureDemoBundles(prisma)) console.log('Demo bundle created.');
      const weProvide = await ensureWeProvideBundles(prisma);
      if (weProvide > 0) console.log(`We Provide bundles created (${weProvide}).`);
      await ensureWeProvideHighlights(prisma);
      console.log('We Provide featured products synchronised.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});
