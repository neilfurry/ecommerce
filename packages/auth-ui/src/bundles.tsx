import { toDisplayError, useBundleCandidates } from '@marketplace/api-client';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  formatMoney,
  Input,
  Label,
  Spinner,
} from '@marketplace/ui';
import {
  type BundleCandidate,
  type BundleItemDto,
  MAX_BUNDLE_ITEM_QUANTITY,
  MAX_BUNDLE_ITEMS,
} from '@marketplace/validation';
import { MinusIcon, PackageIcon, PlusIcon, SearchIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

/** One line of a bundle being edited. */
export interface BundleDraftItem {
  variantId: string;
  productName: string;
  variantTitle: string;
  sku: string;
  thumbnailUrl: string | null;
  unitPrice: string;
  available: number | null;
  onSale: boolean;
  quantity: number;
}

export const draftFromItems = (items: BundleItemDto[]): BundleDraftItem[] =>
  items.map((i) => ({ ...i }));

const money = (n: number) => formatMoney(n.toFixed(2));

/** Bundles that the draft's items allow right now (null: unlimited). */
export function draftAvailability(items: BundleDraftItem[]): number | null {
  if (items.length === 0) return 0;
  let result: number | null = null;
  for (const item of items) {
    if (!item.onSale) return 0;
    if (item.available === null) continue;
    const units = Math.floor(item.available / item.quantity);
    result = result === null ? units : Math.min(result, units);
  }
  return result;
}

/**
 * The items of a bundle: search the seller's items, add them, set how many of each go in one
 * bundle. Shows what they cost bought separately against the bundle price, the saving (or a
 * warning when the bundle costs more), and how many bundles the stock allows.
 */
export function BundleItemsEditor({
  value,
  onChange,
  bundlePrice,
  sellerId,
  admin = false,
  disabled = false,
}: {
  value: BundleDraftItem[];
  onChange: (next: BundleDraftItem[]) => void;
  /** The bundle's current selling price (sale price while one runs), for the saving. */
  bundlePrice: string | null;
  /** Staff: whose items to offer. */
  sellerId?: string;
  admin?: boolean;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);
  const candidates = useBundleCandidates(
    { search: term || undefined, pageSize: 8, ...(admin ? { sellerId } : {}) },
    { admin, enabled: !disabled && (!admin || !!sellerId) },
  );
  const chosen = new Set(value.map((v) => v.variantId));

  const separate = useMemo(
    () => value.reduce((sum, i) => sum + Number(i.unitPrice) * i.quantity, 0),
    [value],
  );
  const units = value.reduce((n, i) => n + i.quantity, 0);
  const price = bundlePrice !== null ? Number(bundlePrice) : null;
  const saving = price !== null ? separate - price : null;
  const available = draftAvailability(value);

  const add = (c: BundleCandidate) => onChange([...value, { ...c, onSale: true, quantity: 1 }]);
  const setQuantity = (variantId: string, quantity: number) =>
    onChange(
      value.map((i) =>
        i.variantId === variantId
          ? { ...i, quantity: Math.min(Math.max(1, quantity || 1), MAX_BUNDLE_ITEM_QUANTITY) }
          : i,
      ),
    );
  const remove = (variantId: string) => onChange(value.filter((i) => i.variantId !== variantId));

  return (
    <div className="space-y-4">
      {value.length === 0 ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          <PackageIcon className="size-5" aria-hidden />
          No items yet. Search below and add the items that go in this bundle.
        </div>
      ) : (
        <ul className="divide-y rounded-md border" aria-label="Items in this bundle">
          {value.map((item) => (
            <li key={item.variantId} className="flex flex-wrap items-center gap-3 p-3">
              {item.thumbnailUrl ? (
                <img
                  src={item.thumbnailUrl}
                  alt=""
                  className="size-12 rounded object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="size-12 rounded bg-muted" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{item.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {item.variantTitle !== 'Default' ? `${item.variantTitle} · ` : ''}
                  {item.sku} · {formatMoney(item.unitPrice)} each ·{' '}
                  {item.available === null ? 'stock not tracked' : `${item.available} in stock`}
                </p>
                {!item.onSale ? (
                  <Badge variant="destructive" className="mt-1">
                    No longer on sale: remove it
                  </Badge>
                ) : null}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label={`One less ${item.productName}`}
                  disabled={disabled || item.quantity <= 1}
                  onClick={() => setQuantity(item.variantId, item.quantity - 1)}
                >
                  <MinusIcon />
                </Button>
                <Input
                  aria-label={`Quantity of ${item.productName} per bundle`}
                  className="w-16 text-center"
                  inputMode="numeric"
                  value={item.quantity}
                  disabled={disabled}
                  onChange={(e) => setQuantity(item.variantId, Number(e.target.value))}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label={`One more ${item.productName}`}
                  disabled={disabled || item.quantity >= MAX_BUNDLE_ITEM_QUANTITY}
                  onClick={() => setQuantity(item.variantId, item.quantity + 1)}
                >
                  <PlusIcon />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${item.productName}`}
                  disabled={disabled}
                  onClick={() => remove(item.variantId)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <dl className="grid gap-2 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Bought separately</dt>
          <dd className="font-medium">{money(separate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Bundle price</dt>
          <dd className="font-medium">{price !== null ? money(price) : '—'}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Bundles in stock</dt>
          <dd className="font-medium">{available === null ? 'Unlimited' : available}</dd>
        </div>
      </dl>
      {saving !== null && value.length > 0 ? (
        saving > 0 ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-400">
            Customers save {money(saving)} ({Math.round((saving / separate) * 100)}%) compared with
            buying the items one by one.
          </p>
        ) : (
          <Alert>
            <AlertDescription>
              {saving === 0
                ? 'The bundle costs the same as buying the items separately.'
                : `The bundle costs ${money(-saving)} more than buying the items separately. Customers usually expect a bundle to save them money.`}
            </AlertDescription>
          </Alert>
        )
      ) : null}
      {value.length > 0 && units < 2 ? (
        <p className="text-sm text-destructive">A bundle needs at least 2 units in total.</p>
      ) : null}

      {!disabled && value.length < MAX_BUNDLE_ITEMS ? (
        <div className="space-y-2">
          <Label htmlFor="bundle-item-search">Add an item</Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="bundle-item-search"
              className="pl-8"
              placeholder={
                admin
                  ? 'Search the seller’s active products by name or SKU'
                  : 'Search your active products by name or SKU'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {admin && !sellerId ? (
            <p className="text-sm text-muted-foreground">Choose a seller first.</p>
          ) : candidates.isPending ? (
            <Spinner />
          ) : candidates.isError ? (
            <p className="text-sm text-destructive">
              {toDisplayError(candidates.error)?.message ?? 'Could not load items.'}
            </p>
          ) : (
            <ul className="divide-y rounded-md border" aria-label="Items you can add">
              {candidates.data.items.length === 0 ? (
                <li className="p-3 text-sm text-muted-foreground">
                  No matching items. Only approved, active products can go in a bundle.
                </li>
              ) : (
                candidates.data.items.map((c) => (
                  <li key={c.variantId} className="flex items-center gap-3 p-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate">
                        {c.productName}
                        {c.variantTitle !== 'Default' ? ` · ${c.variantTitle}` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {c.sku} · {formatMoney(c.unitPrice)} ·{' '}
                        {c.available === null ? 'not tracked' : `${c.available} in stock`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={chosen.has(c.variantId)}
                      onClick={() => add(c)}
                      aria-label={`Add ${c.productName}${c.variantTitle !== 'Default' ? ` ${c.variantTitle}` : ''}`}
                    >
                      {chosen.has(c.variantId) ? 'Added' : 'Add'}
                    </Button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
