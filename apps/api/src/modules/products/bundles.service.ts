import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@marketplace/database';
import type { AuthenticatedUser } from '@marketplace/shared-types';
import {
  type AdminCreateBundleRequest,
  type AdminUpdateBundleRequest,
  type BundleCandidateList,
  type BundleCandidatesQuery,
  type ProductDetail,
  type SetBundleItemsRequest,
  slugify,
} from '@marketplace/validation';
import type { RequestContext } from '../../common/auth/auth.decorators';
import { ApiException } from '../../common/errors/api.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { isActive } from '../pricing/price-engine';
import { productImageUrl } from './product-mapping';
import { productNotFound, ProductsService } from './products.service';

type Tx = Prisma.TransactionClient;
type Item = { variantId: string; quantity: number };

const invalid = (message: string, path: string) =>
  new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', message, [
    { path, message },
  ]);
const conflict = (message: string, path?: string) =>
  new ApiException(
    HttpStatus.CONFLICT,
    'CONFLICT',
    message,
    path ? [{ path, message }] : undefined,
  );

/**
 * Bundles: products of type BUNDLE that sell a fixed set of one seller's items at one price
 * (ADR 0040). Sellers build them like any product (created as type BUNDLE, items set here,
 * submitted for approval); administrators can build one from a seller's items on the seller's
 * behalf, approved on creation.
 */
@Injectable()
export class BundlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly audit: AuditService,
  ) {}

  /** Seller: replaces the bundle's items. An approved bundle goes back to review. */
  async setItems(
    user: AuthenticatedUser,
    id: string,
    input: SetBundleItemsRequest,
    context: RequestContext,
  ): Promise<ProductDetail> {
    const { sellerId } = this.products.assertCanEdit(user);
    const product = await this.products.findOwn(sellerId, id);
    this.assertBundle(product);
    if (product.status === 'ARCHIVED') throw conflict('Restore the bundle before editing it.');
    const items = normalise(input.items);
    await this.prisma.$transaction(async (tx) => {
      const changed = await this.replaceItemsInTx(tx, product.id, sellerId, items);
      if (changed) await this.products.contentChanged(tx, product, user.id);
      await this.audit.record(
        {
          action: 'product.bundle_items_set',
          actorId: user.id,
          entityType: 'product',
          entityId: id,
          metadata: {
            items,
            backToReview: changed && ['ACTIVE', 'INACTIVE'].includes(product.status),
          },
        },
        context,
        tx,
      );
    });
    return this.products.get(user, id);
  }

  /** Staff: builds a bundle from one seller's items, approved straight away. */
  async adminCreate(
    user: AuthenticatedUser,
    input: AdminCreateBundleRequest,
    context: RequestContext,
  ): Promise<ProductDetail> {
    const seller = await this.prisma.seller.findUnique({ where: { id: input.sellerId } });
    if (!seller) throw invalid('Choose a seller.', 'sellerId');
    if (seller.status !== 'VERIFIED') {
      throw invalid('Bundles can only be made for verified sellers.', 'sellerId');
    }
    const store = await this.prisma.store.findFirst({
      where: { id: input.storeId, sellerId: seller.id },
    });
    if (!store) throw invalid('Choose one of this seller’s stores.', 'storeId');
    if (store.status === 'SUSPENDED') throw invalid('This store is suspended.', 'storeId');
    const category = await this.prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category || category.status !== 'ACTIVE') {
      throw invalid('Choose an active category.', 'categoryId');
    }
    const regular = new Prisma.Decimal(input.regularPrice);
    const sale = input.salePrice ? new Prisma.Decimal(input.salePrice) : null;
    if (sale && !sale.lessThan(regular)) {
      throw invalid('The sale price must be lower than the regular price.', 'salePrice');
    }
    const items = normalise(input.items);
    const slug = await this.freeSlug(store.id, slugify(input.name, 200) || 'bundle');
    const now = new Date();
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            sellerId: seller.id,
            storeId: store.id,
            categoryId: category.id,
            name: input.name.trim(),
            slug,
            description: input.description ?? null,
            type: 'BUNDLE',
            status: 'ACTIVE',
            submittedAt: now,
            approvedAt: now,
            reviewedAt: now,
            reviewedById: user.id,
            reviewNote: 'Created by the marketplace team',
            createdById: user.id,
            variants: {
              create: {
                sellerId: seller.id,
                sku: input.sku,
                title: 'Default',
                optionKey: '',
                regularPrice: regular,
                salePrice: sale,
              },
            },
          },
        });
        await this.replaceItemsInTx(tx, created.id, seller.id, items);
        await tx.productEvent.createMany({
          data: [
            { productId: created.id, type: 'CREATED', toStatus: 'DRAFT', actorId: user.id },
            {
              productId: created.id,
              type: 'APPROVED',
              fromStatus: 'DRAFT',
              toStatus: 'ACTIVE',
              note: 'Bundle created by the marketplace team',
              actorId: user.id,
            },
          ],
        });
        await this.audit.record(
          {
            action: 'product.bundle_created_by_staff',
            actorId: user.id,
            entityType: 'product',
            entityId: created.id,
            metadata: {
              sellerId: seller.id,
              sku: input.sku,
              items,
              regularPrice: regular.toFixed(2),
            },
          },
          context,
          tx,
        );
        return created.id;
      });
      return this.products.get(user, id);
    } catch (error) {
      throw skuConflict(error, input.sku);
    }
  }

  /** Staff: changes a bundle's name, prices or items (no new review: staff decide). */
  async adminUpdate(
    user: AuthenticatedUser,
    id: string,
    input: AdminUpdateBundleRequest,
    context: RequestContext,
  ): Promise<ProductDetail> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { variants: { orderBy: { position: 'asc' }, take: 1 } },
    });
    if (!product) throw productNotFound();
    this.assertBundle(product);
    if (product.status === 'ARCHIVED') throw conflict('The seller archived this bundle.');
    const variant = product.variants[0]!;
    const regular =
      input.regularPrice !== undefined
        ? new Prisma.Decimal(input.regularPrice)
        : variant.regularPrice;
    const sale =
      input.salePrice !== undefined
        ? input.salePrice === null
          ? null
          : new Prisma.Decimal(input.salePrice)
        : variant.salePrice;
    if (sale && !sale.lessThan(regular)) {
      throw invalid('The sale price must be lower than the regular price.', 'salePrice');
    }
    const items = input.items ? normalise(input.items) : null;
    await this.prisma.$transaction(async (tx) => {
      if (input.name !== undefined) {
        await tx.product.update({ where: { id }, data: { name: input.name.trim() } });
      }
      if (input.regularPrice !== undefined || input.salePrice !== undefined) {
        await tx.productVariant.update({
          where: { id: variant.id },
          data: { regularPrice: regular, salePrice: sale },
        });
      }
      if (items) await this.replaceItemsInTx(tx, id, product.sellerId, items);
      await this.audit.record(
        {
          action: 'product.bundle_updated_by_staff',
          actorId: user.id,
          entityType: 'product',
          entityId: id,
          metadata: {
            sellerId: product.sellerId,
            fields: Object.keys(input),
            from: {
              regular: variant.regularPrice.toFixed(2),
              sale: variant.salePrice?.toFixed(2) ?? null,
            },
            to: { regular: regular.toFixed(2), sale: sale?.toFixed(2) ?? null },
            ...(items ? { items } : {}),
          },
        },
        context,
        tx,
      );
    });
    return this.products.get(user, id);
  }

  /**
   * Items that can go in a bundle: active variants of the seller's approved, active products
   * that are not bundles themselves. Sellers see their own; staff name the seller.
   */
  async candidates(
    user: AuthenticatedUser,
    query: BundleCandidatesQuery,
  ): Promise<BundleCandidateList> {
    if (user.app === 'admin' && !user.permissions.includes('catalog.products.read')) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'You do not have permission to do this.',
      );
    }
    const sellerId = user.app === 'admin' ? query.sellerId : user.seller?.id;
    if (!sellerId) throw invalid('Choose a seller.', 'sellerId');
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 20);
    const where: Prisma.ProductVariantWhereInput = {
      sellerId,
      status: 'ACTIVE',
      product: { type: 'STANDARD', status: 'ACTIVE' },
      ...(query.search
        ? {
            OR: [
              { sku: { contains: query.search, mode: 'insensitive' } },
              { title: { contains: query.search, mode: 'insensitive' } },
              { product: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [rows, totalItems] = await Promise.all([
      this.prisma.productVariant.findMany({
        where,
        include: {
          product: {
            select: { name: true, images: { orderBy: { position: 'asc' }, take: 1 } },
          },
          images: { orderBy: { position: 'asc' }, take: 1 },
          stockLevels: {
            where: { warehouse: { status: 'ACTIVE' } },
            select: { quantityOnHand: true, reservedQuantity: true },
          },
        },
        orderBy: [{ product: { name: 'asc' } }, { position: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.productVariant.count({ where }),
    ]);
    const now = new Date();
    return {
      items: rows.map((v) => {
        const image = v.images[0] ?? v.product.images[0];
        const unit =
          v.salePrice && isActive({ startsAt: v.saleStartsAt, endsAt: v.saleEndsAt }, now)
            ? v.salePrice
            : v.regularPrice;
        return {
          variantId: v.id,
          productId: v.productId,
          productName: v.product.name,
          sku: v.sku,
          variantTitle: v.title,
          thumbnailUrl: image
            ? productImageUrl(image.id, image.thumbnailFileId, 'thumbnail')
            : null,
          unitPrice: unit.toFixed(2),
          available: v.trackInventory
            ? Math.max(
                0,
                v.stockLevels.reduce((n, l) => n + l.quantityOnHand - l.reservedQuantity, 0),
              )
            : null,
        };
      }),
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
    };
  }

  // ---- Helpers -------------------------------------------------------------------------------

  private assertBundle(product: { type: string }) {
    if (product.type !== 'BUNDLE') throw conflict('This product is not a bundle.');
  }

  /**
   * Checks the items (the seller's own, approved and on sale, not bundles), replaces the
   * bundle's items and sets the bundle's shipping weight from them. True when they changed.
   */
  private async replaceItemsInTx(
    tx: Tx,
    bundleId: string,
    sellerId: string,
    items: Item[],
  ): Promise<boolean> {
    const variants = await tx.productVariant.findMany({
      where: { id: { in: items.map((i) => i.variantId) } },
      include: { product: { select: { sellerId: true, type: true, status: true, name: true } } },
    });
    const byId = new Map(variants.map((v) => [v.id, v]));
    items.forEach((item, index) => {
      const v = byId.get(item.variantId);
      const path = `items.${index}.variantId`;
      if (!v || v.product.sellerId !== sellerId) {
        throw invalid('Choose items from the same seller’s products.', path);
      }
      if (v.product.type === 'BUNDLE')
        throw invalid('A bundle cannot contain another bundle.', path);
      if (v.status !== 'ACTIVE' || v.product.status !== 'ACTIVE') {
        throw invalid(
          `${v.product.name} (${v.sku}) is not on sale; only approved, active items can go in a bundle.`,
          path,
        );
      }
    });
    const current = await tx.bundleItem.findMany({
      where: { bundleId },
      orderBy: { position: 'asc' },
      select: { variantId: true, quantity: true },
    });
    const changed =
      JSON.stringify(current.map((c) => [c.variantId, c.quantity])) !==
      JSON.stringify(items.map((i) => [i.variantId, i.quantity]));
    if (changed) {
      await tx.bundleItem.deleteMany({ where: { bundleId } });
      await tx.bundleItem.createMany({
        data: items.map((i, position) => ({ bundleId, ...i, position })),
      });
    }
    // Weight for shipping quotes: the items' weights added up (unknown if any item has none).
    const weights = items.map((i) => {
      const w = byId.get(i.variantId)!.weightGrams;
      return w === null ? null : w * i.quantity;
    });
    const weightGrams = weights.includes(null)
      ? null
      : weights.reduce<number>((a, b) => a + (b ?? 0), 0);
    await tx.productVariant.updateMany({
      where: { productId: bundleId },
      // A bundle's own variant never holds stock; its items do.
      data: { weightGrams, trackInventory: true },
    });
    return changed;
  }

  private async freeSlug(storeId: string, base: string): Promise<string> {
    const taken = new Set(
      (
        await this.prisma.product.findMany({
          where: { storeId, slug: { startsWith: base } },
          select: { slug: true },
        })
      ).map((p) => p.slug),
    );
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return slug;
  }
}

/** Items in the given order; quantities as numbers. */
function normalise(items: { variantId: string; quantity: unknown }[]): Item[] {
  return items.map((i) => ({ variantId: i.variantId, quantity: Number(i.quantity) }));
}

function skuConflict(error: unknown, sku: string): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return conflict(`SKU "${sku}" is already used by another of this seller’s products.`, 'sku');
  }
  return error;
}
