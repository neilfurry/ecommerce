import {
  toDisplayError,
  useSession,
  useToggleWishlist,
  useWishlist,
} from '@marketplace/api-client';
import type { ProductCard as Card } from '@marketplace/validation';
import { Badge, Button, buttonVariants, cn, formatMoney, Skeleton, toast } from '@marketplace/ui';
import { HeartIcon, ImageIcon, ShoppingCartIcon, ZapIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useShoppingCart } from '../../hooks/use-shopping-cart';
import { productPath } from '../../lib/paths';
import { Stars } from './rating';

const percentOff = (price: string, regular: string) => {
  const off = Math.round((1 - Number(price) / Number(regular)) * 100);
  return off >= 1 ? off : 0;
};

/** Heart in the photo's corner: saves to the wishlist (visitors are asked to sign in). */
function WishlistButton({ product }: { product: Card }) {
  const session = useSession();
  const signedIn = !!session.data;
  const wishlist = useWishlist(signedIn);
  const toggle = useToggleWishlist();
  const navigate = useNavigate();
  const location = useLocation();
  const saved = !!wishlist.data?.items.some((p) => p.id === product.id);
  return (
    <button
      type="button"
      aria-pressed={signedIn ? saved : undefined}
      aria-label={
        saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`
      }
      disabled={toggle.isPending}
      onClick={() => {
        if (!signedIn) {
          void navigate('/sign-in', { state: { from: location.pathname + location.search } });
          return;
        }
        toggle.mutate(
          { productId: product.id, saved },
          {
            onSuccess: () =>
              toast.success(saved ? 'Removed from your wishlist' : 'Saved to your wishlist'),
            onError: (e) => toast.error(toDisplayError(e)?.message ?? 'Could not update.'),
          },
        );
      }}
      className="absolute top-2 right-2 z-10 flex size-8 items-center justify-center rounded-full bg-card/95 text-brand shadow-sm transition-colors hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <HeartIcon className={cn('size-4', saved && 'fill-current')} aria-hidden="true" />
    </button>
  );
}

/** Adds a single-option product straight to the cart; otherwise opens its page. */
function AddToCartButton({ product }: { product: Card }) {
  const cart = useShoppingCart();
  const [busy, setBusy] = useState(false);
  if (!product.inStock) {
    return (
      <Button size="sm" variant="secondary" disabled className="relative z-10 w-full">
        Out of stock
      </Button>
    );
  }
  if (!product.quickAdd) {
    // Looks like a button, but a click falls through to the card's link (the product page),
    // so there is no second link to the same place.
    return (
      <span
        aria-hidden="true"
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full')}
      >
        Choose options
      </span>
    );
  }
  const { variantId, quantity } = product.quickAdd;
  return (
    <Button
      size="sm"
      className="relative z-10 w-full"
      aria-label={`Add ${product.name} to cart`}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await cart.add(variantId, quantity);
          toast.success('Added to cart', { description: product.name });
        } catch (error) {
          toast.error(toDisplayError(error)?.message ?? 'Could not add to cart.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <ShoppingCartIcon aria-hidden="true" /> {busy ? 'Adding…' : 'Add to Cart'}
    </Button>
  );
}

/** A product tile: photo, name, rating, current price (sale or flash) and Add to Cart. */
export function ProductCard({
  product,
  className,
  compact = false,
}: {
  product: Card;
  className?: string;
  /** Photo, name and rating only (the "Best Sellers" tiles). */
  compact?: boolean;
}) {
  const off = percentOff(product.fromPrice, product.regularFromPrice);
  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md',
        className,
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-muted/60">
        {product.thumbnailUrl ? (
          // Absolute, so a tall photo is cropped to the square instead of stretching the card.
          <img
            src={product.thumbnailUrl}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <ImageIcon className="size-10" aria-hidden="true" />
          </div>
        )}
        {compact ? null : (
          <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
            {product.flashSale ? (
              <Badge className="gap-1 rounded-full bg-red-600 text-white hover:bg-red-600">
                <ZapIcon className="size-3" aria-hidden="true" /> Flash sale
              </Badge>
            ) : off > 0 ? (
              <Badge className="rounded-full bg-primary text-primary-foreground hover:bg-primary">
                Sale −{off}%
              </Badge>
            ) : null}
            {product.isBundle ? (
              <Badge className="rounded-full bg-brand text-brand-foreground hover:bg-brand">
                Bundle
              </Badge>
            ) : null}
            {product.wholesaleAvailable ? (
              <Badge variant="secondary" className="rounded-full">
                Wholesale
              </Badge>
            ) : null}
          </div>
        )}
        {compact ? null : <WishlistButton product={product} />}
        {!product.inStock ? (
          <div className="absolute inset-x-0 bottom-0 bg-background/85 py-1 text-center text-xs font-medium">
            Out of stock
          </div>
        ) : null}
      </div>
      <div className={cn('flex flex-1 flex-col gap-1 p-3', compact && 'items-center text-center')}>
        <h3 className="line-clamp-2 text-sm leading-snug font-medium">
          <Link
            to={productPath(product)}
            className="after:absolute after:inset-0 focus:outline-none"
          >
            {product.name}
          </Link>
        </h3>
        {compact ? null : <p className="text-xs text-muted-foreground">{product.storeName}</p>}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {product.ratingCount > 0 ? (
            <>
              <Stars value={product.ratingAverage} />
              <span>({product.ratingCount})</span>
            </>
          ) : (
            <span>No reviews yet</span>
          )}
          {!compact && product.soldCount > 0 ? <span>· {product.soldCount} sold</span> : null}
        </p>
        {compact ? null : (
          <div className="mt-auto space-y-2 pt-1">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-base font-semibold text-heading">
                {formatMoney(product.fromPrice, product.currency)}
              </span>
              {off > 0 ? (
                <span className="text-xs text-muted-foreground line-through">
                  {formatMoney(product.regularFromPrice, product.currency)}
                </span>
              ) : null}
            </p>
            <AddToCartButton product={product} />
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductGrid({ products, className }: { products: Card[]; className?: string }) {
  return (
    <ul
      className={cn(
        'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5',
        className,
      )}
    >
      {products.map((p) => (
        <li key={p.id} className="flex">
          <ProductCard product={p} className="w-full" />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <ul
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"
      aria-label="Loading products"
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="space-y-2">
          <Skeleton className="aspect-square w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-1/3" />
        </li>
      ))}
    </ul>
  );
}

/** A horizontally scrolling row on phones, a grid row on wider screens. */
export function ProductRail({ products }: { products: Card[] }) {
  return (
    <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-5">
      {products.map((p) => (
        <li key={p.id} className="flex w-40 shrink-0 snap-start sm:w-auto">
          <ProductCard product={p} className="w-full" />
        </li>
      ))}
    </ul>
  );
}
