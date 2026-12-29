-- AlterTable
-- (Prisma's own diff for this migration again tried to drop the products
-- full-text-search GIN indexes and the searchVector generated column's
-- default - same Unsupported("tsvector") confusion as every prior migration
-- since that column was added. Hand-reduced to the real new columns.)
ALTER TABLE "company_settings"
  ADD COLUMN "primaryColor" TEXT,
  ADD COLUMN "secondaryColor" TEXT,
  ADD COLUMN "tertiaryColor" TEXT,
  ADD COLUMN "logoUrl" TEXT;
