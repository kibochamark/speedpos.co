import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { StockUnitStatus } from 'generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { postStockMovement } from './stock-ledger';
import { assertStockableProduct } from './product-cost';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto';
import { ListStockMovementsQueryDto } from './dto/list-stock-movements.query.dto';

// Every reason here removes the unit from sellable stock - leaving it
// IN_STOCK after quantityOnHand already dropped would desync the unit
// record from the ledger (a lookup for "available units" would still show
// it). There's no dedicated "consumed internally" status in the schema, so
// INTERNAL_USE maps to WRITTEN_OFF too - same meaning, gone from stock.
const UNIT_STATUS_ON_WRITE_OFF: Partial<Record<string, StockUnitStatus>> = {
  DAMAGED: 'DAMAGED',
  WRITE_OFF: 'WRITTEN_OFF',
  INTERNAL_USE: 'WRITTEN_OFF',
};

const MOVEMENT_SELECT = {
  id: true,
  shopId: true,
  productId: true,
  product: { select: { id: true, sku: true, name: true } },
  stockUnitId: true,
  quantity: true,
  reason: true,
  unitCost: true,
  balanceAfter: true,
  referenceType: true,
  referenceId: true,
  performedById: true,
  performedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  note: true,
  businessDate: true,
  occurredAt: true,
} as const;

@Injectable()
export class StockMovementsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, claims: AuthClaims, dto: CreateStockMovementDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);

    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, companyId } });
    if (!product) throw new BadRequestException('Product not found');
    assertStockableProduct(product);

    let unit: { id: string; status: StockUnitStatus } | null = null;
    if (dto.stockUnitId) {
      if (dto.quantity !== 1) throw new BadRequestException('quantity must be 1 when stockUnitId is given');
      unit = await this.prisma.stockUnit.findFirst({
        where: { id: dto.stockUnitId, productId: dto.productId, shopId: dto.shopId },
        select: { id: true, status: true },
      });
      if (!unit) throw new BadRequestException('Stock unit not found for this product/shop');
      if (unit.status !== 'IN_STOCK') {
        throw new ConflictException({ code: 'UNIT_NOT_IN_STOCK', message: `This unit is ${unit.status}, not IN_STOCK` });
      }
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const businessDate = dto.businessDate ? new Date(dto.businessDate) : new Date();
    const performedById = claims.membershipId!;

    const { movement } = await this.prisma.$transaction(async (tx) => {
      const result = await postStockMovement(
        tx,
        {
          companyId,
          shopId: dto.shopId,
          productId: dto.productId,
          quantity: -dto.quantity,
          reason: dto.reason,
          unitCost: product.averageCost,
          performedById,
          note: dto.note,
          businessDate,
          stockUnitId: dto.stockUnitId,
        },
        allowNegativeStock,
      );

      const newUnitStatus = UNIT_STATUS_ON_WRITE_OFF[dto.reason];
      if (unit && newUnitStatus) {
        await tx.stockUnit.update({ where: { id: unit.id }, data: { status: newUnitStatus } });
      }

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'stockMovement.create',
        entityType: 'StockMovement',
        entityId: result.movement.id,
        after: { productId: dto.productId, quantity: -dto.quantity, reason: dto.reason, stockUnitId: dto.stockUnitId },
        ipAddress: ip,
      });

      return result;
    });

    return this.prisma.stockMovement.findUniqueOrThrow({ where: { id: movement.id }, select: MOVEMENT_SELECT });
  }

  async list(companyId: string, claims: AuthClaims, query: ListStockMovementsQueryDto) {
    await assertShopAccess(this.prisma, claims, companyId, query.shopId);

    const where: Prisma.StockMovementWhereInput = {
      companyId,
      shopId: query.shopId,
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.reason ? { reason: query.reason } : {}),
      ...(query.performedById ? { performedById: query.performedById } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({ where, select: MOVEMENT_SELECT, orderBy: { occurredAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }
}
