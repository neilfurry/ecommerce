import { APP_NAME } from '@marketplace/config';
import { useApiClient, useEngagement, useSession } from '@marketplace/api-client';
import { UserMenu } from '@marketplace/auth-ui';
import {
  BrandLogo,
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@marketplace/ui';
import { BellIcon, ChevronDownIcon, MenuIcon, ShoppingCartIcon, UserIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  AnnouncementBar,
  NewsletterBand,
  SiteFooter,
  TrustStrip,
} from '../components/brand/site-chrome';
import { BUNDLES_PATH, WELLNESS_ROOT_SLUG } from '../lib/brand';
import { captureAffiliate } from '../lib/affiliate';
import { useCategoryTree } from '../hooks/use-category-tree';
import { SearchBox } from '../components/shop/search-box';
import { useShoppingCart } from '../hooks/use-shopping-cart';

/** A header icon with its label underneath (Account, Cart), as in the brand design. */
const headerIconClass =
  'relative flex flex-col items-center gap-0.5 rounded-md px-1.5 py-1 text-xs font-medium whitespace-nowrap text-foreground/90 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

function CartButton() {
  const { count } = useShoppingCart();
  return (
    <Link
      to="/cart"
      className={headerIconClass}
      aria-label={count > 0 ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart'}
    >
      <ShoppingCartIcon className="size-6" strokeWidth={1.5} aria-hidden="true" />
      <span className="hidden sm:inline">Cart</span>
      <span
        aria-hidden="true"
        className="absolute -top-0.5 right-0 flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold text-brand-foreground"
      >
        {count > 99 ? '99+' : count}
      </span>
    </Link>
  );
}

/** The in-app inbox, with the unread count (refreshed every minute). */
function NotificationsButton() {
  const session = useSession();
  const inbox = useEngagement(
    ['account', 'notifications', 'unread'],
    (e, s) => e.notifications.list({ page: 1, pageSize: 1 }, s),
    {
      refetchInterval: 60_000,
      enabled: !!session.data,
    },
  );
  if (!session.data) return null;
  const unread = inbox.data?.unread ?? 0;
  return (
    <Button asChild variant="ghost" size="sm" className="relative">
      <Link
        to="/account/notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <BellIcon aria-hidden="true" />
        {unread > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}

/** Remembers an affiliate link's code and records the visit (once per landing). */
function useAffiliateLinks() {
  const location = useLocation();
  const client = useApiClient();
  useEffect(() => {
    const code = captureAffiliate(location.search);
    if (code)
      void client.engagement.storefront
        .affiliateClick(code, location.pathname)
        .catch(() => undefined);
  }, [location.search, location.pathname, client]);
}

/** Account link and menu for signed-in customers; sign-in links for visitors. */
function AccountActions() {
  const session = useSession();
  if (session.isPending) return null;
  if (session.data) {
    return (
      <div className="flex items-center gap-1">
        <NotificationsButton />
        <Link to="/account" className={cn(headerIconClass, 'hidden sm:flex')}>
          <UserIcon className="size-6" strokeWidth={1.5} aria-hidden="true" />
          <span>Account</span>
        </Link>
        <UserMenu />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <Link to="/sign-in" className={headerIconClass}>
        <UserIcon className="size-6" strokeWidth={1.5} aria-hidden="true" />
        <span>Sign in</span>
      </Link>
      <Button asChild size="sm" className="rounded-full px-3">
        <Link to="/sign-up">Create account</Link>
      </Button>
    </div>
  );
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative rounded-sm px-1 py-1 text-sm font-medium transition-colors hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
    isActive
      ? 'text-brand after:absolute after:inset-x-1 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-brand'
      : 'text-foreground/85',
  );

/** A menu item that opens a list of categories. */
function CategoryDropdown({
  label,
  links,
}: {
  label: string;
  links: { to: string; label: string; indent?: boolean; strong?: boolean; divider?: boolean }[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-1 rounded-sm px-1 py-1 text-sm font-medium text-foreground/85 hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:text-brand">
        {label} <ChevronDownIcon className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[70vh] w-64 overflow-auto">
        {links.map((l, i) => (
          <div key={`${l.to}-${i}`}>
            {l.divider && i > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem asChild>
              <Link
                to={l.to}
                className={cn(l.strong && 'font-medium', l.indent && 'pl-5 text-muted-foreground')}
              >
                {l.label}
              </Link>
            </DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Home · Shop ▾ · Best Sellers · Wellness ▾ · About Us · Contact Us */
function MainNav() {
  const { roots, childrenOf } = useCategoryTree();
  const wellness = roots.find((r) => r.slug === WELLNESS_ROOT_SLUG);
  const shopLinks = [
    { to: '/search', label: 'All products', strong: true },
    ...roots.flatMap((root) => [
      { to: `/c/${root.slug}`, label: root.name, strong: true, divider: true },
      ...childrenOf(root.id).map((c) => ({ to: `/c/${c.slug}`, label: c.name, indent: true })),
    ]),
  ];
  const wellnessLinks = wellness
    ? [
        { to: `/c/${wellness.slug}`, label: `All ${wellness.name}`, strong: true },
        ...childrenOf(wellness.id).map((c) => ({ to: `/c/${c.slug}`, label: c.name })),
        { to: BUNDLES_PATH, label: 'Wellness Bundles' },
      ]
    : [];
  return (
    <ul className="flex items-center gap-4 lg:gap-7">
      <li>
        <NavLink to="/" end className={navLinkClass}>
          Home
        </NavLink>
      </li>
      <li>
        <CategoryDropdown label="Shop" links={shopLinks} />
      </li>
      <li>
        <Link to="/search?sort=best_selling" className={navLinkClass({ isActive: false })}>
          Best Sellers
        </Link>
      </li>
      {wellnessLinks.length > 0 ? (
        <li>
          <CategoryDropdown label="Wellness" links={wellnessLinks} />
        </li>
      ) : null}
      <li>
        <NavLink to="/about" className={navLinkClass}>
          About Us
        </NavLink>
      </li>
      <li>
        <NavLink to="/contact" className={navLinkClass}>
          Contact Us
        </NavLink>
      </li>
    </ul>
  );
}

function MobileMenu() {
  const [open, setOpen] = useState(false);
  const { roots, childrenOf } = useCategoryTree();
  const session = useSession();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
          <MenuIcon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-80 overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 font-serif text-heading">
            <BrandLogo className="size-10" /> {APP_NAME}
          </SheetTitle>
        </SheetHeader>
        <nav
          aria-label="Mobile"
          className="space-y-4 px-4 pb-6 text-sm"
          onClick={() => setOpen(false)}
        >
          <div className="space-y-1">
            <Link to="/" className="block rounded px-2 py-2 hover:bg-accent">
              Home
            </Link>
            <Link to="/search" className="block rounded px-2 py-2 hover:bg-accent">
              All products
            </Link>
            <Link
              to="/search?sort=best_selling"
              className="block rounded px-2 py-2 hover:bg-accent"
            >
              Best sellers
            </Link>
            <Link to={BUNDLES_PATH} className="block rounded px-2 py-2 hover:bg-accent">
              Wellness bundles
            </Link>
            <Link to="/about" className="block rounded px-2 py-2 hover:bg-accent">
              About us
            </Link>
            <Link to="/contact" className="block rounded px-2 py-2 hover:bg-accent">
              Contact us
            </Link>
            {session.data ? (
              <>
                <Link to="/account/orders" className="block rounded px-2 py-2 hover:bg-accent">
                  My orders
                </Link>
                <Link to="/account/wishlist" className="block rounded px-2 py-2 hover:bg-accent">
                  Wishlist
                </Link>
                <Link to="/account" className="block rounded px-2 py-2 hover:bg-accent">
                  My account
                </Link>
              </>
            ) : (
              <Link to="/sign-up" className="block rounded px-2 py-2 hover:bg-accent">
                Create account
              </Link>
            )}
          </div>
          <div>
            <p className="px-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Categories
            </p>
            {roots.map((root) => (
              <div key={root.id}>
                <Link
                  to={`/c/${root.slug}`}
                  className="block rounded px-2 py-2 font-medium hover:bg-accent"
                >
                  {root.name}
                </Link>
                {childrenOf(root.id).map((child) => (
                  <Link
                    key={child.id}
                    to={`/c/${child.slug}`}
                    className="block rounded py-1.5 pr-2 pl-6 text-muted-foreground hover:bg-accent"
                  >
                    {child.name}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function StoreLayout() {
  const location = useLocation();
  const checkout = location.pathname.startsWith('/checkout');
  useAffiliateLinks();
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <AnnouncementBar />
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 sm:gap-4 sm:px-6 lg:px-8">
          <MobileMenu />
          <Link
            to="/"
            className="shrink-0 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`${APP_NAME} home`}
          >
            <BrandLogo className="size-14 md:size-20" />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <nav aria-label="Main" className="hidden md:block">
              <MainNav />
            </nav>
            {checkout ? null : <SearchBox className="hidden w-full max-w-xl sm:block" />}
          </div>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <AccountActions />
            <CartButton />
          </div>
        </div>
        {checkout ? null : (
          <div className="border-t px-4 py-2 sm:hidden">
            <SearchBox />
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1 pb-10">
        <Outlet />
      </main>
      {checkout ? null : (
        <>
          <TrustStrip />
          <NewsletterBand />
        </>
      )}
      <SiteFooter />
    </div>
  );
}
