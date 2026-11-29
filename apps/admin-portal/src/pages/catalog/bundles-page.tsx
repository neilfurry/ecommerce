import {
  hasPermission,
  toDisplayError,
  useAdminProduct,
  useAdminProducts,
  useAdminSellers,
  useAdminStores,
  useAllCategories,
  useProductModeration,
  useSession,
} from '@marketplace/api-client';
import {
  BundleItemsEditor,
  type BundleDraftItem,
  draftAvailability,
  draftFromItems,
} from '@marketplace/auth-ui';
import {
  Alert,
  AlertDescription,
  Button,
  DataTable,
  type DataTableColumn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  formatMoney,
  Input,
  Label,
  LoadingState,
  PageHeader,
  Spinner,
  Textarea,
  toast,
} from '@marketplace/ui';
import type { ProductDetail, ProductSummary } from '@marketplace/validation';
import { ImageIcon, PackageIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { type ReactNode, useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { ProductStatusBadge } from '../../components/product-status';
import { formatDateTime } from '../../lib/format';

const PAGE_SIZE = 20;
const select = 'h-9 w-full rounded-md border bg-background px-3 text-sm';

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

/** Bundles across sellers; staff can build one from a seller's items, approved on creation. */
export function BundlesPage() {
  const session = useSession();
  const canManage = hasPermission(session.data, 'catalog.products.review');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const deferred = useDeferredValue(search.trim());
  const bundles = useAdminProducts({
    type: 'BUNDLE',
    search: deferred || undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  const columns: DataTableColumn<ProductSummary>[] = [
    {
      id: 'bundle',
      header: 'Bundle',
      cell: (p) => (
        <div className="flex items-center gap-3">
          {p.thumbnailUrl ? (
            <img src={p.thumbnailUrl} alt="" className="size-12 rounded border object-cover" />
          ) : (
            <div className="flex size-12 items-center justify-center rounded border bg-muted/40">
              <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>
          )}
          <Link
            to={`/catalog/products/${p.id}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {p.name}
          </Link>
        </div>
      ),
    },
    { id: 'seller', header: 'Seller', hideOnMobile: true, cell: (p) => p.sellerName },
    {
      id: 'price',
      header: 'Price',
      cell: (p) => (p.priceRange ? formatMoney(p.priceRange.min, p.currency) : '—'),
    },
    { id: 'stock', header: 'Bundles in stock', hideOnMobile: true, cell: (p) => p.totalAvailable },
    {
      id: 'updated',
      header: 'Updated',
      hideOnMobile: true,
      cell: (p) => formatDateTime(p.updatedAt),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (p) => <ProductStatusBadge status={p.status} takenDown={p.takenDown} />,
    },
    ...(canManage
      ? [
          {
            id: 'edit',
            header: <span className="sr-only">Edit</span>,
            cell: (p: ProductSummary) =>
              p.status === 'ARCHIVED' ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Edit ${p.name}`}
                  onClick={() => setEditing(p.id)}
                >
                  <PencilIcon />
                </Button>
              ),
          } satisfies DataTableColumn<ProductSummary>,
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bundles"
        description="Products that sell several of one seller's items together at one price. Sellers make their own (you approve them in Products); you can also build one for a seller."
        actions={
          canManage ? (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon /> Create bundle
            </Button>
          ) : null
        }
      />
      <Input
        type="search"
        aria-label="Search bundles"
        placeholder="Name, SKU or seller"
        className="max-w-xs"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      <DataTable
        label="Bundles"
        columns={columns}
        rows={bundles.data?.items}
        getRowId={(p) => p.id}
        isLoading={bundles.isPending}
        error={toDisplayError(bundles.error)}
        onRetry={() => void bundles.refetch()}
        empty={{ icon: PackageIcon, title: 'No bundles yet' }}
        pagination={
          bundles.data
            ? {
                page,
                pageSize: PAGE_SIZE,
                totalItems: bundles.data.totalItems,
                onPageChange: setPage,
                isFetching: bundles.isFetching,
              }
            : undefined
        }
      />
      {creating ? <CreateBundleDialog onClose={() => setCreating(false)} /> : null}
      {editing ? <EditBundleDialog productId={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function CreateBundleDialog({ onClose }: { onClose: () => void }) {
  const { createBundle } = useProductModeration();
  const [sellerSearch, setSellerSearch] = useState('');
  const sellers = useAdminSellers({
    status: 'VERIFIED',
    search: useDeferredValue(sellerSearch.trim()) || undefined,
    pageSize: 50,
  });
  const categories = useAllCategories();
  const [sellerId, setSellerId] = useState('');
  const stores = useAdminStores({ sellerId: sellerId || undefined, pageSize: 50 });
  const [storeId, setStoreId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sku, setSku] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [items, setItems] = useState<BundleDraftItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const storeList = sellerId ? (stores.data?.items ?? []).filter((s) => s.status === 'ACTIVE') : [];
  // A seller with one store: that store.
  const store = storeId || (storeList.length === 1 ? storeList[0]!.id : '');
  const chooseSeller = (id: string) => {
    // A new seller: their items and stores, not the previous seller's.
    setSellerId(id);
    setItems([]);
    setStoreId('');
  };

  const price = salePrice || regularPrice || null;
  const submit = async () => {
    setError(null);
    try {
      await createBundle.mutateAsync({
        sellerId,
        storeId: store,
        categoryId,
        name,
        description: description || undefined,
        sku,
        regularPrice,
        salePrice: salePrice || null,
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      });
      toast.success('Bundle created', { description: 'It is live in the seller’s store.' });
      onClose();
    } catch (e) {
      setError(toDisplayError(e)?.message ?? 'Could not create the bundle.');
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create bundle</DialogTitle>
          <DialogDescription>
            Build a bundle from one seller&rsquo;s items. It is approved straight away and the
            seller can see and edit it. Without a photo, it shows its first item&rsquo;s.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="bundle-seller-search" label="Find a seller">
              <Input
                id="bundle-seller-search"
                type="search"
                placeholder="Business name"
                value={sellerSearch}
                onChange={(e) => setSellerSearch(e.target.value)}
              />
            </Field>
            <Field id="bundle-seller" label="Seller">
              <select
                id="bundle-seller"
                className={select}
                value={sellerId}
                onChange={(e) => chooseSeller(e.target.value)}
              >
                <option value="">Choose a verified seller</option>
                {(sellers.data?.items ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.businessName}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="bundle-store" label="Store">
              <select
                id="bundle-store"
                className={select}
                value={store}
                disabled={!sellerId}
                onChange={(e) => setStoreId(e.target.value)}
              >
                <option value="">{sellerId ? 'Choose a store' : 'Choose a seller first'}</option>
                {storeList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="bundle-category" label="Category">
              <select
                id="bundle-category"
                className={select}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Choose a category</option>
                {(categories.data?.categories ?? [])
                  .filter((c) => c.status === 'ACTIVE')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field id="bundle-name" label="Bundle name">
              <Input
                id="bundle-name"
                value={name}
                placeholder="e.g. Back-to-school set"
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field id="bundle-sku" label="SKU">
              <Input
                id="bundle-sku"
                className="font-mono"
                value={sku}
                placeholder="PACK-SCHOOL-01"
                onChange={(e) => setSku(e.target.value.toUpperCase())}
              />
            </Field>
            <Field id="bundle-price" label="Bundle price (₱)">
              <Input
                id="bundle-price"
                inputMode="decimal"
                value={regularPrice}
                onChange={(e) => setRegularPrice(e.target.value)}
              />
            </Field>
            <Field id="bundle-sale-price" label="Sale price (₱, optional)">
              <Input
                id="bundle-sale-price"
                inputMode="decimal"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
              />
            </Field>
          </div>
          <Field id="bundle-description" label="Description (optional)">
            <Textarea
              id="bundle-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Items</h3>
            <BundleItemsEditor
              value={items}
              onChange={setItems}
              bundlePrice={price}
              sellerId={sellerId || undefined}
              admin
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={
              createBundle.isPending || !sellerId || !storeId || !categoryId || items.length === 0
            }
            onClick={() => void submit()}
          >
            {createBundle.isPending ? <Spinner className="text-primary-foreground" /> : null}
            Create bundle
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditBundleDialog({ productId, onClose }: { productId: string; onClose: () => void }) {
  const product = useAdminProduct(productId);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit bundle</DialogTitle>
          <DialogDescription>
            Changes apply straight away; the seller sees them on the bundle&rsquo;s page.
          </DialogDescription>
        </DialogHeader>
        {product.data ? (
          <EditBundleForm product={product.data} onClose={onClose} />
        ) : product.isError ? (
          <Alert variant="destructive">
            <AlertDescription>
              {toDisplayError(product.error)?.message ?? 'Could not load the bundle.'}
            </AlertDescription>
          </Alert>
        ) : (
          <LoadingState />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditBundleForm({ product, onClose }: { product: ProductDetail; onClose: () => void }) {
  const { updateBundle } = useProductModeration();
  const [name, setName] = useState(product.name);
  const [regularPrice, setRegularPrice] = useState(product.variants[0]?.regularPrice ?? '');
  const [salePrice, setSalePrice] = useState(product.variants[0]?.salePrice ?? '');
  const [items, setItems] = useState<BundleDraftItem[]>(() =>
    draftFromItems(product.bundle?.items ?? []),
  );
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await updateBundle.mutateAsync({
        productId: product.id,
        body: {
          name,
          regularPrice,
          salePrice: salePrice || null,
          items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        },
      });
      toast.success('Bundle saved');
      onClose();
    } catch (e) {
      setError(toDisplayError(e)?.message ?? 'Could not save the bundle.');
    }
  };

  return (
    <>
      <div className="grid gap-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {product.sellerName} · {product.storeName} · {draftAvailability(items) ?? 'unlimited'}{' '}
          bundles in stock
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="edit-bundle-name" label="Name">
            <Input id="edit-bundle-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field id="edit-bundle-price" label="Bundle price (₱)">
            <Input
              id="edit-bundle-price"
              inputMode="decimal"
              value={regularPrice}
              onChange={(e) => setRegularPrice(e.target.value)}
            />
          </Field>
          <Field id="edit-bundle-sale" label="Sale price (₱, optional)">
            <Input
              id="edit-bundle-sale"
              inputMode="decimal"
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
            />
          </Field>
        </div>
        <BundleItemsEditor
          value={items}
          onChange={setItems}
          bundlePrice={salePrice || regularPrice || null}
          sellerId={product.sellerId}
          admin
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={updateBundle.isPending || items.length === 0}
          onClick={() => void submit()}
        >
          {updateBundle.isPending ? <Spinner className="text-primary-foreground" /> : null}
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
