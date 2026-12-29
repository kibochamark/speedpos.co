import { Prisma } from 'generated/prisma/client';
import type { AuthClaims } from '../auth/claims.types';

/**
 * Which shops a membership can see: all of them, or exactly `shopIds`.
 * `findFirst` + 404-on-null (rather than a separate "does it exist?" check)
 * gives the no-403-leak behavior for free - a shop outside your scope looks
 * the same as a shop that doesn't exist. Reused as-is by Inventory/Orders.
 */
export function shopScopeWhere(claims: AuthClaims, companyId: string): Prisma.ShopWhereInput {
  return {
    companyId,
    ...(claims.allShops ? {} : { id: { in: claims.shopIds } }),
  };
}
