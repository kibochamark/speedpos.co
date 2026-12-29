-- CreateIndex
-- (Prisma's own diff for this migration incorrectly tried to drop the
-- products_search_vector_idx / products_name_trgm_idx GIN indexes and the
-- searchVector generated column's default, because Prisma's migrate engine
-- doesn't understand the Unsupported("tsvector") field or the raw-SQL
-- migration that created it - see products.prisma's warning comment on that
-- field. Hand-reduced to the one real change this migration is for.)
CREATE INDEX "audit_logs_companyId_createdAt_idx" ON "audit_logs"("companyId", "createdAt");
