import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { ListInventoryQueryDto } from './dto/list-inventory.query.dto';

const INVENTORY_SELECT = {
  id: true,
  shopId: true,
  productId: true,
  product: { select: { id: true, sku: true, name: true, barcode: true } },
  quantityOnHand: true,
  quantityReserved: true,
  reorderLevel: true,
  updatedAt: true,
} as const;

@Injectable()
export class InventoryService {
  /** The stock-level cache - never computed from the ledger on demand, see stock-ledger.ts. */
  constructor(private readonly prisma: PrismaService) {}

  async list(companyId: string, claims: AuthClaims, query: ListInventoryQueryDto) {
    await assertShopAccess(this.prisma, claims, companyId, query.shopId);

    const where = {
      shopId: query.shopId,
      ...(query.productId ? { productId: query.productId } : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.shopInventory.findMany({
        where,
        select: INVENTORY_SELECT,
        orderBy: { product: { name: 'asc' } },
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.shopInventory.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }
}
