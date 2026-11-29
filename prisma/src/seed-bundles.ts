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
