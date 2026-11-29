import { useSession } from '@marketplace/api-client';
import { BrandLogo, Button, Card, CardContent, NotFound } from '@marketplace/ui';
import {
  ArrowRightIcon,
  GlobeIcon,
  HeadsetIcon,
  LeafIcon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  TruckIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { BRAND, WELLNESS_ROOT_SLUG } from '../lib/brand';

function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="bg-gradient-to-br from-[#f7f2e4] via-[#eef0dd] to-[#dfe9cd] dark:from-[#1a2419] dark:to-[#122012]">
      <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6">
        <h1 className="font-serif text-4xl font-semibold text-heading sm:text-5xl">{title}</h1>
        {children ? (
          <div className="mx-auto mt-3 max-w-2xl text-foreground/85">{children}</div>
        ) : null}
      </div>
    </div>
  );
}

export function AboutPage() {
  const values = [
    {
      icon: LeafIcon,
      title: 'Premium quality',
      text: 'Food supplements, essential oils and rejuvenating essentials chosen with care.',
    },
    {
      icon: ShieldCheckIcon,
      title: 'Shop with confidence',
      text: 'Every product is reviewed before it is listed, and payments are processed securely.',
    },
    {
      icon: TruckIcon,
      title: 'Delivered to you',
      text: 'Order online and track every package from your account until it arrives.',
    },
    {
      icon: HeadsetIcon,
      title: 'Here for you',
      text: 'Questions about an order? Our support team and sellers answer in the Help center.',
    },
  ];
  return (
    <div>
      <PageIntro title={`About ${BRAND.name}`}>
        <p>{BRAND.about}</p>
      </PageIntro>
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1fr_1.2fr] lg:px-8">
        <img
          src={BRAND.images.about}
          alt="A smiling woman with arms open, enjoying fresh air among green leaves"
          className="aspect-square w-full rounded-2xl object-cover shadow-sm"
        />
        <div className="space-y-4">
          <BrandLogo className="size-20" />
          <h2 className="font-serif text-3xl font-semibold text-heading">{BRAND.signOff}</h2>
          <p className="leading-relaxed text-foreground/85">
            {BRAND.company} brings together wellness products for everyday living — from food
            supplements and essential oil blends to rejuvenating skin care — in one place, with
            trusted sellers, secure checkout and delivery across the Philippines.
          </p>
          <Button asChild variant="brand" size="pill">
            <Link to={`/c/${WELLNESS_ROOT_SLUG}`}>
              Shop wellness <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
      <ul className="mx-auto grid max-w-6xl gap-4 px-4 pb-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        {values.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <Card className="h-full">
              <CardContent className="space-y-2 pt-6">
                <Icon className="size-7 text-brand" strokeWidth={1.5} aria-hidden="true" />
                <h3 className="font-serif text-lg font-semibold text-heading">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ContactPage() {
  const session = useSession();
  const channels = [
    {
      icon: PhoneIcon,
      title: 'Call or text',
      lines: [BRAND.contact.mobile, BRAND.contact.landline].map((c) => (
        <a key={c.href} href={c.href} className="block hover:underline">
          {c.label}
        </a>
      )),
    },
    {
      icon: MailIcon,
      title: 'Email',
      lines: [
        <a key="mail" href={`mailto:${BRAND.contact.email}`} className="break-all hover:underline">
          {BRAND.contact.email}
        </a>,
      ],
    },
    {
      icon: GlobeIcon,
      title: 'Online',
      lines: [
        <a
          key="web"
          href={BRAND.contact.website}
          target="_blank"
          rel="noreferrer noopener"
          className="block hover:underline"
        >
          {BRAND.contact.website.replace(/^https?:\/\//, '')}
        </a>,
        ...BRAND.social.map((s) => (
          <a
            key={s.href}
            href={s.href}
            target="_blank"
            rel="noreferrer noopener"
            className="block hover:underline"
          >
            {s.name}
          </a>
        )),
      ],
    },
  ];
  return (
    <div>
      <PageIntro title="Contact Us">
        <p>We&apos;d love to hear from you. Reach us through any of these channels.</p>
      </PageIntro>
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:px-6">
        <ul className="grid gap-4 md:grid-cols-3">
          {channels.map(({ icon: Icon, title, lines }) => (
            <li key={title}>
              <Card className="h-full">
                <CardContent className="space-y-2 pt-6">
                  <Icon className="size-7 text-brand" strokeWidth={1.5} aria-hidden="true" />
                  <h2 className="font-serif text-lg font-semibold text-heading">{title}</h2>
                  <div className="space-y-1 text-sm">{lines}</div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
        <Card>
          <CardContent className="flex flex-col items-start gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-xl font-semibold text-heading">
                Need help with an order?
              </h2>
              <p className="text-sm text-muted-foreground">
                Open a ticket in the Help center. It goes straight to the store that sold the item,
                and our team can step in.
              </p>
            </div>
            <Button asChild className="rounded-full">
              <Link
                to={session.data ? '/account/support' : '/sign-in'}
                state={{ from: '/account/support' }}
              >
                {session.data ? 'Open the Help center' : 'Sign in for help'}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

interface HelpTopic {
  title: string;
  intro: string;
  items: { q: string; a: ReactNode }[];
}

const HELP: Record<string, HelpTopic> = {
  faq: {
    title: 'Frequently Asked Questions',
    intro: 'Quick answers about shopping with us.',
    items: [
      {
        q: 'Do I need an account to shop?',
        a: 'You can browse and fill your cart without one. Sign in or create an account to check out; your cart comes with you.',
      },
      {
        q: 'Are prices final?',
        a: 'Prices are in Philippine Peso and include 12% VAT. Delivery fees are shown at checkout before you pay.',
      },
      {
        q: 'How do I pay?',
        a: 'Choose a payment method at checkout. The methods currently accepted are listed at the bottom of every page. Online payments go through PayMongo’s secure page — we never see your card details.',
      },
      {
        q: 'What is a bundle?',
        a: 'Several items sold together at one price. It is added to your cart and returned as one item.',
      },
      {
        q: 'Where do I find deals?',
        a: 'Running deals appear in the green bar at the top of the page. Coupons, campaigns and free shipping are applied automatically at checkout for the best total.',
      },
    ],
  },
  shipping: {
    title: 'Shipping & Delivery',
    intro: 'How your order reaches you.',
    items: [
      {
        q: 'Who ships my order?',
        a: 'Each store ships its own items, so an order from several stores arrives as separate packages.',
      },
      {
        q: 'How much is delivery?',
        a: 'At checkout you choose a delivery option for each package (standard, express, or same-day where available) and see its fee and estimated arrival before you pay.',
      },
      {
        q: 'How do I track my package?',
        a: (
          <>
            Go to{' '}
            <Link to="/account/orders" className="text-primary underline">
              My orders
            </Link>{' '}
            to see each package’s status, courier and tracking number. We also notify you as it
            moves.
          </>
        ),
      },
      {
        q: 'Can I cancel?',
        a: 'You can cancel a package before it ships. After that, ask the store from the order page.',
      },
    ],
  },
  returns: {
    title: 'Returns & Refunds',
    intro: 'If something isn’t right, we’ll help make it right.',
    items: [
      {
        q: 'How do I return an item?',
        a: 'Within the return window after delivery, open the order, choose the package and select “Return or refund”. Pick the items and reason, add photos, and ask for a refund or a replacement.',
      },
      {
        q: 'Who decides?',
        a: 'The store answers first. If you disagree with a refusal, escalate the request and our team decides.',
      },
      {
        q: 'How is my refund paid?',
        a: 'Refunds go back to the original payment method for online payments, or to your bank account for bank transfer and cash on delivery.',
      },
    ],
  },
};

export function HelpPage() {
  const { topic = '' } = useParams();
  const page = HELP[topic];
  if (!page) return <NotFound />;
  return (
    <div>
      <PageIntro title={page.title}>
        <p>{page.intro}</p>
      </PageIntro>
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-12 sm:px-6">
        {page.items.map((item) => (
          <details key={item.q} className="group rounded-xl border bg-card p-5 open:shadow-sm">
            <summary className="cursor-pointer list-none font-medium text-heading marker:hidden">
              <span className="flex items-center justify-between gap-3">
                {item.q}
                <ArrowRightIcon
                  className="size-4 shrink-0 text-brand transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div className="mt-3 text-sm leading-relaxed text-foreground/85">{item.a}</div>
          </details>
        ))}
        <p className="pt-4 text-center text-sm text-muted-foreground">
          More questions?{' '}
          <Link to="/contact" className="text-primary underline">
            Contact us
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
