import type { Prisma } from '@marketplace/database';

/**
 * Bundles have no stock of their own: a bundle can be sold as many times as its scarcest item
 * allows. This is the TypeScript side; the SQL function bundle_available_units does the same
 * for search (keep them in step).
 */

/** Prisma include for a product's bundle items with what availability needs. */
export const bundleItemsStockInclude = {
  orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  include: {
    variant: {
      select: {
        id: true,
        productId: true,
        sku: true,
        title: true,
        regularPrice: true,
        salePrice: true,
        saleStartsAt: true,
        saleEndsAt: true,
        weightGrams: true,
        trackInventory: true,
        status: true,
        product: {
          select: {
            name: true,
            slug: true,
            status: true,
            images: { orderBy: { position: 'asc' }, take: 1 },
          },
        },
        images: { orderBy: { position: 'asc' }, take: 1 },
        stockLevels: {
          where: { warehouse: { status: 'ACTIVE' } },
          select: { quantityOnHand: true, reservedQuantity: true },
        },
      },
    },
  },
} satisfies Prisma.Product$bundleItemsArgs;

type ImageRow = { id: string; thumbnailFileId: string; fileId: string };

/** A bundle without its own photo shows its first item's. */
export function bundleFallbackImage(
  items: { variant: { images: ImageRow[]; product: { images: ImageRow[] } } }[],
): ImageRow | undefined {
  for (const item of items) {
    const image = item.variant.images[0] ?? item.variant.product.images[0];
    if (image) return image;
  }
  return undefined;
}

export interface BundleItemStock {
  quantity: number;
  variant: {
    trackInventory: boolean;
    status: string;
    product: { status: string };
    stockLevels: { quantityOnHand: number; reservedQuantity: number }[];
  };
}

/**
 * Bundles that can be sold now: the smallest of (item's available stock ÷ units per bundle).
 * 0 when the bundle is empty or an item is not on sale; null when no item tracks stock.
 */
export function bundleAvailability(items: BundleItemStock[]): number | null {
  if (items.length === 0) return 0;
  let result: number | null = null;
  for (const item of items) {
    if (item.variant.status !== 'ACTIVE' || item.variant.product.status !== 'ACTIVE') return 0;
    if (!item.variant.trackInventory) continue;
    const available = Math.max(
      0,
      item.variant.stockLevels.reduce((s, l) => s + l.quantityOnHand - l.reservedQuantity, 0),
    );
    const units = Math.floor(available / item.quantity);
    result = result === null ? units : Math.min(result, units);
  }
  return result;
}
