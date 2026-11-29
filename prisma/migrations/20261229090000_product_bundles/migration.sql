-- Product bundles (packages): a product of type BUNDLE sells a fixed set of the same seller's
-- items at one price. Its single variant has no stock of its own; checkout reserves the items
-- inside, and each order line keeps a snapshot of what one bundle contained. ADR 0040.

-- CreateEnum
CREATE TYPE "product_type" AS ENUM ('STANDARD', 'BUNDLE');

-- AlterTable
ALTER TABLE "products" ADD COLUMN "type" "product_type" NOT NULL DEFAULT 'STANDARD';

-- CreateTable
CREATE TABLE "bundle_items" (
    "id" UUID NOT NULL,
    "bundle_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bundle_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item_components" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "product_name" VARCHAR(200) NOT NULL,
    "variant_title" VARCHAR(200) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_item_components_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bundle_items_bundle_id_variant_id_key" ON "bundle_items"("bundle_id", "variant_id");

-- CreateIndex
CREATE INDEX "bundle_items_variant_id_idx" ON "bundle_items"("variant_id");

-- CreateIndex
CREATE INDEX "order_item_components_order_item_id_idx" ON "order_item_components"("order_item_id");

-- CreateIndex
CREATE INDEX "order_item_components_product_id_idx" ON "order_item_components"("product_id");

-- CreateIndex
CREATE INDEX "order_item_components_variant_id_idx" ON "order_item_components"("variant_id");

-- AddForeignKey
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_bundle_id_fkey" FOREIGN KEY ("bundle_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_components" ADD CONSTRAINT "order_item_components_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_components" ADD CONSTRAINT "order_item_components_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_components" ADD CONSTRAINT "order_item_components_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A bundle line holds 1 to 999 units of an item; snapshots likewise.
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_quantity_check" CHECK ("quantity" BETWEEN 1 AND 999);
ALTER TABLE "order_item_components" ADD CONSTRAINT "order_item_components_quantity_check" CHECK ("quantity" BETWEEN 1 AND 999);

-- A product's type is fixed when it is created.
CREATE FUNCTION "products_type_guard"() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."type" <> OLD."type" THEN
        RAISE EXCEPTION 'products.type cannot change (product %)', OLD."id";
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "products_type_guard"
    BEFORE UPDATE OF "type" ON "products"
    FOR EACH ROW EXECUTE FUNCTION "products_type_guard"();

-- Bundle items: the bundle is a BUNDLE product, the item is a variant of a STANDARD product
-- (no bundles inside bundles), and both belong to the same seller.
CREATE FUNCTION "bundle_items_guard"() RETURNS trigger
    LANGUAGE plpgsql AS $$
DECLARE
    bundle_type "product_type";
    bundle_seller UUID;
    item_type "product_type";
    item_seller UUID;
BEGIN
    SELECT "type", "seller_id" INTO bundle_type, bundle_seller FROM "products" WHERE "id" = NEW."bundle_id";
    IF bundle_type IS DISTINCT FROM 'BUNDLE' THEN
        RAISE EXCEPTION 'bundle_items: product % is not a bundle', NEW."bundle_id";
    END IF;
    SELECT p."type", v."seller_id" INTO item_type, item_seller
      FROM "product_variants" v JOIN "products" p ON p."id" = v."product_id"
     WHERE v."id" = NEW."variant_id";
    IF item_type IS DISTINCT FROM 'STANDARD' THEN
        RAISE EXCEPTION 'bundle_items: a bundle cannot contain another bundle';
    END IF;
    IF item_seller IS DISTINCT FROM bundle_seller THEN
        RAISE EXCEPTION 'bundle_items: items must belong to the bundle''s seller';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "bundle_items_guard"
    BEFORE INSERT OR UPDATE OF "bundle_id", "variant_id" ON "bundle_items"
    FOR EACH ROW EXECUTE FUNCTION "bundle_items_guard"();

-- Order snapshots never change (rows go only with their order item).
CREATE FUNCTION "order_item_components_immutable"() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'order_item_components rows are immutable';
END;
$$;
CREATE TRIGGER "order_item_components_immutable"
    BEFORE UPDATE ON "order_item_components"
    FOR EACH ROW EXECUTE FUNCTION "order_item_components_immutable"();

-- How many units of a bundle can be sold right now: for each item, its available stock in
-- active warehouses divided by the units per bundle, and the smallest of these. 0 when the
-- bundle is empty or an item is not on sale; NULL when no item tracks stock (unlimited).
-- The API computes the same in TypeScript (bundleAvailability); this one serves search.
CREATE FUNCTION "bundle_available_units"(p_bundle_id UUID) RETURNS INTEGER
    LANGUAGE sql STABLE AS $$
    SELECT CASE
             WHEN count(*) = 0 THEN 0
             WHEN bool_or(v."status" <> 'ACTIVE' OR p."status" <> 'ACTIVE') THEN 0
             ELSE min(CASE WHEN v."track_inventory"
                           THEN (greatest(coalesce(s."available", 0), 0) / bi."quantity")::int
                      END)
           END
      FROM "bundle_items" bi
      JOIN "product_variants" v ON v."id" = bi."variant_id"
      JOIN "products" p ON p."id" = v."product_id"
      LEFT JOIN LATERAL (
            SELECT sum(sl."quantity_on_hand" - sl."reserved_quantity") AS "available"
              FROM "stock_levels" sl
              JOIN "warehouses" w ON w."id" = sl."warehouse_id"
             WHERE sl."variant_id" = v."id" AND w."status" = 'ACTIVE') s ON TRUE
     WHERE bi."bundle_id" = p_bundle_id
$$;

CREATE INDEX "products_type_status_idx" ON "products"("type", "status");
