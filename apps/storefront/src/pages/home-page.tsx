import { toDisplayError, useHomePage } from '@marketplace/api-client';
import type { BannerDto, HomePage as Home, ProductCard as Card } from '@marketplace/validation';
import { Button, cn, ErrorState, Skeleton } from '@marketplace/ui';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlowerIcon,
  GiftIcon,
  LeafIcon,
  PillIcon,
  StoreIcon,
  ZapIcon,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { RuledHeading } from '../components/brand/site-chrome';
import { Countdown } from '../components/shop/countdown';
import { ProductCard } from '../components/shop/product-card';
import {
  BRAND,
  BUNDLES_PATH,
  FEATURED_CATEGORIES,
  type FeaturedCategory,
  WELLNESS_ROOT_SLUG,
} from '../lib/brand';

const container = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';

/** "Featured Products ——— View All →" */
function SectionHeader({
  id,
  title,
  link,
  aside,
}: {
  id: string;
  title: string;
  link?: { to: string; label: string };
  aside?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={id} className="font-serif text-2xl font-semibold text-heading sm:text-3xl">
          {title}
        </h2>
        {aside}
      </div>
      {link ? (
        <Link
          to={link.to}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          {link.label} <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

// ---- Hero -----------------------------------------------------------------------------------

/** The brand's own slide: headline, promise and "Shop now", with the product photograph. */
function BrandSlide({ shopPath }: { shopPath: string }) {
  return (
    <div className="relative grid h-full items-center gap-4 md:grid-cols-[1.25fr_1fr]">
      <div className="relative z-10 space-y-4 px-6 py-8 sm:px-10 md:py-0 lg:px-14">
        <h1 className="font-serif text-4xl leading-[1.08] font-semibold text-heading sm:text-5xl lg:text-[3.6rem]">
          Wellness Begins
          <span className="block font-normal text-brand italic">with What You Choose.</span>
        </h1>
        <p className="max-w-md text-base text-foreground/85 sm:text-lg">
          Premium Food Supplements, Essential Oils, and Rejuvenating Essentials for a Healthier,
          Happier You.
        </p>
        <Button asChild variant="brand" size="pill">
          <Link to={shopPath}>
            Shop Now <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <img
        src={BRAND.images.hero}
        alt="We Provide supplements, essential oil and rejuvenating cream on a wooden stand among leaves and flowers"
        className="hidden h-full w-full object-cover [mask-image:linear-gradient(to_right,transparent,black_22%)] md:block"
      />
    </div>
  );
}

function BannerSlide({ banner }: { banner: BannerDto }) {
  const body = (
    <div className="relative h-full">
      <img src={banner.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent" />
      <div className="absolute inset-y-0 left-0 flex max-w-xl flex-col justify-center gap-2 p-6 text-white sm:p-12">
        <p className="font-serif text-3xl font-semibold sm:text-5xl">{banner.title}</p>
        {banner.subtitle ? <p className="text-sm sm:text-lg">{banner.subtitle}</p> : null}
      </div>
    </div>
  );
  return banner.linkUrl ? (
    <Link to={banner.linkUrl} className="block h-full focus-visible:ring-2 focus-visible:ring-ring">
      {body}
    </Link>
  ) : (
    body
  );
}

/**
 * The brand slide first, then any hero banners set in the Admin Console. Moves every 7 s,
 * pausing while the pointer or keyboard focus is on it, and stops once the shopper picks a
 * slide.
 */
function Hero({ banners, shopPath }: { banners: BannerDto[]; shopPath: string }) {
  const count = banners.length + 1;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (count < 2 || paused || chosen) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), 7000);
    return () => window.clearInterval(timer);
  }, [count, paused, chosen]);
  const go = (next: number) => {
    setChosen(true);
    setIndex((next + count) % count);
  };
  const current = index % count;
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Highlights"
      className="relative overflow-hidden bg-gradient-to-br from-[#f7f2e4] via-[#eef0dd] to-[#dfe9cd] dark:from-[#1a2419] dark:via-[#162016] dark:to-[#122012]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div aria-live={chosen ? 'polite' : 'off'} className="h-[22rem] sm:h-[26rem] lg:h-[28rem]">
        {current === 0 ? (
          <BrandSlide shopPath={shopPath} />
        ) : (
          <>
            <h1 className="sr-only">Wellness begins with what you choose</h1>
            <BannerSlide banner={banners[current - 1]!} />
          </>
        )}
      </div>
      {/* The brown and green wave along the bottom edge. */}
      <svg
        viewBox="0 0 1440 60"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-8 w-full sm:h-12"
        aria-hidden="true"
      >
        <path d="M0 40 C 360 0, 720 70, 1440 20 L1440 60 L0 60 Z" className="fill-brand/80" />
        <path d="M0 50 C 420 20, 860 75, 1440 38 L1440 60 L0 60 Z" className="fill-background" />
      </svg>
      {count > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(current - 1)}
            className="absolute top-1/2 left-3 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-card/95 text-foreground shadow-md hover:bg-card focus-visible:ring-2 sm:flex focus-visible:ring-ring focus-visible:outline-none"
          >
            <ChevronLeftIcon className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(current + 1)}
            className="absolute top-1/2 right-3 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-card/95 text-foreground shadow-md hover:bg-card focus-visible:ring-2 sm:flex focus-visible:ring-ring focus-visible:outline-none"
          >
            <ChevronRightIcon className="size-5" aria-hidden="true" />
          </button>
          <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-2 sm:bottom-5">
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show slide ${i + 1} of ${count}`}
                aria-current={i === current}
                onClick={() => go(i)}
                className={cn(
                  'size-2.5 rounded-full border border-white transition-colors',
                  i === current ? 'bg-white' : 'bg-white/30',
                )}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

// ---- Categories -----------------------------------------------------------------------------

const CATEGORY_ICONS = { pill: PillIcon, leaf: LeafIcon, lotus: FlowerIcon, gift: GiftIcon };

function CategoryCard({ category, to }: { category: FeaturedCategory; to: string }) {
  const Icon = CATEGORY_ICONS[category.icon];
  return (
    <Link
      to={to}
      className="group block overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <img
        src={category.image}
        alt=""
        className="aspect-[16/5] w-full object-cover transition-transform group-hover:scale-[1.03]"
      />
      <span className="flex flex-col items-start gap-1 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
        <span className="-mt-8 flex size-10 shrink-0 sm:-mt-9 sm:size-12 items-center justify-center rounded-full border-4 border-card bg-brand/15 text-brand">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-medium sm:text-base">{category.label}</span>
          <span className="inline-flex items-center gap-1 text-xs text-brand">
            Shop Now <ArrowRightIcon className="size-3" aria-hidden="true" />
          </span>
        </span>
      </span>
    </Link>
  );
}

/** The four wellness cards from the design (those whose category exists), then the rest. */
function Categories({ categories }: { categories: Home['categories'] }) {
  const slugs = new Set(categories.flatMap((c) => [c.slug, ...c.children.map((k) => k.slug)]));
  const featured = FEATURED_CATEGORIES.filter((c) => c.slug === null || slugs.has(c.slug));
  const others = categories.filter((c) => c.slug !== WELLNESS_ROOT_SLUG).slice(0, 12);
  return (
    <section aria-labelledby="home-categories" className={cn(container, 'py-10')}>
      <RuledHeading id="home-categories" className="mb-6">
        Shop by Category
      </RuledHeading>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {featured.map((c) => (
          <li key={c.label}>
            <CategoryCard category={c} to={c.slug ? `/c/${c.slug}` : BUNDLES_PATH} />
          </li>
        ))}
      </ul>
      {others.length > 0 ? (
        <nav aria-label="More categories" className="mt-5">
          <ul className="flex flex-wrap justify-center gap-2">
            {others.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/c/${c.slug}`}
                  className="inline-flex rounded-full border bg-card px-4 py-1.5 text-sm hover:border-brand hover:text-brand"
                >
                  {c.name}
                </Link>
              </li>
            ))}
            <li>
              <Link
                to="/search"
                className="inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-medium text-primary hover:underline"
              >
                All products <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </section>
  );
}

// ---- Product rows ---------------------------------------------------------------------------

/** A row of cards that scrolls sideways, with arrows on wider screens. */
function ProductCarousel({ products, label }: { products: Card[]; label: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const scroll = (direction: 1 | -1) =>
    ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div className="relative">
      <ul
        ref={ref}
        aria-label={label}
        className="-mx-4 flex snap-x gap-4 overflow-x-auto scroll-smooth px-4 pt-1 pb-3 sm:mx-0 sm:px-1"
      >
        {products.map((p) => (
          <li
            key={p.id}
            className="flex w-[calc(50%-0.5rem)] shrink-0 snap-start sm:w-[calc(33.333%-0.7rem)] lg:w-[calc(20%-0.8rem)]"
          >
            <ProductCard product={p} className="w-full" />
          </li>
        ))}
      </ul>
      {products.length > 5 ? (
        <>
          <button
            type="button"
            aria-label={`Scroll ${label} left`}
            onClick={() => scroll(-1)}
            className="absolute top-1/2 -left-4 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-card shadow-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:flex"
          >
            <ChevronLeftIcon className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Scroll ${label} right`}
            onClick={() => scroll(1)}
            className="absolute top-1/2 -right-4 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-card shadow-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:flex"
          >
            <ChevronRightIcon className="size-5" aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  );
}

function ProductSection({
  id,
  title,
  products,
  link,
  aside,
}: {
  id: string;
  title: string;
  products: Card[];
  link?: { to: string; label: string };
  aside?: ReactNode;
}) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby={id} className={cn(container, 'py-6')}>
      <SectionHeader id={id} title={title} link={link} aside={aside} />
      <ProductCarousel products={products} label={title} />
    </section>
  );
}

/** Best sellers as small tiles beside the "About We Provide" story. */
function BestSellersAndAbout({ products }: { products: Card[] }) {
  return (
    <section className={cn(container, 'grid gap-6 py-8 lg:grid-cols-2')}>
      {products.length > 0 ? (
        <div aria-labelledby="home-best-sellers">
          <SectionHeader
            id="home-best-sellers"
            title="Best Sellers"
            link={{ to: '/search?sort=best_selling', label: 'View All' }}
          />
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {products.slice(0, 3).map((p) => (
              <li key={p.id} className="flex">
                <ProductCard product={p} compact className="w-full" />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div
        aria-labelledby="home-about"
        className={cn(
          'relative grid overflow-hidden rounded-2xl bg-gradient-to-r from-[#f3eedf] to-[#e7ecd5] sm:grid-cols-[1.4fr_1fr] dark:from-[#1c261b] dark:to-[#1a2818]',
          products.length === 0 && 'lg:col-span-2',
        )}
      >
        <div className="space-y-3 p-6 sm:p-8">
          <h2
            id="home-about"
            className="font-serif text-2xl font-semibold text-heading sm:text-3xl"
          >
            About {BRAND.name}
          </h2>
          <p className="text-sm leading-relaxed text-foreground/85">{BRAND.about}</p>
          <Button asChild variant="brand" className="rounded-full">
            <Link to="/about">
              Our Story <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <img
          src={BRAND.images.about}
          alt="A smiling woman with arms open, enjoying fresh air among green leaves"
          className="hidden h-full w-full object-cover sm:block"
        />
      </div>
    </section>
  );
}

// ---- Page -----------------------------------------------------------------------------------

export function HomePage() {
  const home = useHomePage();
  if (home.isPending) {
    return (
      <div aria-label="Loading">
        <Skeleton className="h-[22rem] w-full rounded-none sm:h-[26rem]" />
        <div className={cn(container, 'space-y-6 py-8')}>
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }
  if (home.isError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState
          title="The store could not be loaded"
          message={toDisplayError(home.error)?.message ?? 'Please try again.'}
          requestId={toDisplayError(home.error)?.requestId}
          onRetry={() => void home.refetch()}
        />
      </div>
    );
  }
  const data = home.data;
  const wellness = data.categories.find((c) => c.slug === WELLNESS_ROOT_SLUG);
  const shopPath = wellness ? `/c/${wellness.slug}` : '/search';
  // Featured products are chosen in the Admin Console; until then, show recommendations.
  const featured = data.featuredProducts.length > 0 ? data.featuredProducts : data.recommended;
  return (
    <div>
      <Hero banners={data.heroBanners} shopPath={shopPath} />

      {data.categories.length > 0 ? <Categories categories={data.categories} /> : null}

      {data.flashSale ? (
        <ProductSection
          id="home-flash-sale"
          title={data.flashSale.title}
          products={data.flashSale.products}
          aside={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-sm font-semibold text-white">
              <ZapIcon className="size-4" aria-hidden="true" /> Ends in{' '}
              <Countdown until={data.flashSale.endsAt} />
            </span>
          }
        />
      ) : null}

      <ProductSection
        id="home-featured"
        title={data.featuredProducts.length > 0 ? 'Featured Products' : 'Recommended for You'}
        products={featured}
        link={{ to: '/search', label: 'View All' }}
      />

      <BestSellersAndAbout products={data.bestSellers} />

      {data.promoBanners.length > 0 ? (
        <section
          aria-label="Promotions"
          className={cn(container, 'grid gap-4 py-6 sm:grid-cols-2')}
        >
          {data.promoBanners.map((b) => {
            const tile = (
              <div className="relative aspect-[3/1]">
                <img src={b.imageUrl} alt="" className="size-full object-cover" />
                <div className="absolute inset-0 flex flex-col justify-center bg-gradient-to-r from-black/55 to-transparent p-5 text-white">
                  <p className="font-serif text-xl font-semibold">{b.title}</p>
                  {b.subtitle ? <p className="text-sm">{b.subtitle}</p> : null}
                </div>
              </div>
            );
            return (
              <div key={b.id} className="overflow-hidden rounded-xl border">
                {b.linkUrl ? (
                  <Link
                    to={b.linkUrl}
                    className="block focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {tile}
                  </Link>
                ) : (
                  tile
                )}
              </div>
            );
          })}
        </section>
      ) : null}

      {data.featuredProducts.length > 0 ? (
        <ProductSection
          id="home-recommended"
          title="Recommended for You"
          products={data.recommended}
        />
      ) : null}

      {data.featuredStores.length > 0 ? (
        <section aria-labelledby="home-stores" className={cn(container, 'py-8')}>
          <SectionHeader id="home-stores" title="Featured Stores" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.featuredStores.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/s/${s.slug}`}
                  className="flex h-full items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:border-brand"
                >
                  <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                    {s.logoUrl ? (
                      <img src={s.logoUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <StoreIcon className="text-muted-foreground" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{s.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {[s.city, s.province].filter(Boolean).join(', ') || s.description}
                    </span>
                    <span className="text-xs text-muted-foreground">{s.productCount} products</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
