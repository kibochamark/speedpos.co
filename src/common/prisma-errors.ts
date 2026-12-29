import { Prisma } from 'generated/prisma/client';

/**
 * Maps a Postgres unique-constraint name to a clean message. Keyed on both
 * the constraint-name form (what this app's PrismaPg driver adapter
 * actually produces - see targetKey() below) and the field-list form, for
 * portability.
 */
export const UNIQUE_CONSTRAINT_MESSAGES: Record<string, { field: string; message: string }> = {
  companies_slug_key: { field: 'slug', message: 'A company with this slug already exists' },
  slug: { field: 'slug', message: 'A company with this slug already exists' },

  shops_companyId_code_key: { field: 'code', message: 'A shop with this code already exists' },
  'companyId,code': { field: 'code', message: 'A shop with this code already exists' },

  products_companyId_sku_key: { field: 'sku', message: 'A product with this SKU already exists' },
  'companyId,sku': { field: 'sku', message: 'A product with this SKU already exists' },

  products_companyId_barcode_key: { field: 'barcode', message: 'A product with this barcode already exists' },
  'companyId,barcode': { field: 'barcode', message: 'A product with this barcode already exists' },

  shop_accounts_shopId_rail_key: { field: 'rail', message: 'This shop already has an account for that rail' },
  'shopId,rail': { field: 'rail', message: 'This shop already has an account for that rail' },

  memberships_userId_companyId_key: { field: 'userId', message: 'This user already has a membership in this company' },
  'userId,companyId': { field: 'userId', message: 'This user already has a membership in this company' },

  stock_units_productId_serialNumber_key: { field: 'serialNumber', message: 'A unit with this serial number already exists for this product' },
  'productId,serialNumber': { field: 'serialNumber', message: 'A unit with this serial number already exists for this product' },
};

/**
 * Normalizes a P2002 error down to the constraint name, from whichever shape
 * it actually arrives in. Verified empirically against this app's own
 * PrismaPg driver adapter: `meta.target` is NOT populated at all here - the
 * real constraint name is nested at
 * `meta.driverAdapterError.cause.constraint.index`
 * (e.g. "products_companyId_sku_key"). The plain `meta.target` form
 * (string, or string[] joined by comma) is also checked, for the
 * engine-based client / a future Prisma version that normalizes this.
 */
function targetKey(e: Prisma.PrismaClientKnownRequestError): string {
  const meta = e.meta as Record<string, unknown> | undefined;
  const driverCause = (meta?.driverAdapterError as any)?.cause;
  const index = driverCause?.constraint?.index;
  if (typeof index === 'string') return index;

  const fields = driverCause?.constraint?.fields;
  if (Array.isArray(fields)) return fields.join(',');

  const target = meta?.target;
  return Array.isArray(target) ? target.join(',') : String(target ?? '');
}

/**
 * True if `e` is a P2002 unique-constraint violation, optionally matching a
 * specific constraint. Use this for control flow (e.g. the company slug
 * retry loop) - everything else is reported, not handled, by
 * AllExceptionsFilter.
 */
export function isUniqueViolation(e: unknown, constraint?: string): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
  if (!constraint) return true;
  return targetKey(e) === constraint;
}

export function uniqueViolationMessage(e: Prisma.PrismaClientKnownRequestError) {
  return UNIQUE_CONSTRAINT_MESSAGES[targetKey(e)];
}
