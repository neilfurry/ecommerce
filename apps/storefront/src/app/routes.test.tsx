import { createApiClient, createQueryClient } from '@marketplace/api-client';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from './providers';
import { routes } from './routes';

const healthReport = {
  status: 'ok',
  version: '0.1.0',
  uptimeSeconds: 60,
  timestamp: '2026-11-24T09:00:00.000Z',
  components: [
    { name: 'database', status: 'up', critical: true, latencyMs: 3 },
    { name: 'redis', status: 'up', critical: true, latencyMs: 1 },
    { name: 'storage', status: 'up', critical: true, latencyMs: 9 },
    { name: 'worker', status: 'up', critical: false, latencyMs: 2 },
  ],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const signedOut = () =>
  json(
    { error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.', statusCode: 401 } },
    401,
  );

function renderAt(path: string, fetchImpl: typeof fetch = vi.fn()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  render(
    <AppProviders
      apiClient={createApiClient({ baseUrl: '/api', app: 'storefront', fetchImpl })}
      queryClient={queryClient}
    >
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { router, fetchImpl };
}

describe('storefront routes', () => {
  it('renders the home page from the API inside the store layout', async () => {
    const home = {
      heroBanners: [],
      promoBanners: [],
      categories: [
        {
          id: '0192f0a4-7b7c-7cc4-9a51-1f3a2b4c5d01',
          name: 'Groceries',
          slug: 'groceries',
          imageUrl: null,
          children: [],
        },
      ],
      flashSale: null,
      featuredProducts: [],
      bestSellers: [],
      recommended: [],
      featuredStores: [],
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/storefront/home')) return json(home);
      if (url.endsWith('/storefront/payment-methods')) return json({ methods: ['COD', 'GCASH'] });
      if (url.endsWith('/categories')) return json({ categories: [] });
      return signedOut();
    });
    renderAt('/', fetchImpl as unknown as typeof fetch);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Wellness Begins/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Groceries/ })).toHaveAttribute('href', '/c/groceries');
    // Only the wellness cards whose category exists, plus bundles.
    expect(screen.queryByRole('link', { name: /Food Supplements/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Wellness Bundles/ })).toHaveAttribute(
      'href',
      '/search?bundles=true',
    );
    expect(screen.getByRole('link', { name: 'System Status' })).toHaveAttribute('href', '/status');
    expect(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'About Us',
      }),
    ).toHaveAttribute('href', '/about');
    // Payment methods come from checkout settings.
    expect(within(screen.getByRole('contentinfo')).getByText('GCash')).toBeInTheDocument();
    expect(within(screen.getByRole('contentinfo')).queryByText('Maya')).not.toBeInTheDocument();
  });

  it('signs up for the newsletter only with consent', async () => {
    const signups: unknown[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/storefront/newsletter')) {
        signups.push(JSON.parse(String(init?.body)));
        return json({ subscribed: true });
      }
      if (url.endsWith('/auth/csrf')) return json({ csrfToken: 'token' });
      return signedOut();
    });
    renderAt('/about', fetchImpl as unknown as typeof fetch);
    const email = await screen.findByLabelText('Email address');
    await userEvent.type(email, 'ana@example.ph');
    await userEvent.click(screen.getByRole('button', { name: 'Subscribe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/agree/i);
    expect(signups).toHaveLength(0);
    await userEvent.click(screen.getByRole('checkbox', { name: /agree to receive emails/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Subscribe' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/on the list/i);
    expect(signups).toEqual([{ email: 'ana@example.ph', consent: true }]);
  });

  it('renders live system status from the API', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/auth/session')
        ? signedOut()
        : new Response(JSON.stringify(healthReport)),
    );
    renderAt('/status', fetchImpl as unknown as typeof fetch);
    expect(await screen.findByText('All systems operational')).toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/health', expect.anything());
  });

  it('shows an error with a retry action when the API is unreachable', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    renderAt('/status', fetchImpl);
    expect(await screen.findByText('Unable to reach the API')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeEnabled();
  });

  it('shows a not-found page for unknown paths', () => {
    renderAt('/no-such-page');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });
});
