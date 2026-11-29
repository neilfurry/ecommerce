import {
  toDisplayError,
  useApiClient,
  useEngagement,
  usePaymentMethods,
  useSession,
} from '@marketplace/api-client';
import { PAYMENT_METHOD_LABELS } from '@marketplace/shared-types';
import { BrandLogo, Button, Checkbox, cn, Input, Label } from '@marketplace/ui';
import { newsletterSignupSchema } from '@marketplace/validation';
import { useMutation } from '@tanstack/react-query';
import {
  ChevronRightIcon,
  HeadsetIcon,
  LeafIcon,
  MailIcon,
  ShieldCheckIcon,
  TruckIcon,
} from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { Link } from 'react-router';
import { BRAND, BUNDLES_PATH, WELLNESS_ROOT_SLUG } from '../../lib/brand';

/**
 * The thin green bar above the header: running marketplace-wide deals (from the campaigns
 * API), with the brand tagline. The arrow steps through the deals when there are several.
 */
export function AnnouncementBar() {
  const campaigns = useEngagement(['storefront', 'campaigns', 'all'], (e, s) =>
    e.storefront.campaigns(undefined, s),
  );
  const deals = (campaigns.data?.items ?? []).filter((c) => !c.store);
  const [index, setIndex] = useState(0);
  const deal = deals.length > 0 ? deals[index % deals.length] : undefined;
  // Campaign headlines already state any minimum spend ("Free shipping over ₱2000.00").
  const text = deal?.headline ?? null;
  return (
    <div className="bg-band text-band-foreground">
      <div className="mx-auto flex min-h-9 max-w-7xl items-center justify-center gap-3 px-4 py-1.5 text-center text-xs sm:text-sm">
        <LeafIcon className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
        <p aria-live="polite">
          {text ? (
            <>
              <span className="font-medium">{text}</span>
              <span className="mx-2 opacity-60" aria-hidden="true">
                |
              </span>
            </>
          ) : null}
          {BRAND.tagline}
        </p>
        {deals.length > 1 ? (
          <button
            type="button"
            className="rounded-full p-0.5 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
            aria-label="Next deal"
            onClick={() => setIndex((i) => i + 1)}
          >
            <ChevronRightIcon className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** The four brand promises under the home page content. */
export function TrustStrip() {
  const items = [
    { icon: LeafIcon, title: 'Premium Quality', text: 'Trusted by Many' },
    { icon: ShieldCheckIcon, title: 'Safe & Natural', text: 'Ingredients' },
    { icon: TruckIcon, title: 'Fast & Reliable', text: 'Delivery' },
    { icon: HeadsetIcon, title: 'Dedicated Support', text: 'Always Here for You' },
  ];
  return (
    <section aria-label="Why shop with us" className="border-t border-border/60 bg-background">
      <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-y-6 px-4 py-8 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-border lg:px-8">
        {items.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-center justify-center gap-3 px-2">
            <Icon className="size-8 shrink-0 text-heading" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm leading-tight">
              <span className="block font-semibold text-brand">{title}</span>
              <span className="text-muted-foreground">{text}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Join our wellness community": a real sign-up (POST /storefront/newsletter). */
export function NewsletterBand() {
  const client = useApiClient();
  const id = useId();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signUp = useMutation({
    mutationFn: (body: { email: string; consent: true }) =>
      client.engagement.storefront.newsletterSignUp(body),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = newsletterSignupSchema.safeParse({ email, consent });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your email address.');
      return;
    }
    setError(null);
    signUp.mutate(parsed.data, {
      onError: (e) => setError(toDisplayError(e)?.message ?? 'Could not sign you up. Try again.'),
    });
  };
  return (
    <section aria-labelledby={`${id}-title`} className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-7 sm:px-6 lg:flex-row lg:items-center lg:gap-10 lg:px-8">
        <div className="flex items-center gap-4 lg:w-[26rem] lg:shrink-0">
          <MailIcon className="size-10 shrink-0 text-gold" strokeWidth={1.25} aria-hidden="true" />
          <div>
            <h2 id={`${id}-title`} className="font-serif text-xl font-semibold sm:text-2xl">
              Join Our Wellness Community
            </h2>
            <p className="text-sm opacity-85">Get exclusive offers, wellness tips, and more!</p>
          </div>
        </div>
        {signUp.isSuccess ? (
          <p role="status" className="flex-1 rounded-full bg-white/10 px-5 py-3 text-sm">
            Thank you! You&apos;re on the list for offers and wellness tips.
          </p>
        ) : (
          <form onSubmit={submit} noValidate className="flex-1 space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Label htmlFor={`${id}-email`} className="sr-only">
                Email address
              </Label>
              <Input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? `${id}-error` : undefined}
                className="h-11 flex-1 rounded-full border-0 bg-white px-5 text-foreground placeholder:text-muted-foreground"
              />
              <Button
                type="submit"
                size="pill"
                disabled={signUp.isPending}
                className="bg-gold text-gold-foreground hover:bg-gold/90"
              >
                {signUp.isPending ? 'Subscribing…' : 'Subscribe'}
              </Button>
            </div>
            <div className="flex items-start gap-2 text-xs opacity-90">
              <Checkbox
                id={`${id}-consent`}
                checked={consent}
                onCheckedChange={(v) => setConsent(v === true)}
                className="mt-0.5 border-white/70 data-[state=checked]:border-gold data-[state=checked]:bg-gold data-[state=checked]:text-gold-foreground"
              />
              <Label htmlFor={`${id}-consent`} className="text-xs leading-snug font-normal">
                I agree to receive emails from {BRAND.name}. I can unsubscribe at any time.
              </Label>
            </div>
            {error ? (
              <p id={`${id}-error`} role="alert" className="text-xs font-medium text-amber-200">
                {error}
              </p>
            ) : null}
          </form>
        )}
      </div>
    </section>
  );
}

function FooterLinks({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <nav aria-label={title}>
      <h2 className="mb-3 font-serif text-base font-semibold text-gold">{title}</h2>
      <ul className="space-y-2 text-sm">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="opacity-85 hover:underline hover:opacity-100">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Payment methods turned on in checkout settings, as plain labels. */
function PaymentMethods() {
  const query = usePaymentMethods();
  const methods = query.data?.methods ?? [];
  if (methods.length === 0) return null;
  return (
    <div>
      <h2 className="mb-3 font-serif text-base font-semibold text-gold">Payment Methods</h2>
      <ul className="flex max-w-60 flex-wrap gap-2">
        {methods.map((m) => (
          <li
            key={m}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-heading shadow-sm"
          >
            {PAYMENT_METHOD_LABELS[m]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter() {
  const session = useSession();
  const year = new Date().getFullYear();
  return (
    <footer className="bg-band text-band-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1.2fr] lg:px-8">
        <div className="flex flex-col items-start gap-3 sm:items-center lg:border-r lg:border-white/15 lg:pr-8">
          <Link to="/" aria-label={`${BRAND.name} home`} className="rounded-md">
            <BrandLogo className="size-28 text-gold" />
          </Link>
          <p className="font-serif text-lg text-gold">{BRAND.signOff}</p>
        </div>
        <FooterLinks
          title="Quick Links"
          links={[
            { to: '/', label: 'Home' },
            { to: '/search', label: 'Shop' },
            { to: '/search?sort=best_selling', label: 'Best Sellers' },
            { to: `/c/${WELLNESS_ROOT_SLUG}`, label: 'Wellness' },
            { to: BUNDLES_PATH, label: 'Bundles' },
            { to: '/about', label: 'About Us' },
            { to: '/contact', label: 'Contact Us' },
          ]}
        />
        <FooterLinks
          title="Customer Care"
          links={[
            { to: '/help/faq', label: 'FAQs' },
            { to: '/help/shipping', label: 'Shipping' },
            { to: '/help/returns', label: 'Returns & Refunds' },
            { to: session.data ? '/account/orders' : '/sign-in', label: 'Track My Order' },
            { to: '/status', label: 'System Status' },
          ]}
        />
        <div>
          <h2 className="mb-3 font-serif text-base font-semibold text-gold">Connect With Us</h2>
          <ul className="space-y-2 text-sm">
            {BRAND.social.map((s) => (
              <li key={s.name}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="opacity-85 hover:underline hover:opacity-100"
                >
                  {s.name}
                </a>
              </li>
            ))}
            <li>
              <a href={BRAND.contact.mobile.href} className="opacity-85 hover:underline">
                {BRAND.contact.mobile.label}
              </a>
            </li>
            <li>
              <a
                href={`mailto:${BRAND.contact.email}`}
                className="break-all opacity-85 hover:underline"
              >
                {BRAND.contact.email}
              </a>
            </li>
          </ul>
        </div>
        <PaymentMethods />
      </div>
      <div className="border-t border-white/15">
        <p className="mx-auto max-w-7xl px-4 py-4 text-center text-xs opacity-80">
          © {year} {BRAND.company} All rights reserved. Prices in Philippine Peso (₱), VAT included.
        </p>
      </div>
    </footer>
  );
}

/** A section heading with thin rules on both sides, as in the brand design. */
export function RuledHeading({
  id,
  children,
  className,
}: {
  id: string;
  children: string;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-center gap-4', className)}>
      <span className="hidden h-px w-24 bg-border sm:block" aria-hidden="true" />
      <h2 id={id} className="font-serif text-2xl font-semibold text-heading sm:text-3xl">
        {children}
      </h2>
      <span className="hidden h-px w-24 bg-border sm:block" aria-hidden="true" />
    </div>
  );
}
