import aboutImage from '../assets/brand/about-wellness.webp';
import bundlesImage from '../assets/brand/category-bundles.webp';
import oilsImage from '../assets/brand/category-essential-oils.webp';
import skinImage from '../assets/brand/category-skin-care.webp';
import supplementsImage from '../assets/brand/category-supplements.webp';
import heroImage from '../assets/brand/hero-products.webp';

/**
 * We Provide brand content for the storefront: words and pictures from the brand's own
 * design, and public contact details from its published materials. Shop data (products,
 * prices, ratings, campaigns) always comes from the API.
 */
export const BRAND = {
  name: 'We Provide',
  company: 'We Provide PH Corp.',
  tagline: 'Wellness for a Better You',
  signOff: 'Live Well. Choose We Provide.',
  about:
    'We Provide PH is your trusted partner in wellness, offering high-quality food supplements, essential oils and rejuvenating solutions to help you live a healthier, more balanced life.',
  contact: {
    mobile: { label: '0917 118 6702', href: 'tel:+639171186702' },
    landline: { label: '(02) 7001 5389', href: 'tel:+63270015389' },
    email: 'weprovidephcorp.ph@gmail.com',
    website: 'https://we-provideph.com',
  },
  social: [{ name: 'Facebook', href: 'https://www.facebook.com/WeProvidePH' }],
  images: { hero: heroImage, about: aboutImage },
} as const;

/** The wellness category home (Health & Beauty) and its featured subcategories. */
export const WELLNESS_ROOT_SLUG = 'health-and-beauty';

export interface FeaturedCategory {
  /** Category slug; null for the bundles card, which opens a bundles-only search. */
  slug: string | null;
  label: string;
  image: string;
  icon: 'pill' | 'leaf' | 'lotus' | 'gift';
}

export const FEATURED_CATEGORIES: FeaturedCategory[] = [
  { slug: 'food-supplements', label: 'Food Supplements', image: supplementsImage, icon: 'pill' },
  { slug: 'essential-oils', label: 'Essential Oils', image: oilsImage, icon: 'leaf' },
  { slug: 'skin-care', label: 'Rejuvenating Pack', image: skinImage, icon: 'lotus' },
  { slug: null, label: 'Wellness Bundles', image: bundlesImage, icon: 'gift' },
];

export const BUNDLES_PATH = '/search?bundles=true';
