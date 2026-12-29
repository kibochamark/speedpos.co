import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import { postStockMovement } from './stock-ledger';
import { assertStockableProduct } from './product-cost';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { ListStockAdjustmentsQueryDto } from './dto/list-stock-adjustments.query.dto';

const ADJUSTMENT_SELECT = {
  id: true,
  shopId: true,
  reason: true,
  status: true,
  performedById: true,
  performedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  approvedById: true,
  approvedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  businessDate: true,
  createdAt: true,
  updatedAt: true,
  lines: {
    select: {
      id: true,
      productId: true,
      product: { select: { id: true, sku: true, name: true } },
      countedQty: true,
      systemQty: true,
      variance: true,
      unitCost: true,
    },
  },
} as const;

@Injectable()
export class StockAdjustmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, claims: AuthClaims, dto: CreateStockAdjustmentDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);

    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.lines.map((l) => l.productId) }, companyId },
    });
    const productsById = new Map(products.map((p) => [p.id, p]));
    for (const line of dto.lines) {
      const product = productsById.get(line.productId);
      if (!product) throw new BadRequestException(`Product not found: ${line.productId}`);
      assertStockableProduct(product);
    }

    const inventoryRows = await this.prisma.shopInventory.findMany({
      where: { shopId: dto.shopId, productId: { in: dto.lines.map((l) => l.productId) } },
      select: { productId: true, quantityOnHand: true },
    });
    const onHandByProduct = new Map(inventoryRows.map((r) => [r.productId, r.quantityOnHand]));

    const businessDate = dto.businessDate ? new Date(dto.businessDate) : new Date();
    const performedById = claims.membershipId!;

    const adjustment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.stockAdjustment.create({
        data: {
          companyId,
          shopId: dto.shopId,
          reason: dto.reason,
          performedById,
          businessDate,
          lines: {
            create: dto.lines.map((line) => {
              const systemQty = onHandByProduct.get(line.productId) ?? 0;
              return {
                productId: line.productId,
                countedQty: line.countedQty,
                systemQty,
                variance: line.countedQty - systemQty,
              };
            }),
          },
        },
        select: ADJUSTMENT_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'stockAdjustment.create',
        entityType: 'StockAdjustment',
        entityId: created.id,
        after: { reason: dto.reason, lines: dto.lines },
        ipAddress: ip,
      });

      return created;
    });

    return adjustment;
  }

  async approve(companyId: string, claims: AuthClaims, id: string, ip?: string) {
    const adjustment = await this.prisma.stockAdjustment.findFirst({
      where: { id, companyId },
      include: { lines: true },
    });
    if (!adjustment) throw new NotFoundException('Stock adjustment not found');
    if (adjustment.status !== 'DRAFT') {
      throw new ConflictException({ code: 'ALREADY_APPROVED', message: 'This adjustment has already been approved' });
    }

    await assertShopAccess(this.prisma, claims, companyId, adjustment.shopId);

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;

    const products = await this.prisma.product.findMany({
      where: { id: { in: adjustment.lines.map((l) => l.productId) } },
      select: { id: true, averageCost: true },
    });
    const productsById = new Map(products.map((p) => [p.id, p]));
    const approvedById = claims.membershipId!;

    const result = await this.prisma.$transaction(async (tx) => {
      for (const line of adjustment.lines) {
        if (line.variance === 0) continue;

        await postStockMovement(
          tx,
          {
            companyId,
            shopId: adjustment.shopId,
            productId: line.productId,
            quantity: line.variance,
            reason: line.variance > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
            unitCost: productsById.get(line.productId)?.averageCost,
            referenceType: 'StockAdjustment',
            referenceId: adjustment.id,
            performedById: approvedById,
            businessDate: adjustment.businessDate,
          },
          allowNegativeStock,
        );
      }

      const updated = await tx.stockAdjustment.update({
        where: { id },
        data: { status: 'APPROVED', approvedById },
        select: ADJUSTMENT_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: adjustment.shopId,
        userId: claims.sub,
        action: 'stockAdjustment.approve',
        entityType: 'StockAdjustment',
        entityId: id,
        after: { status: 'APPROVED' },
        ipAddress: ip,
      });

      return updated;
    });

    return result;
  }

  async list(companyId: string, claims: AuthClaims, query: ListStockAdjustmentsQueryDto) {
    const where: Prisma.StockAdjustmentWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.performedById ? { performedById: query.performedById } : {}),
      ...(query.approvedById ? { approvedById: query.approvedById } : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.stockAdjustment.findMany({ where, select: ADJUSTMENT_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.stockAdjustment.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const adjustment = await this.prisma.stockAdjustment.findFirst({
      where: { id, companyId, shop: shopScopeWhere(claims, companyId) },
      select: ADJUSTMENT_SELECT,
    });
    if (!adjustment) throw new NotFoundException('Stock adjustment not found');
    return adjustment;
  }
}
