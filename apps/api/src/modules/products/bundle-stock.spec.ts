import { bundleAvailability, type BundleItemStock } from './bundle-stock';

const item = (
  quantity: number,
  available: number[],
  over: Partial<BundleItemStock['variant']> = {},
): BundleItemStock => ({
  quantity,
  variant: {
    trackInventory: true,
    status: 'ACTIVE',
    product: { status: 'ACTIVE' },
    stockLevels: available.map((a) => ({ quantityOnHand: a + 1, reservedQuantity: 1 })),
    ...over,
  },
});

describe('bundleAvailability', () => {
  it('is the scarcest item: its stock (all warehouses) divided by the units per bundle', () => {
    expect(bundleAvailability([item(2, [6, 4]), item(1, [4])])).toBe(4);
    expect(bundleAvailability([item(3, [10]), item(1, [9])])).toBe(3);
  });

  it('is 0 for an empty bundle or when an item is off sale', () => {
    expect(bundleAvailability([])).toBe(0);
    expect(bundleAvailability([item(1, [50]), item(1, [50], { status: 'INACTIVE' })])).toBe(0);
    expect(bundleAvailability([item(1, [50], { product: { status: 'INACTIVE' } })])).toBe(0);
  });

  it('ignores items that do not track stock, and is unlimited when none do', () => {
    expect(bundleAvailability([item(2, [5]), item(1, [], { trackInventory: false })])).toBe(2);
    expect(bundleAvailability([item(1, [], { trackInventory: false })])).toBeNull();
  });

  it('never goes below zero when stock is over-reserved', () => {
    expect(
      bundleAvailability([
        {
          quantity: 1,
          variant: {
            trackInventory: true,
            status: 'ACTIVE',
            product: { status: 'ACTIVE' },
            stockLevels: [{ quantityOnHand: 1, reservedQuantity: 3 }],
          },
        },
      ]),
    ).toBe(0);
  });
});
