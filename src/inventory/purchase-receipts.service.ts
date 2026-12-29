import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import { postStockMovement } from './stock-ledger';
import { applyMovingAverageCost, assertStockableProduct } from './product-cost';
import { CreatePurchaseReceiptDto } from './dto/create-purchase-receipt.dto';
import { ListPurchaseReceiptsQueryDto } from './dto/list-purchase-receipts.query.dto';

const RECEIPT_SELECT = {
  id: true,
  shopId: true,
  supplierId: true,
  supplier: { select: { id: true, name: true } },
  reference: true,
  supplierInvoiceNumber: true,
  receivedById: true,
  receivedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  businessDate: true,
  createdAt: true,
  lines: { select: { id: true, productId: true, quantity: true, unitCost: true } },
} as const;

@Injectable()
export class PurchaseReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, claims: AuthClaims, dto: CreatePurchaseReceiptDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);

    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findFirst({ where: { id: dto.supplierId, companyId } });
      if (!supplier) throw new BadRequestException('Supplier not found');
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const businessDate = dto.businessDate ? new Date(dto.businessDate) : new Date();

    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.lines.map((l) => l.productId) }, companyId },
    });
    const productsById = new Map(products.map((p) => [p.id, p]));

    for (const line of dto.lines) {
      const product = productsById.get(line.productId);
      if (!product) throw new BadRequestException(`Product not found: ${line.productId}`);
      assertStockableProduct(product);

      if (product.isSerialTracked) {
        if (!line.serialNumbers || line.serialNumbers.length !== line.quantity) {
          throw new BadRequestException(`serialNumbers must have exactly ${line.quantity} entries for a serial-tracked product`);
        }
      } else if (line.serialNumbers && line.serialNumbers.length > 0) {
        throw new BadRequestException('serialNumbers is only valid for a serial-tracked product');
      }
    }

    const performedById = claims.membershipId!;

    const receipt = await this.prisma.$transaction(async (tx) => {
      const created = await tx.purchaseReceipt.create({
        data: {
          companyId,
          shopId: dto.shopId,
          supplierId: dto.supplierId,
          reference: dto.reference,
          supplierInvoiceNumber: dto.supplierInvoiceNumber,
          receivedById: performedById,
          businessDate,
          lines: {
            create: dto.lines.map((line) => ({
              productId: line.productId,
              quantity: line.quantity,
              unitCost: new Prisma.Decimal(line.unitCost),
            })),
          },
        },
        select: RECEIPT_SELECT,
      });

      for (const line of dto.lines) {
        const product = productsById.get(line.productId)!;
        const unitCost = new Prisma.Decimal(line.unitCost);

        await applyMovingAverageCost(tx, line.productId, line.quantity, unitCost);

        if (product.isSerialTracked) {
          // One StockUnit + one StockMovement per serial - preserves 1:1
          // ledger traceability to each IMEI, rather than one aggregated
          // movement for the whole line.
          for (const serialNumber of line.serialNumbers!) {
            const unit = await tx.stockUnit.create({
              data: { companyId, productId: line.productId, shopId: dto.shopId, serialNumber, unitCost, status: 'IN_STOCK' },
            });
            await postStockMovement(
              tx,
              {
                companyId,
                shopId: dto.shopId,
                productId: line.productId,
                quantity: 1,
                reason: 'PURCHASE_RECEIPT',
                unitCost,
                referenceType: 'PurchaseReceipt',
                referenceId: created.id,
                performedById,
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
              shopId: dto.shopId,
              productId: line.productId,
              quantity: line.quantity,
              reason: 'PURCHASE_RECEIPT',
              unitCost,
              referenceType: 'PurchaseReceipt',
              referenceId: created.id,
              performedById,
              businessDate,
            },
            allowNegativeStock,
          );
        }
      }

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'purchaseReceipt.create',
        entityType: 'PurchaseReceipt',
        entityId: created.id,
        after: { shopId: dto.shopId, supplierId: dto.supplierId, lines: dto.lines },
        ipAddress: ip,
      });

      return created;
    });

    return receipt;
  }

  async list(companyId: string, claims: AuthClaims, query: ListPurchaseReceiptsQueryDto) {
    const where: Prisma.PurchaseReceiptWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.receivedById ? { receivedById: query.receivedById } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.purchaseReceipt.findMany({ where, select: RECEIPT_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.purchaseReceipt.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const receipt = await this.prisma.purchaseReceipt.findFirst({
      where: { id, companyId, shop: shopScopeWhere(claims, companyId) },
      select: RECEIPT_SELECT,
    });
    if (!receipt) throw new NotFoundException('Purchase receipt not found');
    return receipt;
  }
}
