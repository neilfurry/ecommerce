import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { ADMIN, ADMIN_STATE, SELLER, SELLER_STATE, STOREFRONT } from './support/env';

const PHOTO = fileURLToPath(new URL('./fixtures/product.jpg', import.meta.url));

/**
 * Bundles in the browser: a seller builds one from their own item (2 sacks of rice at a lower
 * price), the marketplace approves it seeing what is inside, and a shopper sees the contents
 * and the saving on the product page and puts the bundle in the cart as one item.
 */
test.describe('Bundles', () => {
  test('a seller builds a bundle, it is approved, and a shopper adds it to the cart', async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const name = `Rice twin pack ${Date.now()}`;
    const sku = `TWIN-${Date.now().toString(36).toUpperCase()}`;

    const sellerContext = await browser.newContext({ storageState: SELLER_STATE });
    const seller = await sellerContext.newPage();
    await seller.goto(`${SELLER}/products`);
    await seller.getByRole('link', { name: /Create bundle/ }).click();
    await expect(seller.getByRole('heading', { level: 1, name: 'Create bundle' })).toBeVisible();
    await seller.getByLabel('Bundle name').fill(name);
    await seller.getByLabel('Category').click();
    await seller.getByRole('option', { name: 'Rice & Grains' }).click();
    await seller
      .getByLabel('Description')
      .fill('Two 25 kg sacks of Sinandomeng rice for the month, at a lower price.');
    await seller.getByLabel('SKU').fill(sku);
    await seller.getByLabel('Bundle price (₱)').fill('950.00');
    await seller.getByRole('button', { name: 'Save draft' }).click();
    await expect(seller.getByRole('heading', { level: 1, name })).toBeVisible();

    // The bundle's items: 2 × the seller's rice (₱500 each), so customers save ₱50.
    await expect(seller.getByRole('tab', { name: /Bundle items/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await seller.getByLabel('Add an item').fill('RICE-SIN-25');
    await seller.getByRole('button', { name: 'Add Sinandomeng Rice 25 kg' }).click();
    await seller.getByRole('button', { name: 'One more Sinandomeng Rice 25 kg' }).click();
    await expect(seller.getByText(/Customers save ₱50\.00/)).toBeVisible();
    await seller.getByRole('button', { name: 'Save items' }).click();
    await expect(seller.getByText('Bundle items saved')).toBeVisible();

    await seller.getByRole('tab', { name: /Photos/ }).click();
    await seller.getByLabel('Upload photos').setInputFiles(PHOTO);
    await expect(
      seller.getByRole('list', { name: 'Product photos' }).getByRole('listitem'),
    ).toHaveCount(1);
    await seller.getByRole('button', { name: /Submit for approval/ }).click();
    await seller.getByRole('alertdialog').getByRole('button', { name: 'Submit' }).click();
    await expect(seller.getByText('Waiting for approval').first()).toBeVisible();
    const productId = seller.url().split('?')[0]!.split('/').pop()!;

    // The marketplace sees the contents before approving.
    const adminContext = await browser.newContext({ storageState: ADMIN_STATE });
    const admin = await adminContext.newPage();
    await admin.goto(`${ADMIN}/catalog/products/${productId}`);
    await expect(admin.getByRole('table', { name: 'Bundle items' })).toContainText(
      'Sinandomeng Rice 25 kg',
    );
    await admin.getByRole('button', { name: /Approve/ }).click();
    await admin.getByRole('alertdialog').getByRole('button', { name: 'Approve' }).click();
    await expect(admin.getByText('Product approved')).toBeVisible();
    // It is listed with the other bundles.
    await admin.goto(`${ADMIN}/catalog/bundles`);
    await admin.getByRole('searchbox', { name: 'Search bundles' }).fill(name);
    await expect(admin.getByRole('link', { name })).toBeVisible();

    // A shopper sees what is inside and the saving, and buys it as one item.
    const shopperContext = await browser.newContext({ storageState: undefined });
    const shopper = await shopperContext.newPage();
    await shopper.goto(`${STOREFRONT}/p/${productId}/${name.toLowerCase().replaceAll(' ', '-')}`);
    await expect(shopper.getByRole('heading', { level: 1, name })).toBeVisible();
    const box = shopper.getByRole('region', { name: /What.s in this bundle/ });
    await expect(box).toContainText('2 × Sinandomeng Rice 25 kg');
    await expect(box).toContainText('You save ₱50.00');
    await shopper.getByRole('button', { name: 'Add to cart' }).click();
    await shopper.goto(`${STOREFRONT}/cart`);
    await expect(shopper.getByRole('main')).toContainText(name);

    await shopperContext.close();
    await adminContext.close();
    await sellerContext.close();
  });
});
