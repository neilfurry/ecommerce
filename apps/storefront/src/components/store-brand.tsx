import { APP_NAME } from '@marketplace/config';
import { BrandLogo } from '@marketplace/ui';
import { Link } from 'react-router';

/** Logo for the sign-in and sign-up screens; links back to the shop. */
export function StoreBrand() {
  return (
    <Link to="/" className="rounded-md" aria-label={`${APP_NAME} home`}>
      <BrandLogo className="size-24" />
    </Link>
  );
}
