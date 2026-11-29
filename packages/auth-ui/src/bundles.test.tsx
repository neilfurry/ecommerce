import { ApiClientProvider, createApiClient, createQueryClient } from '@marketplace/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BundleItemsEditor, type BundleDraftItem, draftAvailability } from './bundles';

const RICE = '0192f0a4-7b7c-7cc4-9a51-1f3a2b4c5d6e';
const COFFEE = '0192f0a4-7b7c-7cc4-9a51-1f3a2b4c5d6f';
const PRODUCT = '0192f0a4-7b7c-7cc4-9a51-1f3a2b4c5d70';

const candidate = (
  variantId: string,
  productName: string,
  unitPrice: string,
  available: number,
) => ({
  variantId,
  productId: PRODUCT,
  productName,
  sku: productName.toUpperCase().replaceAll(' ', '-'),
  variantTitle: 'Default',
  thumbnailUrl: null,
  unitPrice,
  available,
});

function Harness({ price, initial = [] }: { price: string; initial?: BundleDraftItem[] }) {
  const [items, setItems] = useState<BundleDraftItem[]>(initial);
  return <BundleItemsEditor value={items} onChange={setItems} bundlePrice={price} />;
}

function renderEditor(price: string, initial?: BundleDraftItem[]) {
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/products/bundle-candidates')) {
      return new Response(
        JSON.stringify({
          items: [
            candidate(RICE, 'Rice 5 kg', '300.00', 10),
            candidate(COFFEE, 'Coffee', '150.00', 4),
          ],
          page: 1,
          pageSize: 8,
          totalItems: 2,
          totalPages: 1,
        }),
      );
    }
    return new Response('{}', { status: 404 });
  });
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  render(
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider
        client={createApiClient({
          baseUrl: '/api',
          app: 'seller',
          fetchImpl: fetchImpl as unknown as typeof fetch,
        })}
      >
        <Harness price={price} initial={initial} />
      </ApiClientProvider>
    </QueryClientProvider>,
  );
}

describe('BundleItemsEditor', () => {
  it('adds items, sets quantities and shows the saving and the bundles in stock', async () => {
    const user = userEvent.setup();
    renderEditor('650.00');
    await user.click(await screen.findByRole('button', { name: 'Add Rice 5 kg' }));
    await user.click(screen.getByRole('button', { name: 'Add Coffee' }));
    await user.click(screen.getByRole('button', { name: 'One more Rice 5 kg' }));

    expect(screen.getByRole('list', { name: 'Items in this bundle' })).toHaveTextContent(
      'Rice 5 kg',
    );
    // 2 × 300 + 150 = 750 separately; the bundle at 650 saves 100 (13%).
    expect(screen.getByText(/Customers save ₱100\.00 \(13%\)/)).toBeInTheDocument();
    // Rice 10 / 2 = 5, coffee 4 / 1 = 4.
    expect(screen.getByText('Bundles in stock').nextElementSibling).toHaveTextContent('4');
    expect(screen.getByRole('button', { name: 'Add Coffee' })).toBeDisabled();
  });

  it('warns when the bundle costs more than its items bought separately', async () => {
    renderEditor('500.00', [
      {
        variantId: COFFEE,
        productName: 'Coffee',
        variantTitle: 'Default',
        sku: 'COFFEE',
        thumbnailUrl: null,
        unitPrice: '150.00',
        available: 4,
        onSale: true,
        quantity: 2,
      },
    ]);
    expect(
      await screen.findByText(/costs ₱200\.00 more than buying the items separately/),
    ).toBeInTheDocument();
  });

  it('counts a bundle as unavailable when an item is off sale, unlimited when nothing is tracked', () => {
    const base = {
      productName: 'X',
      variantTitle: 'Default',
      sku: 'X',
      thumbnailUrl: null,
      unitPrice: '1.00',
      quantity: 1,
    };
    expect(
      draftAvailability([
        { ...base, variantId: RICE, available: null, onSale: true },
        { ...base, variantId: COFFEE, available: 5, onSale: false },
      ]),
    ).toBe(0);
    expect(draftAvailability([{ ...base, variantId: RICE, available: null, onSale: true }])).toBe(
      null,
    );
  });
});
