-- pg_trgm: typo/partial-match tolerance (e.g. "usb cabel" still finds "USB Cable").
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Generated column, maintained by Postgres itself on every insert/update -
-- never written to by the application or by Prisma. coalesce() so a NULL
-- barcode doesn't null out the whole vector.
ALTER TABLE "products" ADD COLUMN "searchVector" tsvector
  GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce("name", '') || ' ' || coalesce("sku", '') || ' ' || coalesce("barcode", '')
    )
  ) STORED;

CREATE INDEX "products_search_vector_idx" ON "products" USING GIN ("searchVector");
CREATE INDEX "products_name_trgm_idx" ON "products" USING GIN ("name" gin_trgm_ops);
