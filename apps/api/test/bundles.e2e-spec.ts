import type { NestExpressApplication } from '@nestjs/platform-express';
import supertest from 'supertest';
import {
  bundleCandidateListSchema,
  productDetailSchema,
  productSearchResultSchema,
  storefrontProductSchema,
} from '@marketplace/validation';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { signedInClient, type TestClient } from './auth-helpers';
import { image, testCategory, unique } from './catalog-helpers';
import { acceptAndShip, courier, order, sellerOrderOf } from './order-helpers';
import { type Listed, listed, PLACES, shopper, shopSeller, type ShopSeller } from './shop-helpers';
import { createTestApp } from './test-app';

/**
 * Bundles (ADR 0040): a product that sells a fixed set of the seller's items at one price.
 * Its stock is its items' stock everywhere (product page, cards, search, cart, checkout); an
 * order holds, ships, cancels and restocks the items inside, never the bundle itself.
 */
describe('Product bundles (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: TestClient;
  let seller: ShopSeller;
  let other: ShopSeller;
  let categoryId: string;
  let rice: Listed;
  let coffee: Listed;
  let foreign: Listed;
  let bundleId: string;
  let bundleVariantId: string;

  const stockOf = async (variantId: string) =>
    prisma.stockLevel.findFirstOrThrow({ where: { variantId } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    admin = (await signedInClient(app, 'admin', ['ADMIN'], 'bundles-admin')).client;
    categoryId = (await testCategory(app)).id;
    seller = await shopSeller(app, PLACES.quezonCity);
    other = await shopSeller(app, PLACES.cebuCity);
    rice = await listed(seller, admin, categoryId, {
      name: `Bundle rice ${unique('r')}`,
      price: '300.00',
      stock: 10,
      weightGrams: 2000,
    });
    coffee = await listed(seller, admin, categoryId, {
      name: `Bundle coffee ${unique('c')}`,
      price: '150.00',
      stock: 4,
      weightGrams: 250,
    });
    foreign = await listed(other, admin, categoryId, { price: '100.00', stock: 5 });
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('lets a seller build a bundle from their own items and have it approved', async () => {
    const created = productDetailSchema.parse(
      (
        await seller.client
          .post('/api/v1/products')
          .send({
            storeId: seller.storeId,
            categoryId,
            type: 'BUNDLE',
            name: `Breakfast pack ${unique('b')}`,
            description: 'Two packs of rice and one coffee, packed together for the week.',
            sku: unique('PACK').toUpperCase(),
            regularPrice: '650.00',
          })
          .expect(201)
      ).body,
    );
    bundleId = created.id;
    bundleVariantId = created.variants[0]!.id;
    expect(created.type).toBe('BUNDLE');
    expect(created.missingForSubmission).toContain(
      'Add the bundle’s items (at least 2 units in total)',
    );

    // Candidates are the seller's own approved items, never another seller's or bundles.
    const candidates = bundleCandidateListSchema.parse(
      (await seller.client.get('/api/v1/products/bundle-candidates?pageSize=100').expect(200)).body,
    );
    const ids = candidates.items.map((c) => c.variantId);
    expect(ids).toEqual(expect.arrayContaining([rice.variantId, coffee.variantId]));
    expect(ids).not.toContain(foreign.variantId);
    expect(ids).not.toContain(bundleVariantId);

    // Refused: another seller's item, a single unit, the same item twice, options.
    await seller.client
      .put(`/api/v1/products/${bundleId}/bundle-items`)
      .send({ items: [{ variantId: foreign.variantId, quantity: 2 }] })
      .expect(422);
    await seller.client
      .put(`/api/v1/products/${bundleId}/bundle-items`)
      .send({ items: [{ variantId: rice.variantId, quantity: 1 }] })
      .expect(400);
    await seller.client
      .put(`/api/v1/products/${bundleId}/bundle-items`)
      .send({
        items: [
          { variantId: rice.variantId, quantity: 1 },
          { variantId: rice.variantId, quantity: 1 },
        ],
      })
      .expect(400);
    await seller.client
      .put(`/api/v1/products/${bundleId}/options`)
      .send({
        options: [{ name: 'Size', values: ['S', 'M'] }],
        generate: { skuPrefix: 'PK', regularPrice: '650.00' },
      })
      .expect(409);

    const withItems = productDetailSchema.parse(
      (
        await seller.client
          .put(`/api/v1/products/${bundleId}/bundle-items`)
          .send({
            items: [
              { variantId: rice.variantId, quantity: 2 },
              { variantId: coffee.variantId, quantity: 1 },
            ],
          })
          .expect(200)
      ).body,
    );
    expect(withItems.bundle).toMatchObject({
      separatePrice: '750.00',
      // rice 10 / 2 = 5, coffee 4 / 1 = 4
      available: 4,
    });
    expect(withItems.bundle!.items.map((i) => [i.variantId, i.quantity])).toEqual([
      [rice.variantId, 2],
      [coffee.variantId, 1],
    ]);
    expect(withItems.variants[0]!.weightGrams).toBe(2 * 2000 + 250);
    // A bundle's stock and weight are its items'; it cannot be stocked itself.
    await seller.client
      .patch(`/api/v1/products/${bundleId}/variants/${bundleVariantId}`)
      .send({ weightGrams: 10 })
      .expect(422);
    await seller.client
      .post('/api/v1/inventory/movements')
      .send({
        warehouseId: seller.warehouseId,
        variantId: bundleVariantId,
        type: 'STOCK_IN',
        quantity: 5,
      })
      .expect(422);

    await seller.client
      .post(`/api/v1/products/${bundleId}/images`)
      .attach('file', await image(600, 400), 'pack.jpg')
      .expect(201);
    await seller.client.post(`/api/v1/products/${bundleId}/submit`).expect(201);
    const approved = productDetailSchema.parse(
      (
        await admin
          .post(`/api/v1/products/${bundleId}/review`)
          .send({ decision: 'APPROVE' })
          .expect(201)
      ).body,
    );
    expect(approved.status).toBe('ACTIVE');
  }, 60_000);

  it('shows shoppers the contents, the saving and stock derived from the items', async () => {
    const page = storefrontProductSchema.parse(
      (await request(app).get(`/api/v1/catalog/products/${bundleId}`).expect(200)).body,
    );
    expect(page.bundle).toMatchObject({ separatePrice: '750.00' });
    expect(page.bundle!.items.map((i) => i.quantity)).toEqual([2, 1]);
    expect(page.variants[0]).toMatchObject({ availableQuantity: 4, available: true });
    expect(page.prices[0]!.unitPrice).toBe('650.00');

    const name = (await prisma.product.findUniqueOrThrow({ where: { id: bundleId } })).name;
    const found = productSearchResultSchema.parse(
      (
        await request(app)
          .get(`/api/v1/catalog/products?q=${encodeURIComponent(name)}&inStock=true`)
          .expect(200)
      ).body,
    );
    expect(found.items.find((c) => c.id === bundleId)).toMatchObject({
      isBundle: true,
      inStock: true,
      // One option, so a product card can add it straight to the cart.
      quickAdd: { variantId: page.variants[0]!.id, quantity: 1 },
    });
    const onlyBundles = productSearchResultSchema.parse(
      (await request(app).get('/api/v1/catalog/products?bundles=true&pageSize=60').expect(200))
        .body,
    );
    expect(onlyBundles.items.length).toBeGreaterThan(0);
    expect(onlyBundles.items.every((c) => c.isBundle)).toBe(true);
  });

  it('holds, ships and restocks the items inside an ordered bundle, never more than they allow', async () => {
    const buyer = await shopper(app);
    const riceBefore = await stockOf(rice.variantId);
    const coffeeBefore = await stockOf(coffee.variantId);
    const placed = await order(buyer, [{ variantId: bundleVariantId, quantity: 2 }], 'COD');
    const line = placed.sellerOrders[0]!.items[0]!;
    expect(line.bundleItems.map((b) => b.quantity)).toEqual([2, 1]);

    // Stock is held on the items: rice 2 × 2, coffee 1 × 2; the bundle has no stock rows.
    expect((await stockOf(rice.variantId)).reservedQuantity).toBe(riceBefore.reservedQuantity + 4);
    expect((await stockOf(coffee.variantId)).reservedQuantity).toBe(
      coffeeBefore.reservedQuantity + 2,
    );
    expect(await prisma.stockLevel.count({ where: { variantId: bundleVariantId } })).toBe(0);

    // Coffee left: 4 − 2 = 2 → 2 bundles; buying coffee on its own takes from the same units.
    const second = await shopper(app);
    await second.client
      .post('/api/v1/cart/items')
      .send({ variantId: bundleVariantId, quantity: 3 })
      .expect(409);
    await order(second, [{ variantId: coffee.variantId, quantity: 2 }], 'COD');
    const third = await shopper(app);
    await third.client
      .post('/api/v1/cart/items')
      .send({ variantId: bundleVariantId, quantity: 1 })
      .expect(409);
    const sold = storefrontProductSchema.parse(
      (await request(app).get(`/api/v1/catalog/products/${bundleId}`).expect(200)).body,
    );
    expect(sold.variants[0]).toMatchObject({ availableQuantity: 0, available: false });

    // The parcel ships (items leave stock) and comes back undelivered (items return).
    const so = placed.sellerOrders[0]!;
    const shipment = await acceptAndShip(seller.client, so.id);
    await courier(admin, shipment.id, 'PICKED_UP');
    const riceShipped = await stockOf(rice.variantId);
    expect(riceShipped.quantityOnHand).toBe(riceBefore.quantityOnHand - 4);
    await courier(admin, shipment.id, 'DELIVERY_FAILED');
    await courier(admin, shipment.id, 'RETURNING');
    await courier(admin, shipment.id, 'RETURNED');
    expect((await sellerOrderOf(seller.client, so.id)).status).toBe('RETURNED_TO_SELLER');
    expect((await stockOf(rice.variantId)).quantityOnHand).toBe(riceBefore.quantityOnHand);
    // The separate coffee order is only held (not shipped): on hand is back where it was.
    expect((await stockOf(coffee.variantId)).quantityOnHand).toBe(coffeeBefore.quantityOnHand);
    const ledger = await prisma.inventoryMovement.findMany({
      where: { variantId: { in: [rice.variantId, coffee.variantId] }, type: 'RETURN_RESTOCK' },
    });
    expect(ledger.map((m) => m.quantityChange).sort()).toEqual([2, 4]);
  }, 90_000);

  it('releases the items when an order with a bundle is cancelled', async () => {
    await seller.client
      .post('/api/v1/inventory/movements')
      .send({
        warehouseId: seller.warehouseId,
        variantId: coffee.variantId,
        type: 'STOCK_IN',
        quantity: 6,
      })
      .expect(201);
    const buyer = await shopper(app);
    const before = await stockOf(rice.variantId);
    const placed = await order(buyer, [{ variantId: bundleVariantId, quantity: 1 }], 'COD');
    expect((await stockOf(rice.variantId)).reservedQuantity).toBe(before.reservedQuantity + 2);
    await buyer.client
      .post(`/api/v1/account/orders/${placed.id}/cancel`)
      .send({ reason: 'Changed my mind' })
      .expect(200);
    expect((await stockOf(rice.variantId)).reservedQuantity).toBe(before.reservedQuantity);
  }, 60_000);

  it('cannot be sold while an item inside it is off sale', async () => {
    await seller.client.post(`/api/v1/products/${coffee.productId}/deactivate`).expect(201);
    const page = storefrontProductSchema.parse(
      (await request(app).get(`/api/v1/catalog/products/${bundleId}`).expect(200)).body,
    );
    expect(page.variants[0]).toMatchObject({ availableQuantity: 0, available: false });
    const buyer = await shopper(app);
    await buyer.client
      .post('/api/v1/cart/items')
      .send({ variantId: bundleVariantId, quantity: 1 })
      .expect(409);
    await seller.client.post(`/api/v1/products/${coffee.productId}/activate`).expect(201);
  });

  it('sends an approved bundle back to review when its items change', async () => {
    const changed = productDetailSchema.parse(
      (
        await seller.client
          .put(`/api/v1/products/${bundleId}/bundle-items`)
          .send({
            items: [
              { variantId: rice.variantId, quantity: 1 },
              { variantId: coffee.variantId, quantity: 2 },
            ],
          })
          .expect(200)
      ).body,
    );
    expect(changed.status).toBe('PENDING_APPROVAL');
    await admin
      .post(`/api/v1/products/${bundleId}/review`)
      .send({ decision: 'APPROVE' })
      .expect(201);
  });

  it('lets staff build and change a bundle on a seller’s behalf, approved straight away', async () => {
    await admin
      .post('/api/v1/products/admin-bundles')
      .send({
        sellerId: seller.sellerId,
        storeId: seller.storeId,
        categoryId,
        name: 'Mixed seller pack',
        sku: unique('ADM').toUpperCase(),
        regularPrice: '400.00',
        items: [
          { variantId: rice.variantId, quantity: 1 },
          { variantId: foreign.variantId, quantity: 1 },
        ],
      })
      .expect(422);
    const created = productDetailSchema.parse(
      (
        await admin
          .post('/api/v1/products/admin-bundles')
          .send({
            sellerId: seller.sellerId,
            storeId: seller.storeId,
            categoryId,
            name: `Staff pack ${unique('s')}`,
            sku: unique('ADM').toUpperCase(),
            regularPrice: '420.00',
            salePrice: '399.00',
            items: [
              { variantId: rice.variantId, quantity: 1 },
              { variantId: coffee.variantId, quantity: 1 },
            ],
          })
          .expect(201)
      ).body,
    );
    expect(created).toMatchObject({ type: 'BUNDLE', status: 'ACTIVE' });
    expect(created.variants[0]).toMatchObject({ regularPrice: '420.00', salePrice: '399.00' });
    // No photo of its own: the first item's photo stands in.
    expect(created.thumbnailUrl).not.toBeNull();

    const updated = productDetailSchema.parse(
      (
        await admin
          .patch(`/api/v1/products/${created.id}/admin-bundle`)
          .send({ regularPrice: '450.00', salePrice: null })
          .expect(200)
      ).body,
    );
    expect(updated.variants[0]).toMatchObject({ regularPrice: '450.00', salePrice: null });
    expect(updated.status).toBe('ACTIVE');

    // The seller sees it among their products; a bundle cannot contain a bundle.
    const mine = (await seller.client.get('/api/v1/products/mine?pageSize=100').expect(200))
      .body as { items: { id: string; type: string }[] };
    expect(mine.items.find((p) => p.id === created.id)).toMatchObject({ type: 'BUNDLE' });
    await seller.client
      .put(`/api/v1/products/${bundleId}/bundle-items`)
      .send({ items: [{ variantId: created.variants[0]!.id, quantity: 2 }] })
      .expect(422);
    // Staff need a seller to list candidates for.
    await admin.get('/api/v1/products/bundle-candidates').expect(422);
    const listedForStaff = bundleCandidateListSchema.parse(
      (
        await admin
          .get(`/api/v1/products/bundle-candidates?sellerId=${seller.sellerId}&pageSize=100`)
          .expect(200)
      ).body,
    );
    expect(listedForStaff.items.map((c) => c.variantId)).toContain(rice.variantId);
  }, 60_000);

  it('enforces the rules in the database as well', async () => {
    await expect(
      prisma.bundleItem.create({
        data: { bundleId, variantId: foreign.variantId, quantity: 1 },
      }),
    ).rejects.toThrow(/same seller|bundle's seller|belong/);
    await expect(
      prisma.product.update({ where: { id: bundleId }, data: { type: 'STANDARD' } }),
    ).rejects.toThrow(/cannot change/);
  });
});

function request(app: NestExpressApplication) {
  return supertest(app.getHttpServer());
}
