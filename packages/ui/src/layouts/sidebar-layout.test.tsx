import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActivityIcon, BoxesIcon, ReceiptIcon, TagIcon } from 'lucide-react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { SidebarLayout, type SidebarNavSection } from './sidebar-layout';

const sections: SidebarNavSection[] = [
  { items: [{ to: '/home', label: 'Home', icon: ActivityIcon }] },
  {
    title: 'Sales',
    items: [{ to: '/orders', label: 'Orders', icon: ReceiptIcon }],
  },
  {
    title: 'Catalog',
    items: [
      { to: '/catalog/products', label: 'Products', icon: BoxesIcon },
      { to: '/catalog/brands', label: 'Brands', icon: TagIcon },
    ],
  },
];

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <SidebarLayout appName="Test" logo={null} sections={sections} content={<p>page</p>} />
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return screen.getAllByRole('navigation', { name: 'Main' })[0]!;
}

describe('SidebarLayout accordion', () => {
  it('opens the section holding the current page and closes the others', () => {
    const nav = renderAt('/catalog/products/123');
    expect(within(nav).getByRole('button', { name: 'Catalog' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(within(nav).getByRole('button', { name: 'Sales' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(within(nav).getByRole('link', { name: 'Products' })).toBeVisible();
    expect(within(nav).queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
    // Untitled sections are always shown.
    expect(within(nav).getByRole('link', { name: 'Home' })).toBeVisible();
  });

  it('shows a section when its title is clicked, one at a time', async () => {
    const nav = renderAt('/home');
    expect(within(nav).queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
    await userEvent.click(within(nav).getByRole('button', { name: 'Sales' }));
    expect(within(nav).getByRole('link', { name: 'Orders' })).toBeVisible();
    await userEvent.click(within(nav).getByRole('button', { name: 'Catalog' }));
    expect(within(nav).getByRole('link', { name: 'Brands' })).toBeVisible();
    expect(within(nav).queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
    // A second click closes it.
    await userEvent.click(within(nav).getByRole('button', { name: 'Catalog' }));
    expect(within(nav).queryByRole('link', { name: 'Brands' })).not.toBeInTheDocument();
  });

  it('opens the new section after navigating from an opened one', async () => {
    const nav = renderAt('/home');
    await userEvent.click(within(nav).getByRole('button', { name: 'Sales' }));
    await userEvent.click(within(nav).getByRole('link', { name: 'Orders' }));
    expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('button', { name: 'Sales' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});
