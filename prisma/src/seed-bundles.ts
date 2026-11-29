import { Prisma, type PrismaClient } from './generated/prisma/client';

/**
 * Demo bundle (development only): Click & Type's keyboard and white mouse sold together.
 * Bought separately they cost ₱2,798 (keyboard on sale at ₱2,199 + mouse ₱599); the bundle is
 * ₱2,499. Its stock is the items' stock. Idempotent: skipped once the bundle exists.
 */
export async function ensureDemoBundles(prisma: PrismaClient): Promise<boolean> {
  const seller = await prisma.seller.findFirst({
    where: { owner: { email: 'seller3.owner@marketplace.local' } },
    include: { stores: true },
  });
  const store = seller?.stores.find((s) => s.slug === 'click-and-type');
  if (!seller || !store) return false;
  const slug = 'keytap-desk-set-bundle';
  if (await prisma.product.findUnique({ where: { storeId_slug: { storeId: store.id, slug } } })) {
    return false;
  }
  const [keyboard, mouse] = await Promise.all([
    prisma.productVariant.findUnique({
      where: { sellerId_sku: { sellerId: seller.id, sku: 'KT-KB-TKL' } },
    }),
    prisma.productVariant.findUnique({
      where: { sellerId_sku: { sellerId: seller.id, sku: 'KT-MOUSE-WHT' } },
    }),
  ]);
  const category = await prisma.category.findUnique({ where: { slug: 'computer-accessories' } });
  const brand = await prisma.brand.findUnique({ where: { slug: 'keytap' } });
  if (!keyboard || !mouse || !category) return false;
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const bundle = await tx.product.create({
      data: {
        sellerId: seller.id,
        storeId: store.id,
        categoryId: category.id,
        brandId: brand?.id ?? null,
        name: 'Keytap Desk Set (Keyboard + Mouse)',
        slug,
        type: 'BUNDLE',
        description:
          'Everything for a new desk: the Keytap Mechanical Keyboard and the Silent Wireless Mouse in white, packed together.',
        status: 'ACTIVE',
        submittedAt: now,
        approvedAt: now,
        reviewedAt: now,
        createdById: seller.ownerId,
        variants: {
          create: {
            sellerId: seller.id,
            sku: 'KT-DESK-SET',
            title: 'Default',
            regularPrice: new Prisma.Decimal('2499.00'),
            weightGrams: (keyboard.weightGrams ?? 0) + (mouse.weightGrams ?? 0),
          },
        },
        events: {
          create: [
            { type: 'CREATED', toStatus: 'DRAFT', actorId: seller.ownerId },
            {
              type: 'APPROVED',
              fromStatus: 'PENDING_APPROVAL',
              toStatus: 'ACTIVE',
              note: 'Demo data',
            },
          ],
        },
      },
    });
    await tx.bundleItem.createMany({
      data: [
        { bundleId: bundle.id, variantId: keyboard.id, quantity: 1, position: 0 },
        { bundleId: bundle.id, variantId: mouse.id, quantity: 1, position: 1 },
      ],
    });
  });
  return true;
}

interface DemoBundle {
  slug: string;
  name: string;
  categorySlug: string;
  brandSlug: string;
  description: string;
  sku: string;
  price: string;
  items: { sku: string; quantity: number }[];
}

/** We Provide's demo bundles (prices are placeholders, like its products'). */
const WE_PROVIDE_BUNDLES: DemoBundle[] = [
  {
    slug: 'glw-rejuvenating-set',
    name: 'GLW Rejuvenating Set (Facial Wash + Toner + Day Cream)',
    categorySlug: 'skin-care',
    brandSlug: 'glw-rejuvenating',
    description:
      'The GLW Rejuvenating routine in one box: Facial Wash 50 mL, Gentle Exfoliating & Pore-Refining Toner 50 mL and Day Cream.',
    sku: 'GLW-REJ-SET',
    price: '1199.00',
    items: [
      { sku: 'GLW-REJ-WASH-50', quantity: 1 },
      { sku: 'GLW-REJ-TONER-50', quantity: 1 },
      { sku: 'GLW-REJ-DAYCREAM', quantity: 1 },
    ],
  },
  {
    slug: 'glw-essentials-roll-on-collection',
    name: 'GLW Essentials Roll-On Collection (4 × 10 mL)',
    categorySlug: 'essential-oils',
    brandSlug: 'glw-essentials',
    description:
      'All four GLW Essentials massage oil roll-ons: Mellow (lemon), Vitality (frankincense), Dreamy (lavender) and Breezy (peppermint), 10 mL each. For external use only.',
    sku: 'GLW-ROLLON-SET4',
    price: '999.00',
    items: [
      { sku: 'GLW-MELLOW-LEMON', quantity: 1 },
      { sku: 'GLW-VITALITY-FRANK', quantity: 1 },
      { sku: 'GLW-DREAMY-LAVENDER', quantity: 1 },
      { sku: 'GLW-BREEZY-PEPPERMINT', quantity: 1 },
    ],
  },
];

/** We Provide's bundles, once its products exist. Returns how many were created. */
export async function ensureWeProvideBundles(prisma: PrismaClient): Promise<number> {
  const seller = await prisma.seller.findFirst({
    where: { owner: { email: 'weprovide.owner@marketplace.local' } },
    include: { stores: true },
  });
  const store = seller?.stores.find((s) => s.slug === 'we-provide');
  if (!seller || !store) return 0;
  let created = 0;
  for (const spec of WE_PROVIDE_BUNDLES) {
    const exists = await prisma.product.findUnique({
      where: { storeId_slug: { storeId: store.id, slug: spec.slug } },
    });
    if (exists) continue;
    const items = await prisma.productVariant.findMany({
      where: { sellerId: seller.id, sku: { in: spec.items.map((i) => i.sku) } },
    });
    if (items.length !== spec.items.length) continue;
    const category = await prisma.category.findUniqueOrThrow({
      where: { slug: spec.categorySlug },
    });
    const brand = await prisma.brand.findUnique({ where: { slug: spec.brandSlug } });
    const bySku = new Map(items.map((v) => [v.sku, v]));
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const bundle = await tx.product.create({
        data: {
          sellerId: seller.id,
          storeId: store.id,
          categoryId: category.id,
          brandId: brand?.id ?? null,
          name: spec.name,
          slug: spec.slug,
          type: 'BUNDLE',
          description: spec.description,
          status: 'ACTIVE',
          submittedAt: now,
          approvedAt: now,
          reviewedAt: now,
          createdById: seller.ownerId,
          variants: {
            create: {
              sellerId: seller.id,
              sku: spec.sku,
              title: 'Default',
              regularPrice: new Prisma.Decimal(spec.price),
              weightGrams: spec.items.reduce(
                (g, i) => g + (bySku.get(i.sku)!.weightGrams ?? 0) * i.quantity,
                0,
              ),
            },
          },
          events: {
            create: [
              { type: 'CREATED', toStatus: 'DRAFT', actorId: seller.ownerId },
              {
                type: 'APPROVED',
                fromStatus: 'PENDING_APPROVAL',
                toStatus: 'ACTIVE',
                note: 'Demo data',
              },
            ],
          },
        },
      });
      await tx.bundleItem.createMany({
        data: spec.items.map((i, position) => ({
          bundleId: bundle.id,
          variantId: bySku.get(i.sku)!.id,
          quantity: i.quantity,
          position,
        })),
      });
    });
    created += 1;
  }
  return created;
}

/**
 * We Provide theme demo: the store's products first among the featured products. Leaves them
 * alone once created, so admins can reorder or remove them.
 */
export async function ensureWeProvideHighlights(prisma: PrismaClient): Promise<void> {
  const store = await prisma.store.findFirst({ where: { slug: 'we-provide' } });
  if (!store) return;
  const products = await prisma.product.findMany({
    where: { storeId: store.id, status: 'ACTIVE' },
    orderBy: [{ type: 'desc' }, { createdAt: 'asc' }],
    take: 10,
  });
  for (const [index, product] of products.entries()) {
    await prisma.featuredProduct.upsert({
      where: { productId: product.id },
      // Before the other demo picks (positions 0 and up).
      create: { productId: product.id, position: index - products.length },
      update: {},
    });
  }
}
