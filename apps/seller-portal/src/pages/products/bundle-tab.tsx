import { useSetBundleItems } from '@marketplace/api-client';
import { BundleItemsEditor, type BundleDraftItem, draftFromItems } from '@marketplace/auth-ui';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Spinner,
  toast,
} from '@marketplace/ui';
import type { ProductDetail } from '@marketplace/validation';
import { useState } from 'react';
import { showError } from '../../lib/errors';

/** The current selling price of a one-variant product (sale price while it runs). */
function currentPrice(product: ProductDetail): string | null {
  const v = product.variants[0];
  if (!v) return null;
  const now = Date.now();
  const running =
    v.salePrice &&
    (!v.saleStartsAt || new Date(v.saleStartsAt).getTime() <= now) &&
    (!v.saleEndsAt || now < new Date(v.saleEndsAt).getTime());
  return running ? v.salePrice : v.regularPrice;
}

/** A bundle's items: what one bundle contains, with the saving and the stock it allows. */
export function BundleTab({ product, editable }: { product: ProductDetail; editable: boolean }) {
  // Starts again from the saved items whenever they change (after a save or a refetch).
  const savedKey = JSON.stringify(
    (product.bundle?.items ?? []).map((i) => [i.variantId, i.quantity]),
  );
  return (
    <BundleItemsCard key={savedKey} product={product} editable={editable} savedKey={savedKey} />
  );
}

function BundleItemsCard({
  product,
  editable,
  savedKey,
}: {
  product: ProductDetail;
  editable: boolean;
  savedKey: string;
}) {
  const save = useSetBundleItems();
  const [draft, setDraft] = useState<BundleDraftItem[]>(() =>
    draftFromItems(product.bundle?.items ?? []),
  );
  const dirty = JSON.stringify(draft.map((i) => [i.variantId, i.quantity])) !== savedKey;
  const approved = product.status === 'ACTIVE' || product.status === 'INACTIVE';
  const units = draft.reduce((n, i) => n + i.quantity, 0);

  const submit = async () => {
    try {
      const updated = await save.mutateAsync({
        productId: product.id,
        body: { items: draft.map((i) => ({ variantId: i.variantId, quantity: i.quantity })) },
      });
      toast.success('Bundle items saved', {
        description:
          updated.status === 'PENDING_APPROVAL' && approved
            ? 'The bundle is hidden until the marketplace approves the change.'
            : undefined,
      });
    } catch (error) {
      showError('Could not save the items', error);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Bundle items</h2>
        </CardTitle>
        <CardDescription>
          What one bundle contains. Customers buy the bundle as one item; the stock of each item
          goes down when an order is placed, so the bundle sells out when any item runs out. Set the
          bundle&rsquo;s price on the Pricing tab.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {approved && editable ? (
          <Alert>
            <AlertDescription>
              Changing the items sends the bundle back to the marketplace for approval; it is hidden
              from shoppers until then. Price changes do not need approval.
            </AlertDescription>
          </Alert>
        ) : null}
        <BundleItemsEditor
          value={draft}
          onChange={setDraft}
          bundlePrice={currentPrice(product)}
          disabled={!editable}
        />
        {editable ? (
          <Button
            type="button"
            disabled={save.isPending || !dirty || draft.length === 0 || units < 2}
            onClick={() => void submit()}
          >
            {save.isPending ? <Spinner className="text-primary-foreground" /> : null}
            Save items
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
