import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { postStockMovement } from './stock-ledger';
import { assertStockableProduct } from './product-cost';
import { CreateStockTransferDto } from './dto/create-stock-transfer.dto';
import { ListStockTransfersQueryDto } from './dto/list-stock-transfers.query.dto';

const TRANSFER_SELECT = {
  id: true,
  fromShopId: true,
  toShopId: true,
  status: true,
  initiatedById: true,
  initiatedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  receivedById: true,
  receivedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  businessDate: true,
  createdAt: true,
  updatedAt: true,
  lines: {
    select: {
      id: true,
      productId: true,
      product: { select: { id: true, sku: true, name: true } },
      quantity: true,
    },
  },
} as const;

@Injectable()
export class StockTransfersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Dispatch: posts TRANSFER_OUT immediately and goes straight to IN_TRANSIT -
   * DRAFT (the schema default) is never surfaced by this API. Who can
   * `receive()` or `cancel()` this transfer later is answered entirely by
   * reading its own TRANSFER_OUT StockMovement rows (referenceType
   * 'StockTransfer', referenceId = this transfer's id) rather than storing
   * the serial set anywhere new - the ledger is already the source of truth.
   */
  async create(companyId: string, claims: AuthClaims, dto: CreateStockTransferDto, ip?: string) {
    if (dto.fromShopId === dto.toShopId) throw new BadRequestException('fromShopId and toShopId must differ');

    await assertShopAccess(this.prisma, claims, companyId, dto.fromShopId);
    const toShop = await this.prisma.shop.findFirst({ where: { id: dto.toShopId, companyId } });
    if (!toShop) throw new BadRequestException('Destination shop not found');
    if (!toShop.isActive) throw new ConflictException({ code: 'SHOP_INACTIVE', message: 'Destination shop is deactivated' });

    const products = await this.prisma.product.findMany({ where: { id: { in: dto.lines.map((l) => l.productId) }, companyId } });
    const productsById = new Map(products.map((p) => [p.id, p]));

    const unitsBySerial = new Map<string, { id: string; status: string }>();
    for (const line of dto.lines) {
      const product = productsById.get(line.productId);
      if (!product) throw new BadRequestException(`Product not found: ${line.productId}`);
      assertStockableProduct(product);

      if (product.isSerialTracked) {
        if (!line.serialNumbers || line.serialNumbers.length !== line.quantity) {
          throw new BadRequestException(`serialNumbers must have exactly ${line.quantity} entries for a serial-tracked product`);
        }
        const units = await this.prisma.stockUnit.findMany({
          where: { productId: line.productId, shopId: dto.fromShopId, serialNumber: { in: line.serialNumbers } },
          select: { id: true, serialNumber: true, status: true },
        });
        const foundBySerial = new Map(units.map((u) => [u.serialNumber, u]));
        for (const serialNumber of line.serialNumbers) {
          const unit = foundBySerial.get(serialNumber);
          if (!unit) throw new BadRequestException(`Serial not found at the source shop: ${serialNumber}`);
          if (unit.status !== 'IN_STOCK') {
            throw new ConflictException({ code: 'UNIT_NOT_IN_STOCK', message: `${serialNumber} is ${unit.status}, not IN_STOCK` });
          }
          unitsBySerial.set(serialNumber, unit);
        }
      } else if (line.serialNumbers && line.serialNumbers.length > 0) {
        throw new BadRequestException('serialNumbers is only valid for a serial-tracked product');
      }
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const businessDate = dto.businessDate ? new Date(dto.businessDate) : new Date();
    const initiatedById = claims.membershipId!;

    const transfer = await this.prisma.$transaction(async (tx) => {
      const created = await tx.stockTransfer.create({
        data: {
          companyId,
          fromShopId: dto.fromShopId,
          toShopId: dto.toShopId,
          status: 'IN_TRANSIT',
          initiatedById,
          businessDate,
          lines: { create: dto.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) },
        },
        select: TRANSFER_SELECT,
      });

      for (const line of dto.lines) {
        const product = productsById.get(line.productId)!;

        if (product.isSerialTracked) {
          for (const serialNumber of line.serialNumbers!) {
            const unit = unitsBySerial.get(serialNumber)!;
            // shopId stays at the source until actually received - no
            // partial-receipt field exists, so a unit is never "in two places".
            await tx.stockUnit.update({ where: { id: unit.id }, data: { status: 'TRANSFERRED' } });
            await postStockMovement(
              tx,
              {
                companyId,
                shopId: dto.fromShopId,
                productId: line.productId,
                quantity: -1,
                reason: 'TRANSFER_OUT',
                unitCost: product.averageCost,
                referenceType: 'StockTransfer',
                referenceId: created.id,
                performedById: initiatedById,
                businessDate,
                stockUnitId: unit.id,
              },
              allowNegativeStock,
            );
          }
        } else {
          await postStockMovement(
            tx,
            {
              companyId,
              shopId: dto.fromShopId,
              productId: line.productId,
              quantity: -line.quantity,
              reason: 'TRANSFER_OUT',
              unitCost: product.averageCost,
              referenceType: 'StockTransfer',
              referenceId: created.id,
              performedById: initiatedById,
              businessDate,
            },
            allowNegativeStock,
          );
        }
      }

      await recordAudit(tx, {
        companyId,
        shopId: dto.fromShopId,
        userId: claims.sub,
        action: 'stockTransfer.create',
        entityType: 'StockTransfer',
        entityId: created.id,
        after: { fromShopId: dto.fromShopId, toShopId: dto.toShopId, lines: dto.lines },
        ipAddress: ip,
      });

      return created;
    });

    return transfer;
  }

  async receive(companyId: string, claims: AuthClaims, id: string, ip?: string) {
    const transfer = await this.prisma.stockTransfer.findFirst({ where: { id, companyId } });
    if (!transfer) throw new NotFoundException('Stock transfer not found');
    if (transfer.status !== 'IN_TRANSIT') {
      throw new ConflictException({ code: 'NOT_IN_TRANSIT', message: `This transfer is ${transfer.status}, not IN_TRANSIT` });
    }
    await assertShopAccess(this.prisma, claims, companyId, transfer.toShopId);

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const receivedById = claims.membershipId!;

    const outMovements = await this.prisma.stockMovement.findMany({
      where: { referenceType: 'StockTransfer', referenceId: transfer.id, reason: 'TRANSFER_OUT' },
      select: { productId: true, quantity: true, unitCost: true, stockUnitId: true },
    });

    const result = await this.prisma.$transaction(async (tx) => {
      for (const out of outMovements) {
        if (out.stockUnitId) {
          await tx.stockUnit.update({ where: { id: out.stockUnitId }, data: { shopId: transfer.toShopId, status: 'IN_STOCK' } });
        }
        await postStockMovement(
          tx,
          {
            companyId,
            shopId: transfer.toShopId,
            productId: out.productId,
            quantity: -out.quantity, // out.quantity is negative (TRANSFER_OUT) - flip sign for the IN leg
            reason: 'TRANSFER_IN',
            unitCost: out.unitCost ?? undefined,
            referenceType: 'StockTransfer',
            referenceId: transfer.id,
            performedById: receivedById,
            businessDate: transfer.businessDate,
            stockUnitId: out.stockUnitId ?? undefined,
          },
          allowNegativeStock,
        );
      }

      const updated = await tx.stockTransfer.update({
        where: { id },
        data: { status: 'RECEIVED', receivedById },
        select: TRANSFER_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: transfer.toShopId,
        userId: claims.sub,
        action: 'stockTransfer.receive',
        entityType: 'StockTransfer',
        entityId: id,
        after: { status: 'RECEIVED' },
        ipAddress: ip,
      });

      return updated;
    });

    return result;
  }

  async cancel(companyId: string, claims: AuthClaims, id: string, ip?: string) {
    const transfer = await this.prisma.stockTransfer.findFirst({ where: { id, companyId } });
    if (!transfer) throw new NotFoundException('Stock transfer not found');
    if (transfer.status !== 'IN_TRANSIT') {
      throw new ConflictException({ code: 'NOT_IN_TRANSIT', message: `This transfer is ${transfer.status}, not IN_TRANSIT` });
    }
    await assertShopAccess(this.prisma, claims, companyId, transfer.fromShopId);

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const performedById = claims.membershipId!;

    const outMovements = await this.prisma.stockMovement.findMany({
      where: { referenceType: 'StockTransfer', referenceId: transfer.id, reason: 'TRANSFER_OUT' },
      select: { productId: true, quantity: true, unitCost: true, stockUnitId: true },
    });

    const result = await this.prisma.$transaction(async (tx) => {
      for (const out of outMovements) {
        if (out.stockUnitId) {
          // shopId never left the source - just restore sellable status.
          await tx.stockUnit.update({ where: { id: out.stockUnitId }, data: { status: 'IN_STOCK' } });
        }
        await postStockMovement(
          tx,
          {
            companyId,
            shopId: transfer.fromShopId,
            productId: out.productId,
            quantity: -out.quantity,
            reason: 'TRANSFER_IN',
            unitCost: out.unitCost ?? undefined,
            referenceType: 'StockTransfer',
            referenceId: transfer.id,
            performedById,
            businessDate: transfer.businessDate,
            stockUnitId: out.stockUnitId ?? undefined,
          },
          allowNegativeStock,
        );
      }

      const updated = await tx.stockTransfer.update({ where: { id }, data: { status: 'CANCELLED' }, select: TRANSFER_SELECT });

      await recordAudit(tx, {
        companyId,
        shopId: transfer.fromShopId,
        userId: claims.sub,
        action: 'stockTransfer.cancel',
        entityType: 'StockTransfer',
        entityId: id,
        after: { status: 'CANCELLED' },
        ipAddress: ip,
      });

      return updated;
    });

    return result;
  }

  async list(companyId: string, claims: AuthClaims, query: ListStockTransfersQueryDto) {
    const scope: Prisma.StockTransferWhereInput = claims.allShops
      ? {}
      : { OR: [{ fromShopId: { in: claims.shopIds } }, { toShopId: { in: claims.shopIds } }] };

    const where: Prisma.StockTransferWhereInput = {
      companyId,
      ...scope,
      ...(query.fromShopId ? { fromShopId: query.fromShopId } : {}),
      ...(query.toShopId ? { toShopId: query.toShopId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.initiatedById ? { initiatedById: query.initiatedById } : {}),
      ...(query.receivedById ? { receivedById: query.receivedById } : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.stockTransfer.findMany({ where, select: TRANSFER_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.stockTransfer.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const scope: Prisma.StockTransferWhereInput = claims.allShops
      ? {}
      : { OR: [{ fromShopId: { in: claims.shopIds } }, { toShopId: { in: claims.shopIds } }] };

    const transfer = await this.prisma.stockTransfer.findFirst({ where: { id, companyId, ...scope }, select: TRANSFER_SELECT });
    if (!transfer) throw new NotFoundException('Stock transfer not found');
    return transfer;
  }
}
