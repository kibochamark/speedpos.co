import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthClaims } from '../auth/claims.types';

/**
 * `shopScopeWhere()` answers "which shops can this caller *list*"; this
 * answers "can this caller act on *this one* shopId" - the check every
 * Inventory (and later Orders) write needs before touching a specific shop.
 * 404, not 403, when out of scope - same no-leak convention as shops.service.ts.
 */
export async function assertShopAccess(prisma: PrismaService, claims: AuthClaims, companyId: string, shopId: string) {
  const shop = await prisma.shop.findFirst({ where: { id: shopId, companyId } });
  if (!shop) throw new NotFoundException('Shop not found');
  if (!claims.allShops && !claims.shopIds.includes(shopId)) throw new NotFoundException('Shop not found');
  if (!shop.isActive) throw new ConflictException({ code: 'SHOP_INACTIVE', message: 'This shop is deactivated' });
  return shop;
}
