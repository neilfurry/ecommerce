import { APP_NAME } from '@marketplace/config';
import { BrandMark } from '@marketplace/ui';

export function SellerBrand() {
  return (
    <>
      <BrandMark className="size-12" />
      <span>{APP_NAME} Seller Center</span>
    </>
  );
}
