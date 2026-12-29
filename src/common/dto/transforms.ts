import { Transform } from 'class-transformer';

/**
 * A query-string boolean ('true'/'false') under ValidationPipe({transform:
 * true}). Plain @Type(() => Boolean) turns the string 'false' into `true`
 * (any non-empty string is truthy), which is wrong for a filter like
 * ?isActive=false.
 */
export const ToOptionalBoolean = () =>
  Transform(({ value }) => (value === undefined ? undefined : value === true || value === 'true'));

/**
 * '' -> undefined, for optional unique fields like Product.barcode.
 * @@unique([companyId, barcode]) tolerates many NULLs but not many empty
 * strings - without this, the second blank-barcode product 409s.
 */
export const EmptyStringToNull = () => Transform(({ value }) => (value === '' ? undefined : value));
